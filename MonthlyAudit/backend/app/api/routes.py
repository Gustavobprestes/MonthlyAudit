import asyncio
import logging
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Awaitable

import jwt
from fastapi import APIRouter, Depends, HTTPException, Response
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
    PdfLetterheadCreate,
    ReportTemplateCreate,
    ScheduledEmailJobCreate,
    ScheduledEmailJobUpdate,
    SendHistoryEmailRequest,
    SignatureCardUpdate,
    UserRoleUpdate,
)
from app.services.bitdefender_service import BitdefenderService
from app.services.glpi_service import GLPIService
from app.services.gmail_service import GmailService, encrypt_token
from app.services.pdf_service import generate_softlan_audit_pdf
from app.services.scheduler_service import execute_scheduled_job
from app.services.zabbix_service import ZabbixService

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1")

EXTERNAL_COLLECT_TIMEOUT_SECONDS = 45.0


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
    except Exception as exc:
        msg = f"{source_name}: {exc}"
        logger.exception("Falha na coleta de %s", source_name)
        return None, msg


def _normalize_hostname(raw: str) -> str:
    """Normaliza hostname para cruzamento entre inventário GLPI e Bitdefender GravityZone."""
    base = str(raw or "").strip().lower().split(".")[0]
    return re.sub(r"[^a-z0-9]", "", base)


def _sanitize_email_list(emails: list[str] | None) -> list[str]:
    """Limpa, valida formato básico e remove duplicatas da lista de e-mails do titular."""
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
    response.set_cookie(
        key="softlan_session",
        value=token,
        httponly=True,
        secure=settings.APP_ENV == "production",
        samesite="lax",
        max_age=43200,
    )
    return {
        "authenticated": True,
        "user": {
            "sub": account.email,
            "name": account.name,
            "picture": account.picture,
            "role": account.role,
        },
    }


@router.post("/auth/dev-login")
async def login_dev_mock(
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    if not settings.DEV_MOCK_MODE:
        raise HTTPException(status_code=403, detail="Modo de simulação desabilitado em produção.")
    mock_email = "gustavo@softlanti.com.br"
    mock_user = {
        "email": mock_email,
        "name": "Gustavo Prestes (Modo Local)",
        "picture": "",
    }
    account = await _sync_user_account(db, mock_user)
    token = create_session_jwt(mock_user, role=account.role)
    response.set_cookie(
        key="softlan_session",
        value=token,
        httponly=True,
        secure=False,
        samesite="lax",
        max_age=43200,
    )
    return {
        "authenticated": True,
        "user": {
            "sub": account.email,
            "name": account.name,
            "picture": account.picture,
            "role": account.role,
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
    return {"user": user}


@router.post("/auth/logout")
async def auth_logout(response: Response):
    response.delete_cookie("softlan_session")
    return {"authenticated": False}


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
            detail="Contas Root Admin (gustavo@softlanti.com.br e gbonaguraprestes@gmail.com) são protegidas e imutáveis.",
        )
    if account.email == admin["sub"].lower() and payload.role != "admin":
        raise HTTPException(
            status_code=400,
            detail="Você não pode remover seu próprio privilégio administrativo.",
        )
    account.role = payload.role
    await db.commit()
    await db.refresh(account)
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
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail=f"Não foi possível extrair os dados do chamado no GLPI: {exc}",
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
    return {"deleted": True, "id": account_id}


# ==================== ECOSSISTEMAS DE CLIENTES ====================


@router.get("/clients")
async def list_client_mappings(
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    res = await db.execute(select(ClientMapping).order_by(ClientMapping.display_name))
    return res.scalars().all()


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
    if not payload.image_data.startswith("data:image/"):
        raise HTTPException(status_code=400, detail="Envie uma imagem PNG, JPG ou WebP válida.")
    if len(payload.image_data) > 6_000_000:
        raise HTTPException(status_code=400, detail="A imagem do timbrado deve ter no máximo 4 MB.")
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
    tpl = ReportTemplate(**payload.model_dump(), created_by=admin["sub"])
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
    ):
        if field in payload:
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

    glpi = GLPIService()
    bd = BitdefenderService()
    zbx = ZabbixService()

    (glpi_raw, glpi_err), (bd_data, bd_err), (zbx_data, zbx_err) = await asyncio.gather(
        _collect_source_safely("GLPI", glpi.collect_client_audit(client_map.glpi_entity_id, month)),
        _collect_source_safely(
            "Bitdefender", bd.collect_security_audit(client_map.bitdefender_company_id, month)
        ),
        _collect_source_safely(
            "Zabbix", zbx.collect_backup_audit(client_map.zabbix_host_slug, month)
        ),
    )

    collection_warnings = [err for err in (glpi_err, bd_err, zbx_err) if err]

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

    provimento = glpi_data.pop("provimento_cnj", None)
    plantao_obito = glpi_data.pop("plantao_obito", []) or []

    normalized_backup = None
    if zbx_data and isinstance(zbx_data, dict):
        normalized_backup = {
            "host_slug": zbx_data.get("host_slug", client_map.zabbix_host_slug or ""),
            "overall_sla_percent": zbx_data.get("overall_sla_percent", 100.0),
            "active_channels": zbx_data.get("active_channels") or [],
            "disk_usage": zbx_data.get("disk_usage") or [],
            "analyst_note": zbx_data.get(
                "analyst_note",
                "Rotinas de cópia de segurança auditadas via telemetria Zabbix / Backblaze B2.",
            ),
            "error": zbx_data.get("error") or zbx_err,
        }
    elif zbx_err and client_map.zabbix_host_slug:
        normalized_backup = {
            "host_slug": client_map.zabbix_host_slug,
            "overall_sla_percent": 0.0,
            "active_channels": [],
            "disk_usage": [],
            "analyst_note": "Falha temporária na coleta de backups.",
            "error": zbx_err,
        }

    normalized_bd = None
    if bd_data and isinstance(bd_data, dict):
        normalized_bd = {
            "total_endpoints": bd_data.get("total_endpoints", 0),
            "managed_endpoints": bd_data.get("managed_endpoints", 0),
            "clean_endpoints": bd_data.get("clean_endpoints", 0),
            "endpoints_with_issues": bd_data.get("endpoints_with_issues", 0),
            "quarantine_items": bd_data.get("quarantine_items", 0),
            "total_blocked_events": bd_data.get("total_blocked_events", 0),
            "security_health_percent": bd_data.get("security_health_percent", 100.0),
            "total_seats": bd_data.get("total_seats", bd_data.get("total_endpoints", 0)),
            "used_seats": bd_data.get("used_seats", bd_data.get("managed_endpoints", 0)),
            "expiration_date": bd_data.get("expiration_date", "Não informada"),
            "product_name": bd_data.get("product_name", "GravityZone"),
            "endpoints": bd_data.get("endpoints") or [],
            "threat_events": bd_data.get("threat_events") or [],
            "error": bd_data.get("error") or bd_err,
        }
    elif bd_err and client_map.bitdefender_company_id:
        normalized_bd = {
            "total_endpoints": 0,
            "managed_endpoints": 0,
            "clean_endpoints": 0,
            "endpoints_with_issues": 0,
            "quarantine_items": 0,
            "total_blocked_events": 0,
            "security_health_percent": 0.0,
            "total_seats": 0,
            "used_seats": 0,
            "expiration_date": "Indisponível",
            "product_name": "GravityZone",
            "endpoints": [],
            "threat_events": [],
            "error": bd_err,
        }

    glpi_machines = (glpi_data.get("inventory") or {}).get("machines") or []
    bd_endpoints = (normalized_bd or {}).get("endpoints") or []
    unified_assets = _merge_inventory_and_bitdefender(glpi_machines, bd_endpoints)

    return {
        "client_mapping_id": client_map.id,
        "client_name": client_map.display_name,
        "reference_month": month,
        "template_name": "Padrão Completo Softlan TI",
        "letterhead_id": None,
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

    letterhead = await _resolve_letterhead(db, record.snapshot_payload.get("letterhead_id"))
    pdf_bytes, _ = generate_softlan_audit_pdf(
        record.snapshot_payload, generated_by=record.generated_by, letterhead=letterhead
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

    to_list = [e.strip() for e in payload.recipients.replace(";", ",").split(",") if e.strip()]
    cc_list = (
        [e.strip() for e in payload.cc_recipients.replace(";", ",").split(",") if e.strip()]
        if payload.cc_recipients
        else []
    )
    if not to_list:
        raise HTTPException(status_code=400, detail="Informe ao menos um destinatário válido.")

    letterhead = await _resolve_letterhead(db, record.snapshot_payload.get("letterhead_id"))
    pdf_bytes, _ = generate_softlan_audit_pdf(
        record.snapshot_payload, generated_by=record.generated_by, letterhead=letterhead
    )

    safe_client = record.client_name.replace(" ", "_")
    filename = f"Auditoria_SoftlanTI_{record.reference_month}_{safe_client}.pdf"

    subject = payload.subject.replace("{cliente}", record.client_name).replace(
        "{mes}", record.reference_month
    )
    body = payload.body.replace("{cliente}", record.client_name).replace(
        "{mes}", record.reference_month
    )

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
                owner.email_signature_data if payload.include_signature_card else None
            ),
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Falha ao enviar via Gmail: {exc}")

    return {"ok": True, "recipients": to_list, "filename": filename}


# ==================== GMAIL OAUTH & AGENDAMENTOS POR PERFIL ====================


@router.get("/gmail/status")
async def gmail_status(
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    res = await db.execute(select(UserAccount).where(UserAccount.email == user["sub"].lower()))
    account = res.scalar_one_or_none()
    return {
        "connected": bool(account and account.gmail_refresh_token_enc),
        "email": user["sub"].lower(),
        "connected_at": account.gmail_connected_at if account else None,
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
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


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
        return RedirectResponse(f"{settings.FRONTEND_URL}/?gmail=connected")
    except Exception:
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
    return {"connected": False}


@router.put("/gmail/signature")
async def save_gmail_signature(
    payload: SignatureCardUpdate,
    db: AsyncSession = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    if not payload.image_data.startswith("data:image/"):
        raise HTTPException(status_code=400, detail="Envie uma imagem PNG, JPG ou WebP válida.")
    if len(payload.image_data) > 2_800_000:
        raise HTTPException(status_code=400, detail="A imagem deve ter no máximo 2 MB.")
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
    job = ScheduledEmailJob(
        owner_email=user["sub"].lower(),
        **payload.model_dump(),
    )
    db.add(job)
    await db.commit()
    await db.refresh(job)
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

    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(job, k, v)
    await db.commit()
    await db.refresh(job)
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