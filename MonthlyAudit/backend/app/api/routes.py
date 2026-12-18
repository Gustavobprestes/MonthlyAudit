import asyncio
import logging
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Awaitable

import jwt
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from fastapi.responses import RedirectResponse
from sqlalchemy import desc, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.security import (
    create_session_jwt,
    get_current_user,
    require_admin,
    verify_google_workspace_token,
)
from app.models.domain import (
    AuditReportHistory,
    ClientAccount,
    ClientMapping,
    PdfLetterhead,
    ReportTemplate,
    ScheduledEmailJob,
    UserAccount,
)
from app.schemas.audit import (
    ClientAccountCreate,
    ClientAccountUpdate,
    ClientMappingCreate,
    EditableAuditPayload,
    GoogleLoginRequest,
    LgpdRetentionPurgeRequest,
    PdfLetterheadCreate,
    ReportTemplateCreate,
    ScheduledEmailJobCreate,
    ScheduledEmailJobUpdate,
    SendHistoryEmailRequest,
    SignatureCardUpdate,
    TermsAcceptanceRequest,
    UserRoleUpdate,
)
from app.services.bitdefender_aggregator import (
    collect_multi_company_security_audit,
    resolve_bitdefender_company_ids,
)
from app.services.bitdefender_service import BitdefenderService
from app.services.glpi_service import GLPIService
from app.services.gmail_service import GmailService, encrypt_token
from app.services.lgpd_service import (
    accept_user_terms,
    anonymize_holder_data,
    export_holder_data_package,
    get_privacy_notice_payload,
    get_user_terms_status,
    list_security_audit_logs,
    purge_expired_retention_data,
    record_security_audit,
)
from app.services.pdf_service import (
    build_audit_placeholders,
    generate_softlan_audit_pdf,
    resolve_placeholders,
)
from app.services.scheduler_service import execute_scheduled_job
from app.services.zabbix_service import ZabbixService, build_normalized_backup_payload

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1")

EXTERNAL_COLLECT_TIMEOUT_SECONDS = 45.0
ALLOWED_BASE64_IMAGE_PREFIXES = (
    "data:image/png;base64,",
    "data:image/jpeg;base64,",
    "data:image/jpg;base64,",
    "data:image/webp;base64,",
)


def _validate_base64_image(image_data: str, max_len: int, max_mb_label: str) -> None:
    """Aceita apenas PNG, JPEG ou WebP em Base64 (bloqueia SVG e esquemas arbitrários)."""
    if not image_data.startswith(ALLOWED_BASE64_IMAGE_PREFIXES):
        raise HTTPException(
            status_code=400,
            detail="Envie uma imagem válida nos formatos PNG, JPG ou WebP.",
        )
    if len(image_data) > max_len:
        raise HTTPException(
            status_code=400,
            detail=f"A imagem deve ter no máximo {max_mb_label}.",
        )


def _safe_filename_part(raw: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]", "_", str(raw or "cliente").strip())
    return re.sub(r"_+", "_", cleaned).strip("_")[:60] or "cliente"


def _normalize_provimento_text(text: str) -> str:
    """Atualiza referências legadas ao Provimento 213 para Provimento 243/2026."""
    if not text:
        return text
    updated = re.sub(
        r"provimento\s*213(?:/20\d{2})?",
        lambda m: "PROVIMENTO 243/2026" if m.group(0).isupper() else "Provimento 243/2026",
        text,
        flags=re.IGNORECASE,
    )
    updated = re.sub(
        r"\bprov\.?\s*213(?:/20\d{2})?\b",
        lambda m: "PROV 243/2026" if m.group(0).isupper() else "Prov 243/2026",
        updated,
        flags=re.IGNORECASE,
    )
    return updated


def _normalize_provimento_cnj(prov: dict[str, Any] | None) -> dict[str, Any] | None:
    """Normaliza título e tarefas do projeto CNJ de Provimento 213 para Provimento 243/2026."""
    if not prov or not isinstance(prov, dict):
        return prov
    normalized = dict(prov)
    if normalized.get("project_title"):
        normalized["project_title"] = _normalize_provimento_text(str(normalized["project_title"]))
    tasks = normalized.get("tasks")
    if isinstance(tasks, list):
        new_tasks: list[Any] = []
        for tk in tasks:
            if isinstance(tk, dict):
                tk_copy = dict(tk)
                if tk_copy.get("title"):
                    tk_copy["title"] = _normalize_provimento_text(str(tk_copy["title"]))
                new_tasks.append(tk_copy)
            else:
                new_tasks.append(tk)
        normalized["tasks"] = new_tasks
    return normalized


async def _resolve_holder_info(
    db: AsyncSession, client_map: ClientMapping | None
) -> dict[str, Any] | None:
    """Busca os dados cadastrais do titular vinculado para preencher o laudo e os placeholders."""
    if not client_map:
        return None
    account: ClientAccount | None = None
    if client_map.client_account_id:
        res = await db.execute(
            select(ClientAccount).where(ClientAccount.id == client_map.client_account_id)
        )
        account = res.scalar_one_or_none()
    if not account and client_map.glpi_entity_id is not None:
        res = await db.execute(
            select(ClientAccount)
            .where(ClientAccount.glpi_entity_id == client_map.glpi_entity_id)
            .limit(1)
        )
        account = res.scalar_one_or_none()
    if not account:
        return None
    return {
        "id": account.id,
        "registry_class": account.registry_class,
        "registry_type": account.registry_type,
        "holder_name": account.holder_name,
        "legal_name": account.legal_name,
        "document_number": account.document_number,
        "cns_code": account.cns_code,
        "address": account.address,
        "emails": list(account.emails or []),
        "whatsapp_numbers": list(account.whatsapp_numbers or []),
    }


async def _collect_source_safely(
    source_name: str,
    coro: Awaitable[Any],
    timeout_seconds: float = EXTERNAL_COLLECT_TIMEOUT_SECONDS,
) -> tuple[Any | None, str | None]:
    """Executa a coleta de uma API externa com timeout e isolamento de falha."""
    try:
        result = await asyncio.wait_for(coro, timeout=timeout_seconds)
        return result, None
    except asyncio.TimeoutError:
        msg = f"{source_name}: tempo limite excedido ({int(timeout_seconds)}s)."
        logger.warning("Timeout na coleta de %s", source_name)
        return None, msg
    except Exception:
        logger.exception("Falha na coleta de %s", source_name)
        return None, f"{source_name}: indisponível temporariamente. Tente novamente."


def _normalize_hostname(raw: str) -> str:
    """Normaliza hostname para cruzamento entre inventário GLPI e Bitdefender GravityZone."""
    base = str(raw or "").strip().lower().split(".")[0]
    return re.sub(r"[^a-z0-9]", "", base)


def _sanitize_email_list(emails: list[str] | None) -> list[str]:
    """Limpa, valida formato básico e remove duplicatas da lista de e-mails."""
    if not emails:
        return []
    cleaned: list[str] = []
    seen: set[str] = set()
    for raw in emails:
        for part in str(raw or "").replace(";", ",").split(","):
            item = part.strip().lower()
            if item and "@" in item and "." in item.split("@")[-1] and item not in seen:
                seen.add(item)
                cleaned.append(item)
    return cleaned


def _normalize_recipients_field(raw_recipients: str | list[str] | None) -> str:
    """Normaliza destinatários recebidos como string ou lista para persistência em coluna texto."""
    if raw_recipients is None:
        return ""
    items = raw_recipients if isinstance(raw_recipients, list) else [raw_recipients]
    return ", ".join(_sanitize_email_list(items))


def _sanitize_whatsapp_list(raw_phones: list[str] | None) -> list[str]:
    """Limpa, valida quantidade mínima de dígitos e remove duplicatas da lista de WhatsApps."""
    if not raw_phones:
        return []
    cleaned: list[str] = []
    seen_digits: set[str] = set()
    for phone in raw_phones:
        val = str(phone or "").strip()
        digits = "".join(ch for ch in val if ch.isdigit())
        if len(digits) >= 10 and digits not in seen_digits:
            seen_digits.add(digits)
            cleaned.append(val)
    return cleaned


def _merge_inventory_and_bitdefender(
    glpi_machines: list[dict], bd_endpoints: list[dict]
) -> list[dict]:
    """Unifica e deduplica inventário de hardware GLPI com telemetria Bitdefender."""
    bd_by_norm: dict[str, dict] = {}
    deduped_bd: list[dict] = []
    seen_bd_keys: set[str] = set()

    for ep in bd_endpoints:
        ep_id = str(ep.get("endpoint_id") or "").strip()
        ep_name = str(ep.get("name") or "").strip()
        norm = _normalize_hostname(ep_name)
        dedup_key = ep_id if (ep_id and ep_id != "-") else norm
        if dedup_key and dedup_key in seen_bd_keys:
            continue
        if dedup_key:
            seen_bd_keys.add(dedup_key)
        deduped_bd.append(ep)
        if norm and norm not in bd_by_norm:
            bd_by_norm[norm] = ep

    matched_bd_ids: set[str] = set()
    matched_norms: set[str] = set()
    seen_glpi_hosts: set[str] = set()
    unified: list[dict] = []

    for m in glpi_machines:
        hostname = str(m.get("name") or "Estação").strip()
        otherserial = str(m.get("otherserial") or "").strip()
        serial = str(m.get("serial") or "").strip()

        norm_primary = _normalize_hostname(hostname)
        if norm_primary and norm_primary in seen_glpi_hosts:
            continue
        if norm_primary:
            seen_glpi_hosts.add(norm_primary)

        candidates = [
            norm_primary,
            _normalize_hostname(otherserial),
            _normalize_hostname(serial),
        ]
        bd = None
        for cand in candidates:
            if cand and cand in bd_by_norm:
                bd = bd_by_norm[cand]
                matched_norms.add(cand)
                if bd.get("endpoint_id"):
                    matched_bd_ids.add(str(bd["endpoint_id"]))
                break

        display_host = (
            f"{hostname} ({otherserial})"
            if otherserial and otherserial != "-" and otherserial.lower() != hostname.lower()
            else hostname
        )

        cpu_val = str(m.get("cpu") or "").strip()
        ram_val = str(m.get("ram") or "").strip()
        gpu_val = str(m.get("gpu") or "").strip()
        os_val = str(m.get("os") or "").strip()

        unified.append(
            {
                "endpoint_id": bd.get("endpoint_id", "-") if bd else "-",
                "hostname": display_host,
                "ip": bd.get("ip", "-") if bd else "-",
                "os": os_val if os_val and os_val != "Não informado" else "Não informado no GLPI",
                "cpu": cpu_val if cpu_val and cpu_val != "Não informado" else "-",
                "ram": ram_val if ram_val else "-",
                "gpu": gpu_val if gpu_val and gpu_val != "Integrada / Padrão" else "Integrada",
                "has_glpi_hw": True,
                "antivirus": m.get("antivirus") or ("Bitdefender GravityZone" if bd else "Não detectado"),
                "blocked_count": int(bd.get("blocked_count", 0)) if bd else 0,
                "remediation_status": (
                    bd.get("remediation_status", "Sem Ameaças (Limpo)")
                    if bd
                    else "Inventário GLPI"
                ),
                "is_protected": bool(bd.get("is_protected", True)) if bd else True,
                "protection_label": (
                    bd.get("status", "Protegido")
                    if bd
                    else ("Protegido (GLPI)" if m.get("antivirus") else "Sem Agente EDR")
                ),
            }
        )

    for ep in deduped_bd:
        ep_id = str(ep.get("endpoint_id") or "-")
        hostname = str(ep.get("name") or "Endpoint").strip()
        norm = _normalize_hostname(hostname)
        if (ep_id != "-" and ep_id in matched_bd_ids) or (norm and norm in matched_norms):
            continue
        if norm:
            matched_norms.add(norm)

        unified.append(
            {
                "endpoint_id": ep_id,
                "hostname": hostname,
                "ip": ep.get("ip", "-"),
                "os": "Gerenciado via GravityZone",
                "cpu": "-",
                "ram": "-",
                "gpu": "-",
                "has_glpi_hw": False,
                "antivirus": "Bitdefender GravityZone",
                "blocked_count": int(ep.get("blocked_count", 0)),
                "remediation_status": ep.get("remediation_status", "Sem Ameaças (Limpo)"),
                "is_protected": bool(ep.get("is_protected", True)),
                "protection_label": ep.get("status", "Protegido"),
            }
        )

    unified.sort(key=lambda item: item["hostname"].lower())
    return unified


async def _resolve_letterhead(db: AsyncSession, letterhead_id: int | None) -> dict | None:
    """Resolve os dados do papel timbrado salvo no PostgreSQL para renderização no WeasyPrint."""
    if not letterhead_id:
        return None
    res = await db.execute(select(PdfLetterhead).where(PdfLetterhead.id == letterhead_id))
    lh = res.scalar_one_or_none()
    if not lh:
        return None
    return {
        "id": lh.id,
        "name": lh.name,
        "image_data": lh.image_data,
        "margin_top_mm": lh.margin_top_mm,
        "margin_bottom_mm": lh.margin_bottom_mm,
        "hide_default_header": lh.hide_default_header,
        "hide_default_footer": lh.hide_default_footer,
    }


async def _sync_user_account(db: AsyncSession, user_info: dict) -> UserAccount:
    """Cria ou atualiza o registro do usuário no PostgreSQL e aplica proteção Root Admin."""
    email = user_info["email"].strip().lower()
    res = await db.execute(select(UserAccount).where(UserAccount.email == email))
    account = res.scalar_one_or_none()
    is_root = email in settings.root_admin_set

    if account:
        account.name = user_info.get("name") or account.name
        if user_info.get("picture"):
            account.picture = user_info["picture"]
        if is_root and account.role != "admin":
            account.role = "admin"
        await db.commit()
        await db.refresh(account)
        return account

    account = UserAccount(
        email=email,
        name=user_info.get("name", email.split("@")[0]),
        picture=user_info.get("picture", ""),
        role="admin" if is_root else "user",
    )
    db.add(account)
    await db.commit()
    await db.refresh(account)
    return account


@router.post("/auth/google")
async def login_with_google(
    body: GoogleLoginRequest,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    user_info = verify_google_workspace_token(body.credential)
    account = await _sync_user_account(db, user_info)
    token = create_session_jwt(user_info, role=account.role)
    is_prod = settings.APP_ENV == "production"
    response.set_cookie(
        key="softlan_session",
        value=token,
        path="/",
        httponly=True,
        secure=is_prod,
        samesite="lax",
        max_age=43200,
    )
    logger.info("AUDIT_EVENT action=login_google user_id=%s role=%s", account.id, account.role)
    await record_security_audit(
        db,
        actor_email=account.email,
        actor_role=account.role,
        action="login_google",
        resource_type="user_account",
        resource_id=account.id,
        details={"role": account.role},
    )
    terms_info = await get_user_terms_status(db, account.email)
    return {
        "authenticated": True,
        "user": {
            "sub": account.email,
            "name": account.name,
            "picture": account.picture,
            "role": account.role,
            "terms_accepted": terms_info["accepted"],
            "terms_version": terms_info["terms_version"],
            "terms_accepted_at": terms_info["terms_accepted_at"],
        },
    }


@router.get("/auth/me")
async def auth_me(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(UserAccount).where(UserAccount.email == user["sub"].lower()))
    account = res.scalar_one_or_none()
    if account:
        effective_role = (
            "admin" if account.email in settings.root_admin_set else account.role
        )
        user["role"] = effective_role
        user["name"] = account.name
        user["picture"] = account.picture
    terms_info = await get_user_terms_status(db, user["sub"])
    user["terms_accepted"] = terms_info["accepted"]
    user["terms_version"] = terms_info["terms_version"]
    user["terms_accepted_at"] = terms_info["terms_accepted_at"]
    return {"user": user}


@router.post("/auth/logout")
async def auth_logout(response: Response):
    response.delete_cookie(
        key="softlan_session",
        path="/",
        httponly=True,
        secure=settings.APP_ENV == "production",
        samesite="lax",
    )
    return {"authenticated": False}


# ==================== CONFORMIDADE LGPD & GOVERNANÇA (LEI 13.709/2018) ====================


@router.get("/lgpd/privacy-notice")
async def lgpd_privacy_notice():
    """Retorna o Aviso de Privacidade corporativo (acesso público para transparência Art. 9º)."""
    return get_privacy_notice_payload()


@router.get("/lgpd/terms/status")
async def lgpd_terms_status(
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    return await get_user_terms_status(db, user["sub"])


@router.post("/lgpd/terms/accept")
async def lgpd_terms_accept(
    payload: TermsAcceptanceRequest,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    try:
        return await accept_user_terms(
            db,
            email=user["sub"],
            role=user.get("role", "user"),
            terms_version=payload.terms_version,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/lgpd/audit-logs")
async def lgpd_security_audit_logs(
    limit: int = Query(150, ge=1, le=500),
    db: AsyncSession = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    return await list_security_audit_logs(db, limit=limit)


@router.get("/lgpd/holders/{account_id}/export")
async def lgpd_export_holder_data(
    account_id: int,
    db: AsyncSession = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    """Exporta pacote de dados pessoais de um titular (Art. 18, I e II da LGPD)."""
    package = await export_holder_data_package(
        db,
        account_id=account_id,
        actor_email=admin["sub"],
        actor_role=admin.get("role", "admin"),
    )
    if not package:
        raise HTTPException(status_code=404, detail="Cadastro de titular não encontrado.")
    return package


@router.post("/lgpd/holders/{account_id}/anonymize")
async def lgpd_anonymize_holder_data(
    account_id: int,
    db: AsyncSession = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    """Anonimiza irreversivelmente os dados pessoais de um titular (Art. 18, IV e VI da LGPD)."""
    result = await anonymize_holder_data(
        db,
        account_id=account_id,
        actor_email=admin["sub"],
        actor_role=admin.get("role", "admin"),
    )
    if not result:
        raise HTTPException(status_code=404, detail="Cadastro de titular não encontrado.")
    return result


@router.post("/lgpd/retention/purge")
async def lgpd_purge_retention(
    payload: LgpdRetentionPurgeRequest,
    db: AsyncSession = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    """Expurga históricos e logs fora da janela de retenção contratual (Art. 15 e 16 da LGPD)."""
    return await purge_expired_retention_data(
        db,
        retention_months=payload.retention_months,
        actor_email=admin["sub"],
        actor_role=admin.get("role", "admin"),
    )


# ==================== ROTAS DE ADMINISTRAÇÃO (RBAC ADMIN) ====================


@router.get("/admin/users")
async def list_registered_users(
    db: AsyncSession = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    res = await db.execute(select(UserAccount).order_by(UserAccount.name))
    users = res.scalars().all()
    return [
        {
            "id": u.id,
            "email": u.email,
            "name": u.name,
            "picture": u.picture,
            "role": "admin" if u.email in settings.root_admin_set else u.role,
            "is_env_locked": u.email in settings.root_admin_set,
            "last_login": u.last_login,
        }
        for u in users
    ]


@router.patch("/admin/users/{user_id}/role")
async def update_user_role(
    user_id: int,
    payload: UserRoleUpdate,
    db: AsyncSession = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    res = await db.execute(select(UserAccount).where(UserAccount.id == user_id))
    account = res.scalar_one_or_none()
    if not account:
        raise HTTPException(status_code=404, detail="Usuário não encontrado.")
    if account.email in settings.root_admin_set:
        raise HTTPException(
            status_code=403,
            detail="Contas Root Admin são protegidas e imutáveis.",
        )
    if account.email == admin["sub"].lower() and payload.role != "admin":
        raise HTTPException(
            status_code=400,
            detail="Você não pode remover seu próprio privilégio administrativo.",
        )
    account.role = payload.role
    await db.commit()
    await db.refresh(account)
    logger.info("AUDIT_EVENT action=update_role target_user_id=%s new_role=%s", account.id, account.role)
    await record_security_audit(
        db,
        actor_email=admin["sub"],
        actor_role=admin.get("role", "admin"),
        action="update_role",
        resource_type="user_account",
        resource_id=account.id,
        details={"new_role": account.role},
    )
    return {"id": account.id, "email": account.email, "role": account.role}


@router.get("/discovery/sources")
@router.get("/integrations/discover")
async def discover_external_sources(admin: dict = Depends(require_admin)):
    """Busca simultaneamente entidades GLPI, empresas Bitdefender e hosts Zabbix."""
    glpi = GLPIService()
    bd = BitdefenderService()
    zbx = ZabbixService()

    entities, companies, zbx_hosts = await asyncio.gather(
        glpi.list_entities(),
        bd.list_companies(),
        zbx.list_backup_hosts(),
        return_exceptions=True,
    )
    return {
        "glpi_entities": entities if isinstance(entities, list) else [],
        "bitdefender_companies": companies if isinstance(companies, list) else [],
        "zabbix_hosts": zbx_hosts if isinstance(zbx_hosts, list) else [],
    }


@router.get("/glpi/extract-holder/{glpi_entity_id}")
async def extract_holder_from_glpi_ticket(
    glpi_entity_id: int,
    admin: dict = Depends(require_admin),
):
    """Extrai os dados cadastrais do titular na descrição do chamado de Implantação Novo Cliente no GLPI."""
    try:
        data = await GLPIService().extract_holder_from_implantation(glpi_entity_id)
        return data
    except Exception:
        logger.exception("Falha ao extrair titular do GLPI para entity_id=%s", glpi_entity_id)
        raise HTTPException(
            status_code=400,
            detail="Não foi possível extrair os dados do chamado no GLPI agora.",
        )


# ==================== CADASTRO DE CONTAS / TITULARES DE CARTÓRIO ====================


@router.get("/client-accounts")
async def list_client_accounts(
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    res = await db.execute(select(ClientAccount).order_by(ClientAccount.holder_name))
    return res.scalars().all()


@router.post("/client-accounts")
async def create_client_account(
    payload: ClientAccountCreate,
    db: AsyncSession = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    data = payload.model_dump()
    target_mapping_id = data.pop("client_mapping_id", None)
    data["emails"] = _sanitize_email_list(data.get("emails"))
    data["whatsapp_numbers"] = _sanitize_whatsapp_list(data.get("whatsapp_numbers"))
    data["holder_name"] = data["holder_name"].strip()
    data["registry_class"] = data["registry_class"].strip()
    if data.get("registry_type") is not None:
        data["registry_type"] = data["registry_type"].strip() or None

    account = ClientAccount(**data, created_by=admin["sub"])
    db.add(account)
    await db.flush()

    if target_mapping_id:
        map_res = await db.execute(
            select(ClientMapping).where(ClientMapping.id == target_mapping_id)
        )
        mapping = map_res.scalar_one_or_none()
        if mapping:
            mapping.client_account_id = account.id
            if not account.glpi_entity_id:
                account.glpi_entity_id = mapping.glpi_entity_id

    await db.commit()
    await db.refresh(account)
    return account


@router.put("/client-accounts/{account_id}")
async def update_client_account(
    account_id: int,
    payload: ClientAccountUpdate,
    db: AsyncSession = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    res = await db.execute(select(ClientAccount).where(ClientAccount.id == account_id))
    account = res.scalar_one_or_none()
    if not account:
        raise HTTPException(status_code=404, detail="Cadastro de titular/conta não encontrado.")

    updates = payload.model_dump(exclude_unset=True)
    has_mapping_field = "client_mapping_id" in updates
    target_mapping_id = updates.pop("client_mapping_id", None)

    if "emails" in updates and updates["emails"] is not None:
        updates["emails"] = _sanitize_email_list(updates["emails"])
    if "whatsapp_numbers" in updates and updates["whatsapp_numbers"] is not None:
        updates["whatsapp_numbers"] = _sanitize_whatsapp_list(updates["whatsapp_numbers"])
    if "holder_name" in updates and updates["holder_name"]:
        updates["holder_name"] = updates["holder_name"].strip()
    if "registry_class" in updates and updates["registry_class"]:
        updates["registry_class"] = updates["registry_class"].strip()
    if "registry_type" in updates and updates["registry_type"] is not None:
        updates["registry_type"] = updates["registry_type"].strip() or None

    for key, val in updates.items():
        setattr(account, key, val)

    if has_mapping_field:
        await db.execute(
            update(ClientMapping)
            .where(ClientMapping.client_account_id == account.id)
            .values(client_account_id=None)
        )
        if target_mapping_id:
            map_res = await db.execute(
                select(ClientMapping).where(ClientMapping.id == target_mapping_id)
            )
            mapping = map_res.scalar_one_or_none()
            if mapping:
                mapping.client_account_id = account.id
                if not account.glpi_entity_id:
                    account.glpi_entity_id = mapping.glpi_entity_id

    await db.commit()
    await db.refresh(account)
    return account


@router.delete("/client-accounts/{account_id}")
async def delete_client_account(
    account_id: int,
    db: AsyncSession = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    res = await db.execute(select(ClientAccount).where(ClientAccount.id == account_id))
    account = res.scalar_one_or_none()
    if not account:
        raise HTTPException(status_code=404, detail="Cadastro de titular/conta não encontrado.")

    await db.execute(
        update(ClientMapping)
        .where(ClientMapping.client_account_id == account_id)
        .values(client_account_id=None)
    )
    await db.delete(account)
    await db.commit()
    logger.info("AUDIT_EVENT action=delete_client_account account_id=%s", account_id)
    await record_security_audit(
        db,
        actor_email=admin["sub"],
        actor_role=admin.get("role", "admin"),
        action="delete_client_account",
        resource_type="client_account",
        resource_id=account_id,
    )
    return {"deleted": True, "id": account_id}


# ==================== ECOSSISTEMAS DE CLIENTES ====================


@router.get("/clients")
async def list_client_mappings(
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    res = await db.execute(select(ClientMapping).order_by(ClientMapping.display_name))
    items = res.scalars().all()
    for item in items:
        resolved_ids = resolve_bitdefender_company_ids(item)
        if resolved_ids != list(item.bitdefender_company_ids or []):
            item.bitdefender_company_ids = resolved_ids
    return items


@router.post("/clients")
async def create_or_upsert_client_mapping(
    payload: ClientMappingCreate,
    db: AsyncSession = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    res = await db.execute(
        select(ClientMapping).where(ClientMapping.glpi_entity_id == payload.glpi_entity_id)
    )
    existing = res.scalar_one_or_none()
    if existing:
        for k, v in payload.model_dump().items():
            setattr(existing, k, v)
        await db.commit()
        await db.refresh(existing)
        return existing

    new_map = ClientMapping(**payload.model_dump())
    db.add(new_map)
    await db.commit()
    await db.refresh(new_map)
    return new_map


@router.put("/clients/{client_id}")
async def update_client_mapping(
    client_id: int,
    payload: ClientMappingCreate,
    db: AsyncSession = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    res = await db.execute(select(ClientMapping).where(ClientMapping.id == client_id))
    existing = res.scalar_one_or_none()
    if not existing:
        raise HTTPException(status_code=404, detail="Ecossistema não encontrado.")

    for k, v in payload.model_dump().items():
        setattr(existing, k, v)
    await db.commit()
    await db.refresh(existing)
    return existing


@router.delete("/clients/{client_id}")
async def delete_client_mapping(
    client_id: int,
    db: AsyncSession = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    res = await db.execute(select(ClientMapping).where(ClientMapping.id == client_id))
    existing = res.scalar_one_or_none()
    if not existing:
        raise HTTPException(status_code=404, detail="Ecossistema não encontrado.")

    await db.delete(existing)
    await db.commit()
    return {"deleted": True, "id": client_id}


# ==================== PAPÉIS TIMBRADOS (PDF A4) ====================


@router.get("/letterheads")
async def list_letterheads(
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    res = await db.execute(select(PdfLetterhead).order_by(PdfLetterhead.name))
    return res.scalars().all()


@router.post("/letterheads")
async def create_letterhead(
    payload: PdfLetterheadCreate,
    db: AsyncSession = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    _validate_base64_image(payload.image_data, max_len=6_000_000, max_mb_label="4 MB")
    lh = PdfLetterhead(**payload.model_dump(), created_by=admin["sub"])
    db.add(lh)
    await db.commit()
    await db.refresh(lh)
    return lh


@router.delete("/letterheads/{letterhead_id}")
async def delete_letterhead(
    letterhead_id: int,
    db: AsyncSession = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    res = await db.execute(select(PdfLetterhead).where(PdfLetterhead.id == letterhead_id))
    lh = res.scalar_one_or_none()
    if not lh:
        raise HTTPException(status_code=404, detail="Papel timbrado não encontrado.")
    await db.delete(lh)
    await db.commit()
    return {"deleted": True, "id": letterhead_id}


# ==================== TEMPLATES E AUDITORIA ====================


@router.get("/templates")
async def list_templates(
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    res = await db.execute(select(ReportTemplate).order_by(ReportTemplate.name))
    return res.scalars().all()


@router.post("/templates")
async def create_template(
    payload: ReportTemplateCreate,
    db: AsyncSession = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    data = payload.model_dump()
    raw_texts = data.get("section_texts") or {}
    data["section_texts"] = {
        str(k): str(v).strip()
        for k, v in raw_texts.items()
        if v is not None and str(v).strip()
    }
    tpl = ReportTemplate(**data, created_by=admin["sub"])
    db.add(tpl)
    await db.commit()
    await db.refresh(tpl)
    return tpl


@router.put("/templates/{template_id}")
async def update_template(
    template_id: int,
    payload: dict,
    db: AsyncSession = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    res = await db.execute(select(ReportTemplate).where(ReportTemplate.id == template_id))
    tpl = res.scalar_one_or_none()
    if not tpl:
        raise HTTPException(status_code=404, detail="Modelo não encontrado.")

    for field in (
        "name",
        "show_glpi_tickets",
        "show_glpi_inventory",
        "show_provimento_cnj",
        "show_plantao_obito",
        "show_bitdefender",
        "show_backups",
        "letterhead_id",
        "default_executive_summary",
        "section_texts",
    ):
        if field in payload:
            if field == "section_texts" and isinstance(payload[field], dict):
                setattr(
                    tpl,
                    field,
                    {
                        str(k): str(v).strip()
                        for k, v in payload[field].items()
                        if v is not None and str(v).strip()
                    },
                )
            else:
                setattr(tpl, field, payload[field])

    await db.commit()
    await db.refresh(tpl)
    return tpl


@router.delete("/templates/{template_id}")
async def delete_template(
    template_id: int,
    db: AsyncSession = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    res = await db.execute(select(ReportTemplate).where(ReportTemplate.id == template_id))
    tpl = res.scalar_one_or_none()
    if not tpl:
        raise HTTPException(status_code=404, detail="Modelo não encontrado.")

    await db.delete(tpl)
    await db.commit()
    return {"deleted": True, "id": template_id}


@router.get("/audit/collect/{client_id}")
async def collect_audit_preview(
    client_id: int,
    month: str,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    res = await db.execute(select(ClientMapping).where(ClientMapping.id == client_id))
    client_map = res.scalar_one_or_none()
    if not client_map:
        raise HTTPException(status_code=404, detail="Cliente não mapeado.")

    holder_info = await _resolve_holder_info(db, client_map)
    bd_company_ids = resolve_bitdefender_company_ids(client_map)

    glpi = GLPIService()
    bd = BitdefenderService()
    zbx = ZabbixService()

    (glpi_raw, glpi_err), (normalized_bd, bd_warnings), (zbx_data, zbx_err) = await asyncio.gather(
        _collect_source_safely("GLPI", glpi.collect_client_audit(client_map.glpi_entity_id, month)),
        collect_multi_company_security_audit(
            bd,
            bd_company_ids,
            month,
            timeout_seconds=EXTERNAL_COLLECT_TIMEOUT_SECONDS,
        ),
        _collect_source_safely(
            "Zabbix", zbx.collect_backup_audit(client_map.zabbix_host_slug, month)
        ),
    )

    collection_warnings: list[str] = []
    if glpi_err:
        collection_warnings.append(glpi_err)
    collection_warnings.extend(bd_warnings)
    if zbx_err:
        collection_warnings.append(zbx_err)

    glpi_data: dict[str, Any] = (
        dict(glpi_raw)
        if isinstance(glpi_raw, dict)
        else {
            "total_opened": 0,
            "total_resolved": 0,
            "sla_percent": 0.0,
            "inventory": {"machines": []},
            "error": glpi_err,
        }
    )

    provimento = _normalize_provimento_cnj(glpi_data.pop("provimento_cnj", None))
    plantao_obito = glpi_data.pop("plantao_obito", []) or []

    normalized_backup = build_normalized_backup_payload(
        zbx_data if isinstance(zbx_data, dict) else None,
        fallback_slug=client_map.zabbix_host_slug,
        zbx_err=zbx_err,
    )

    glpi_machines = (glpi_data.get("inventory") or {}).get("machines") or []
    bd_endpoints = (normalized_bd or {}).get("endpoints") or []
    unified_assets = _merge_inventory_and_bitdefender(glpi_machines, bd_endpoints)

    return {
        "client_mapping_id": client_map.id,
        "client_name": client_map.display_name,
        "reference_month": month,
        "template_name": "Padrão Completo Softlan TI",
        "letterhead_id": None,
        "holder_info": holder_info,
        "section_texts": {},
        "show_glpi_tickets": True,
        "show_glpi_inventory": True,
        "show_provimento_cnj": bool(provimento and provimento.get("has_project")),
        "show_plantao_obito": len(plantao_obito) > 0,
        "show_bitdefender": bool(normalized_bd),
        "show_backups": bool(normalized_backup),
        "executive_summary": (
            f"Durante o mês {month}, acompanhamos de perto a infraestrutura, "
            f"as rotinas de backup e a proteção dos equipamentos de {client_map.display_name}."
        ),
        "glpi_summary": glpi_data,
        "provimento_cnj": provimento,
        "plantao_obito": plantao_obito,
        "bitdefender_summary": normalized_bd,
        "backup_summary": normalized_backup,
        "unified_assets": unified_assets,
        "collection_warnings": collection_warnings,
    }


@router.post("/audit/export-pdf")
async def export_audit_pdf(
    payload: EditableAuditPayload,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    data_dict = payload.model_dump()
    if data_dict.get("provimento_cnj"):
        data_dict["provimento_cnj"] = _normalize_provimento_cnj(data_dict["provimento_cnj"])

    if not data_dict.get("holder_info"):
        map_res = await db.execute(
            select(ClientMapping).where(ClientMapping.id == payload.client_mapping_id)
        )
        client_map = map_res.scalar_one_or_none()
        data_dict["holder_info"] = await _resolve_holder_info(db, client_map)

    letterhead = await _resolve_letterhead(db, payload.letterhead_id)
    pdf_bytes, sha256_hash = generate_softlan_audit_pdf(
        data_dict, generated_by=user["name"], letterhead=letterhead
    )

    history_entry = AuditReportHistory(
        client_mapping_id=payload.client_mapping_id,
        client_name=payload.client_name,
        reference_month=payload.reference_month,
        template_name=payload.template_name,
        snapshot_payload=data_dict,
        sha256_hash=sha256_hash,
        generated_by=user["sub"],
    )
    db.add(history_entry)
    await db.commit()
    await db.refresh(history_entry)

    logger.info(
        "AUDIT_EVENT action=export_pdf client_id=%s month=%s sha256=%s",
        payload.client_mapping_id,
        payload.reference_month,
        sha256_hash[:16],
    )
    await record_security_audit(
        db,
        actor_email=user["sub"],
        actor_role=user.get("role", "user"),
        action="export_pdf",
        resource_type="audit_report",
        resource_id=history_entry.id,
        details={
            "client_mapping_id": payload.client_mapping_id,
            "reference_month": payload.reference_month,
            "sha256_prefix": sha256_hash[:16],
        },
    )

    safe_filename = f"Auditoria_SoftlanTI_{payload.reference_month}_{payload.client_mapping_id}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{safe_filename}"'},
    )


@router.get("/audit/history")
async def list_audit_history(
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    res = await db.execute(
        select(AuditReportHistory).order_by(desc(AuditReportHistory.generated_at)).limit(100)
    )
    return res.scalars().all()


@router.delete("/audit/history/{history_id}")
async def delete_audit_history(
    history_id: int,
    db: AsyncSession = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    """Permite exclusivamente a usuários Administradores excluir registros do histórico de PDFs."""
    res = await db.execute(
        select(AuditReportHistory).where(AuditReportHistory.id == history_id)
    )
    record = res.scalar_one_or_none()
    if not record:
        raise HTTPException(status_code=404, detail="Registro histórico não encontrado.")

    await db.delete(record)
    await db.commit()
    logger.info("AUDIT_EVENT action=delete_history history_id=%s", history_id)
    await record_security_audit(
        db,
        actor_email=admin["sub"],
        actor_role=admin.get("role", "admin"),
        action="delete_history",
        resource_type="audit_report",
        resource_id=history_id,
    )
    return {"deleted": True, "id": history_id}


@router.get("/audit/history/{history_id}/reprint")
async def reprint_history_pdf(
    history_id: int,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    res = await db.execute(
        select(AuditReportHistory).where(AuditReportHistory.id == history_id)
    )
    record = res.scalar_one_or_none()
    if not record:
        raise HTTPException(status_code=404, detail="Relatório histórico não encontrado.")

    snapshot = dict(record.snapshot_payload or {})
    if not snapshot.get("holder_info"):
        map_res = await db.execute(
            select(ClientMapping).where(ClientMapping.id == record.client_mapping_id)
        )
        client_map = map_res.scalar_one_or_none()
        snapshot["holder_info"] = await _resolve_holder_info(db, client_map)

    letterhead = await _resolve_letterhead(db, snapshot.get("letterhead_id"))
    pdf_bytes, _ = generate_softlan_audit_pdf(
        snapshot, generated_by=record.generated_by, letterhead=letterhead
    )
    logger.info("AUDIT_EVENT action=reprint_pdf history_id=%s month=%s", record.id, record.reference_month)
    await record_security_audit(
        db,
        actor_email=user["sub"],
        actor_role=user.get("role", "user"),
        action="reprint_pdf",
        resource_type="audit_report",
        resource_id=record.id,
        details={"reference_month": record.reference_month},
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="Auditoria_{record.reference_month}_{record.id}.pdf"'
        },
    )


@router.post("/audit/history/{history_id}/send-email")
async def send_history_pdf_email(
    history_id: int,
    payload: SendHistoryEmailRequest,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Envia um PDF já arquivado no histórico usando o Gmail conectado do perfil logado."""
    owner_res = await db.execute(
        select(UserAccount).where(UserAccount.email == user["sub"].lower())
    )
    owner = owner_res.scalar_one_or_none()
    if not owner or not owner.gmail_refresh_token_enc:
        raise HTTPException(
            status_code=400,
            detail="Sua conta Gmail não está conectada. Conecte na aba Administração & Conta antes de enviar.",
        )

    rec_res = await db.execute(
        select(AuditReportHistory).where(AuditReportHistory.id == history_id)
    )
    record = rec_res.scalar_one_or_none()
    if not record:
        raise HTTPException(status_code=404, detail="Relatório histórico não encontrado.")

    raw_to = payload.recipients if isinstance(payload.recipients, list) else [payload.recipients]
    raw_cc = (
        payload.cc_recipients
        if isinstance(payload.cc_recipients, list)
        else ([payload.cc_recipients] if payload.cc_recipients else [])
    )
    to_list = _sanitize_email_list(raw_to)
    cc_list = _sanitize_email_list(raw_cc)
    if not to_list:
        raise HTTPException(status_code=400, detail="Informe ao menos um destinatário válido.")

    use_signature = (
        payload.include_signature
        if payload.include_signature is not None
        else payload.include_signature_card
    )

    snapshot = dict(record.snapshot_payload or {})
    if not snapshot.get("holder_info"):
        map_res = await db.execute(
            select(ClientMapping).where(ClientMapping.id == record.client_mapping_id)
        )
        client_map = map_res.scalar_one_or_none()
        snapshot["holder_info"] = await _resolve_holder_info(db, client_map)

    letterhead = await _resolve_letterhead(db, snapshot.get("letterhead_id"))
    pdf_bytes, _ = generate_softlan_audit_pdf(
        snapshot, generated_by=record.generated_by, letterhead=letterhead
    )

    safe_client = _safe_filename_part(record.client_name)
    filename = f"Auditoria_SoftlanTI_{record.reference_month}_{safe_client}.pdf"

    placeholders = build_audit_placeholders(
        snapshot,
        generated_by=record.generated_by,
        sha256_hash=record.sha256_hash,
    )
    subject = resolve_placeholders(payload.subject, placeholders)
    body = resolve_placeholders(payload.body, placeholders)

    try:
        await GmailService().send_pdf_email(
            encrypted_refresh_token=owner.gmail_refresh_token_enc,
            sender_email=owner.email,
            to_emails=to_list,
            cc_emails=cc_list,
            subject=subject,
            body_text=body,
            pdf_bytes=pdf_bytes,
            pdf_filename=filename,
            signature_card_data=(
                owner.email_signature_data if use_signature else None
            ),
        )
    except Exception:
        logger.exception("Falha ao enviar PDF via Gmail para history_id=%s", history_id)
        raise HTTPException(
            status_code=400,
            detail="Não foi possível enviar o e-mail via Gmail agora. Verifique sua conexão OAuth.",
        )

    logger.info(
        "AUDIT_EVENT action=send_email history_id=%s recipients_count=%s",
        record.id,
        len(to_list) + len(cc_list),
    )
    await record_security_audit(
        db,
        actor_email=user["sub"],
        actor_role=user.get("role", "user"),
        action="send_email",
        resource_type="audit_report",
        resource_id=record.id,
        details={"recipients_count": len(to_list) + len(cc_list)},
    )
    return {"ok": True, "recipients": to_list, "filename": filename}


# ==================== GMAIL OAUTH & AGENDAMENTOS POR PERFIL ====================


@router.get("/gmail/status")
async def gmail_status(
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    res = await db.execute(select(UserAccount).where(UserAccount.email == user["sub"].lower()))
    account = res.scalar_one_or_none()
    is_connected = False
    status_warning: str | None = None

    if account and account.gmail_refresh_token_enc:
        is_connected, status_warning = await GmailService().verify_refresh_token(
            account.gmail_refresh_token_enc
        )

    return {
        "connected": is_connected,
        "status_warning": status_warning,
        "email": user["sub"].lower(),
        "connected_at": account.gmail_connected_at if (account and is_connected) else None,
        "has_signature_card": bool(account and account.email_signature_data),
        "signature_card_data": account.email_signature_data if account else None,
    }


@router.get("/gmail/connect")
async def gmail_connect_url(user: dict = Depends(get_current_user)):
    state_payload = {
        "sub": user["sub"].lower(),
        "purpose": "gmail_oauth",
        "exp": datetime.now(timezone.utc) + timedelta(minutes=10),
    }
    state = jwt.encode(state_payload, settings.SECRET_KEY, algorithm="HS256")
    try:
        auth_url = GmailService().build_auth_url(state=state, login_hint=user["sub"].lower())
        return {"auth_url": auth_url}
    except Exception:
        logger.exception("Falha ao montar URL OAuth do Gmail")
        raise HTTPException(
            status_code=400,
            detail="Não foi possível iniciar a conexão com o Gmail agora.",
        )


@router.get("/gmail/callback")
async def gmail_oauth_callback(
    code: str,
    state: str,
    db: AsyncSession = Depends(get_db),
):
    try:
        decoded = jwt.decode(state, settings.SECRET_KEY, algorithms=["HS256"])
        if decoded.get("purpose") != "gmail_oauth" or not decoded.get("sub"):
            raise ValueError("Estado OAuth inválido.")
        email = str(decoded["sub"]).lower()
    except Exception:
        return RedirectResponse(f"{settings.FRONTEND_URL}/?gmail=error")

    try:
        refresh_token = await GmailService().exchange_code_for_refresh_token(code)
        res = await db.execute(select(UserAccount).where(UserAccount.email == email))
        account = res.scalar_one_or_none()
        if not account:
            raise RuntimeError("Perfil de usuário não encontrado.")

        account.gmail_refresh_token_enc = encrypt_token(refresh_token)
        account.gmail_connected_at = datetime.now(timezone.utc)
        await db.commit()
        logger.info("AUDIT_EVENT action=gmail_connected user_id=%s", account.id)
        await record_security_audit(
            db,
            actor_email=account.email,
            actor_role=account.role,
            action="gmail_connected",
            resource_type="user_account",
            resource_id=account.id,
        )
        return RedirectResponse(f"{settings.FRONTEND_URL}/?gmail=connected")
    except Exception:
        logger.exception("Falha no callback OAuth do Gmail")
        return RedirectResponse(f"{settings.FRONTEND_URL}/?gmail=error")


@router.post("/gmail/disconnect")
async def gmail_disconnect(
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    res = await db.execute(select(UserAccount).where(UserAccount.email == user["sub"].lower()))
    account = res.scalar_one_or_none()
    if account:
        account.gmail_refresh_token_enc = None
        account.gmail_connected_at = None
        await db.commit()
        logger.info("AUDIT_EVENT action=gmail_disconnected user_id=%s", account.id)
        await record_security_audit(
            db,
            actor_email=account.email,
            actor_role=account.role,
            action="gmail_disconnected",
            resource_type="user_account",
            resource_id=account.id,
        )
    return {"connected": False}


@router.put("/gmail/signature")
async def save_gmail_signature(
    payload: SignatureCardUpdate,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    _validate_base64_image(payload.image_data, max_len=2_800_000, max_mb_label="2 MB")
    res = await db.execute(select(UserAccount).where(UserAccount.email == user["sub"].lower()))
    account = res.scalar_one_or_none()
    if not account:
        raise HTTPException(status_code=404, detail="Perfil não encontrado.")
    account.email_signature_data = payload.image_data
    await db.commit()
    return {"has_signature_card": True, "signature_card_data": account.email_signature_data}


@router.delete("/gmail/signature")
async def delete_gmail_signature(
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    res = await db.execute(select(UserAccount).where(UserAccount.email == user["sub"].lower()))
    account = res.scalar_one_or_none()
    if account:
        account.email_signature_data = None
        await db.commit()
    return {"has_signature_card": False, "signature_card_data": None}


@router.get("/schedules")
async def list_schedules(
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    res = await db.execute(
        select(ScheduledEmailJob)
        .where(ScheduledEmailJob.owner_email == user["sub"].lower())
        .order_by(desc(ScheduledEmailJob.created_at))
    )
    return res.scalars().all()


@router.post("/schedules")
async def create_schedule(
    payload: ScheduledEmailJobCreate,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    data = payload.model_dump()
    data["recipients"] = _normalize_recipients_field(data.get("recipients"))
    if data.get("cc_recipients") is not None:
        cleaned_cc = _normalize_recipients_field(data.get("cc_recipients"))
        data["cc_recipients"] = cleaned_cc or None
    data["whatsapp_recipients"] = _sanitize_whatsapp_list(data.get("whatsapp_recipients"))

    channel = data.get("dispatch_channel", "email")
    if channel in ("email", "both") and not data["recipients"]:
        raise HTTPException(
            status_code=400,
            detail="Informe ao menos um destinatário de e-mail válido.",
        )
    if channel in ("whatsapp", "both") and not data["whatsapp_recipients"]:
        raise HTTPException(
            status_code=400,
            detail="Informe ao menos um número de WhatsApp válido (com DDD).",
        )

    job = ScheduledEmailJob(
        owner_email=user["sub"].lower(),
        **data,
    )
    db.add(job)
    await db.commit()
    await db.refresh(job)
    logger.info(
        "AUDIT_EVENT action=create_schedule job_id=%s client_id=%s channel=%s",
        job.id,
        job.client_mapping_id,
        channel,
    )
    await record_security_audit(
        db,
        actor_email=user["sub"],
        actor_role=user.get("role", "user"),
        action="create_schedule",
        resource_type="schedule",
        resource_id=job.id,
        details={"client_mapping_id": job.client_mapping_id, "channel": channel},
    )
    return job


@router.put("/schedules/{job_id}")
async def update_schedule(
    job_id: int,
    payload: ScheduledEmailJobUpdate,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    res = await db.execute(
        select(ScheduledEmailJob).where(
            ScheduledEmailJob.id == job_id,
            ScheduledEmailJob.owner_email == user["sub"].lower(),
        )
    )
    job = res.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Agendamento não encontrado.")

    updates = payload.model_dump(exclude_unset=True)
    if "recipients" in updates:
        updates["recipients"] = _normalize_recipients_field(updates["recipients"])
    if "cc_recipients" in updates:
        cleaned_cc = _normalize_recipients_field(updates["cc_recipients"])
        updates["cc_recipients"] = cleaned_cc or None
    if "whatsapp_recipients" in updates and updates["whatsapp_recipients"] is not None:
        updates["whatsapp_recipients"] = _sanitize_whatsapp_list(updates["whatsapp_recipients"])

    for k, v in updates.items():
        setattr(job, k, v)

    channel = getattr(job, "dispatch_channel", "email") or "email"
    if channel in ("email", "both") and not (job.recipients or "").strip():
        raise HTTPException(
            status_code=400,
            detail="Informe ao menos um destinatário de e-mail válido.",
        )
    if channel in ("whatsapp", "both") and not (job.whatsapp_recipients or []):
        raise HTTPException(
            status_code=400,
            detail="Informe ao menos um número de WhatsApp válido (com DDD).",
        )

    await db.commit()
    await db.refresh(job)
    logger.info("AUDIT_EVENT action=update_schedule job_id=%s channel=%s", job.id, channel)
    await record_security_audit(
        db,
        actor_email=user["sub"],
        actor_role=user.get("role", "user"),
        action="update_schedule",
        resource_type="schedule",
        resource_id=job.id,
        details={"channel": channel, "is_active": job.is_active},
    )
    return job


@router.delete("/schedules/{job_id}")
async def delete_schedule(
    job_id: int,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    res = await db.execute(
        select(ScheduledEmailJob).where(
            ScheduledEmailJob.id == job_id,
            ScheduledEmailJob.owner_email == user["sub"].lower(),
        )
    )
    job = res.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Agendamento não encontrado.")

    await db.delete(job)
    await db.commit()
    logger.info("AUDIT_EVENT action=delete_schedule job_id=%s", job_id)
    await record_security_audit(
        db,
        actor_email=user["sub"],
        actor_role=user.get("role", "user"),
        action="delete_schedule",
        resource_type="schedule",
        resource_id=job_id,
    )
    return {"deleted": True, "id": job_id}


@router.post("/schedules/{job_id}/run-now")
async def run_schedule_now(
    job_id: int,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    res = await db.execute(
        select(ScheduledEmailJob).where(
            ScheduledEmailJob.id == job_id,
            ScheduledEmailJob.owner_email == user["sub"].lower(),
        )
    )
    job = res.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Agendamento não encontrado.")

    result = await execute_scheduled_job(job.id)
    if not result.get("ok"):
        raise HTTPException(status_code=400, detail=result.get("error", "Falha no envio."))
    return result