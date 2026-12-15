import asyncio
import ipaddress
import logging
import random
from datetime import datetime
from typing import Optional
from urllib.parse import urlparse

import httpx
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import desc, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import AsyncSessionLocal, get_db
from app.core.security import create_session_jwt, get_current_user, require_admin
from app.models.domain import (
    AuditReportHistory,
    ClientAccount,
    ClientMapping,
    PdfLetterhead,
    ReportTemplate,
    WhatsappDispatchLog,
    WhatsappMessageTemplate,
)
from app.services.digisac_service import (
    DEFAULT_WHATSAPP_TEMPLATE,
    DigisacClient,
    format_phone_display,
    get_effective_digisac_credentials,
    is_valid_br_phone,
    normalize_br_phone,
    render_whatsapp_message,
    save_digisac_credentials,
)
from app.services.pdf_service import generate_softlan_audit_pdf

logger = logging.getLogger("softlan.digisac.api")
digisac_router = APIRouter()


class _StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class DigisacConfigUpdate(_StrictModel):
    base_url: str = Field(..., min_length=8, max_length=512)
    api_token: Optional[str] = Field(default=None, max_length=2048)
    default_service_id: Optional[str] = Field(default=None, max_length=128)
    default_service_name: Optional[str] = Field(default=None, max_length=255)
    is_enabled: bool = True


class DigisacServiceItem(BaseModel):
    id: str
    name: str
    status: Optional[str] = None


class DigisacConfigRead(BaseModel):
    provider: str = "digisac"
    base_url: str
    has_token: bool
    masked_token: Optional[str] = None
    default_service_id: Optional[str] = None
    default_service_name: Optional[str] = None
    is_enabled: bool
    updated_by_email: Optional[str] = None
    updated_at: Optional[datetime] = None


class DigisacTestResult(BaseModel):
    ok: bool
    message: str
    services: list[DigisacServiceItem] = []


class WhatsappTemplateCreate(_StrictModel):
    name: str = Field(..., min_length=2, max_length=255)
    description: Optional[str] = Field(default=None, max_length=512)
    message_body: str = Field(..., min_length=5, max_length=4000)
    is_default: bool = False


class WhatsappTemplateRead(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    message_body: str
    is_default: bool
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class SendWhatsappFromHistoryRequest(_StrictModel):
    phones: list[str] = Field(..., min_length=1, max_length=25)
    message_text: Optional[str] = Field(default=None, max_length=4000)
    whatsapp_template_id: Optional[int] = None
    service_id: Optional[str] = Field(default=None, max_length=128)


class SendWhatsappCollectRequest(_StrictModel):
    client_mapping_id: int
    reference_month: str = Field(..., pattern=r"^\d{4}-\d{2}$")
    phones: list[str] = Field(default_factory=list, max_length=25)
    message_text: Optional[str] = Field(default=None, max_length=4000)
    whatsapp_template_id: Optional[int] = None
    report_template_id: Optional[int] = None
    letterhead_id: Optional[int] = None
    service_id: Optional[str] = Field(default=None, max_length=128)
    save_to_history: bool = True


class BatchWhatsappItem(_StrictModel):
    client_mapping_id: int
    history_report_id: Optional[int] = None
    phones: list[str] = Field(default_factory=list, max_length=25)


class SendWhatsappBatchRequest(_StrictModel):
    items: list[BatchWhatsappItem] = Field(..., min_length=1, max_length=150)
    reference_month: str = Field(..., pattern=r"^\d{4}-\d{2}$")
    message_text: Optional[str] = Field(default=None, max_length=4000)
    whatsapp_template_id: Optional[int] = None
    report_template_id: Optional[int] = None
    letterhead_id: Optional[int] = None
    service_id: Optional[str] = Field(default=None, max_length=128)


class WhatsappDispatchLogRead(BaseModel):
    id: int
    client_mapping_id: Optional[int] = None
    history_report_id: Optional[int] = None
    client_name: str
    reference_month: str
    recipient_phone: str
    recipient_label: Optional[str] = None
    message_sent: str
    pdf_filename: str
    trigger_source: str
    dispatched_by_email: str
    status: str
    digisac_message_id: Optional[str] = None
    error_detail: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AccountWhatsappUpdate(_StrictModel):
    whatsapp_numbers: list[str] = Field(default_factory=list, max_length=25)


def _user_email(user: dict) -> str:
    return str(user.get("sub") or user.get("email") or "system@softlanti.com.br")


def _validate_digisac_base_url(raw_url: str) -> str:
    """Valida a URL base do Digisac exigindo HTTPS e bloqueando hosts internos/privados (anti-SSRF)."""
    cleaned = str(raw_url or "").strip()
    parsed = urlparse(cleaned)
    if parsed.scheme != "https" or not parsed.hostname:
        raise HTTPException(
            status_code=400,
            detail="A URL do Digisac deve usar HTTPS válido (ex.: https://suaempresa.digisac.co).",
        )
    host = parsed.hostname.lower()
    if host in {"localhost", "127.0.0.1", "0.0.0.0", "::1"} or host.endswith(".local"):
        raise HTTPException(
            status_code=400,
            detail="Host interno não permitido para a URL do Digisac.",
        )
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            raise HTTPException(
                status_code=400,
                detail="Endereço IP privado ou reservado não permitido.",
            )
    except ValueError:
        pass
    return cleaned


def _sanitize_phone_list(raw_phones: list[str]) -> list[str]:
    cleaned: list[str] = []
    seen: set[str] = set()
    for p in raw_phones or []:
        norm = normalize_br_phone(p)
        if not norm:
            continue
        if not is_valid_br_phone(norm):
            raise HTTPException(
                status_code=400,
                detail=f"Telefone WhatsApp inválido: '{p}'. Informe DDD + número (ex: (41) 99999-8888).",
            )
        formatted = format_phone_display(norm)
        if formatted not in seen:
            seen.add(formatted)
            cleaned.append(formatted)
    return cleaned


async def _find_holder_for_client(db: AsyncSession, client: ClientMapping) -> Optional[ClientAccount]:
    if client.client_account_id:
        res = await db.execute(select(ClientAccount).where(ClientAccount.id == client.client_account_id))
        acc = res.scalar_one_or_none()
        if acc:
            return acc
    res = await db.execute(
        select(ClientAccount).where(ClientAccount.glpi_entity_id == client.glpi_entity_id).limit(1)
    )
    return res.scalar_one_or_none()


async def _load_letterhead_dict(db: AsyncSession, letterhead_id: Optional[int]) -> Optional[dict]:
    if not letterhead_id:
        return None
    res = await db.execute(select(PdfLetterhead).where(PdfLetterhead.id == letterhead_id))
    lh = res.scalar_one_or_none()
    if not lh:
        return None
    return {
        "image_data": lh.image_data,
        "margin_top_mm": lh.margin_top_mm,
        "margin_bottom_mm": lh.margin_bottom_mm,
        "hide_default_header": lh.hide_default_header,
        "hide_default_footer": lh.hide_default_footer,
    }


async def _resolve_whatsapp_message_text(
    db: AsyncSession,
    *,
    custom_text: Optional[str],
    whatsapp_template_id: Optional[int],
    client_name: str,
    holder_name: Optional[str],
    reference_month: str,
    sha256_hash: str,
) -> str:
    raw_template = (custom_text or "").strip()
    if not raw_template and whatsapp_template_id:
        t_res = await db.execute(
            select(WhatsappMessageTemplate).where(WhatsappMessageTemplate.id == whatsapp_template_id)
        )
        tpl = t_res.scalar_one_or_none()
        if tpl:
            raw_template = tpl.message_body

    if not raw_template:
        def_res = await db.execute(
            select(WhatsappMessageTemplate).where(WhatsappMessageTemplate.is_default.is_(True)).limit(1)
        )
        def_tpl = def_res.scalar_one_or_none()
        if def_tpl:
            raw_template = def_tpl.message_body

    return render_whatsapp_message(
        raw_template,
        client_name=client_name,
        holder_name=holder_name,
        reference_month=reference_month,
        sha256_hash=sha256_hash,
    )


async def _collect_and_render_pdf(
    db: AsyncSession,
    *,
    client: ClientMapping,
    reference_month: str,
    report_template_id: Optional[int],
    letterhead_id: Optional[int],
    generated_by: str,
    save_to_history: bool = True,
) -> tuple[bytes, str, Optional[int]]:
    service_jwt = create_session_jwt({"email": generated_by, "name": generated_by}, role="user")
    async with httpx.AsyncClient(timeout=120.0) as http_client:
        collect_resp = await http_client.get(
            f"http://127.0.0.1:8000/api/v1/audit/collect/{client.id}",
            params={"month": reference_month},
            cookies={"softlan_session": service_jwt},
        )
        if collect_resp.status_code != 200:
            logger.error(
                "Falha na coleta interna para client_id=%s status=%s",
                client.id,
                collect_resp.status_code,
            )
            raise RuntimeError(
                f"Falha ao coletar telemetria do cliente {client.display_name}."
            )
        audit_payload = collect_resp.json()

    template_name = str(audit_payload.get("template_name") or "Padrão Completo Softlan TI")
    effective_lh_id = letterhead_id or audit_payload.get("letterhead_id")

    if report_template_id:
        t_res = await db.execute(select(ReportTemplate).where(ReportTemplate.id == report_template_id))
        tpl = t_res.scalar_one_or_none()
        if tpl:
            template_name = tpl.name
            audit_payload["template_name"] = tpl.name
            audit_payload["show_glpi_tickets"] = tpl.show_glpi_tickets
            audit_payload["show_glpi_inventory"] = tpl.show_glpi_inventory
            audit_payload["show_provimento_cnj"] = tpl.show_provimento_cnj
            audit_payload["show_plantao_obito"] = tpl.show_plantao_obito
            audit_payload["show_bitdefender"] = tpl.show_bitdefender
            audit_payload["show_backups"] = tpl.show_backups
            if tpl.default_executive_summary and tpl.default_executive_summary.strip():
                audit_payload["executive_summary"] = tpl.default_executive_summary
            if not letterhead_id and tpl.letterhead_id:
                effective_lh_id = tpl.letterhead_id

    audit_payload["letterhead_id"] = effective_lh_id
    lh_dict = await _load_letterhead_dict(db, effective_lh_id)

    pdf_bytes, sha256_hash = generate_softlan_audit_pdf(
        audit_payload,
        generated_by=generated_by,
        letterhead=lh_dict,
    )

    hist_id: Optional[int] = None
    if save_to_history:
        hist = AuditReportHistory(
            client_mapping_id=client.id,
            client_name=client.display_name,
            reference_month=reference_month,
            template_name=template_name,
            snapshot_payload=audit_payload,
            sha256_hash=sha256_hash,
            generated_by=generated_by,
        )
        db.add(hist)
        await db.flush()
        hist_id = hist.id

    return pdf_bytes, sha256_hash, hist_id


# ==============================================================================
# 1. CONFIGURAÇÃO DIGISAC (ADMIN) & STATUS
# ==============================================================================


@digisac_router.get("/admin/digisac/config", response_model=DigisacConfigRead)
async def get_digisac_config(
    _: dict = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    creds = await get_effective_digisac_credentials(db)
    tok = creds["api_token"] or ""
    masked = f"{tok[:6]}...{tok[-4:]}" if len(tok) > 12 else ("••••••" if tok else None)
    return DigisacConfigRead(
        provider="digisac",
        base_url=creds["raw_url"],
        has_token=bool(tok),
        masked_token=masked,
        default_service_id=creds["default_service_id"],
        default_service_name=creds["default_service_name"],
        is_enabled=creds["is_enabled"],
        updated_by_email=creds["updated_by_email"],
        updated_at=creds["updated_at"],
    )


@digisac_router.put("/admin/digisac/config", response_model=DigisacConfigRead)
async def update_digisac_config(
    payload: DigisacConfigUpdate,
    admin_user: dict = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    safe_base_url = _validate_digisac_base_url(payload.base_url)
    await save_digisac_credentials(
        db,
        base_url=safe_base_url,
        api_token=payload.api_token,
        default_service_id=payload.default_service_id,
        default_service_name=payload.default_service_name,
        is_enabled=payload.is_enabled,
        updated_by_email=_user_email(admin_user),
    )
    logger.info("AUDIT_EVENT action=update_digisac_config enabled=%s", payload.is_enabled)
    return await get_digisac_config(admin_user, db)


@digisac_router.post("/admin/digisac/test", response_model=DigisacTestResult)
async def test_digisac_connection(
    payload: Optional[DigisacConfigUpdate] = None,
    _: dict = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    creds = await get_effective_digisac_credentials(db)
    raw_url = (payload.base_url if payload else None) or creds["raw_url"]
    base_url = _validate_digisac_base_url(raw_url)
    token = (payload.api_token.strip() if payload and payload.api_token else None) or creds["api_token"]

    if not token:
        return DigisacTestResult(
            ok=False,
            message="Informe o Token de Acesso Pessoal do Digisac antes de testar a conexão.",
            services=[],
        )

    try:
        client = DigisacClient(base_url=base_url, api_token=token)
        services = await client.list_services()
        return DigisacTestResult(
            ok=True,
            message=f"Conexão validada com sucesso! {len(services)} canal(is) localizado(s) no Digisac.",
            services=[DigisacServiceItem(**s) for s in services],
        )
    except Exception:
        logger.exception("Falha no teste de conexão Digisac")
        return DigisacTestResult(
            ok=False,
            message="Não foi possível conectar ao Digisac. Verifique a URL HTTPS e o Token informados.",
            services=[],
        )


@digisac_router.get("/digisac/status")
async def get_digisac_status(
    _: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    creds = await get_effective_digisac_credentials(db)
    configured = bool(creds["is_enabled"] and creds["api_token"])
    services: list[dict] = []
    if configured:
        try:
            client = DigisacClient(
                base_url=creds["base_url"],
                api_token=creds["api_token"],
                default_service_id=creds["default_service_id"],
            )
            services = await client.list_services()
        except Exception:
            logger.warning("Erro ao listar conexões Digisac")

    return {
        "configured": configured,
        "base_url": creds["raw_url"],
        "default_service_id": creds["default_service_id"],
        "default_service_name": creds["default_service_name"],
        "services": services,
    }


# ==============================================================================
# 2. WHATSAPP NOS TITULARES (ENDPOINT DEDICADO)
# ==============================================================================


@digisac_router.get("/client-accounts/whatsapp-map")
async def get_accounts_whatsapp_map(
    _: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(ClientAccount.id, ClientAccount.whatsapp_numbers))
    return {str(row[0]): list(row[1] or []) for row in res.all()}


@digisac_router.put("/client-accounts/{account_id}/whatsapp")
async def update_account_whatsapp_numbers(
    account_id: int,
    payload: AccountWhatsappUpdate,
    _: dict = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(ClientAccount).where(ClientAccount.id == account_id))
    acc = res.scalar_one_or_none()
    if not acc:
        raise HTTPException(status_code=404, detail="Cadastro de titular não encontrado.")
    acc.whatsapp_numbers = _sanitize_phone_list(payload.whatsapp_numbers)
    await db.commit()
    return {"id": acc.id, "whatsapp_numbers": acc.whatsapp_numbers}


# ==============================================================================
# 3. MODELOS DE MENSAGEM WHATSAPP (PERSONALIZAR PDF)
# ==============================================================================


@digisac_router.get("/whatsapp-templates", response_model=list[WhatsappTemplateRead])
async def list_whatsapp_templates(
    _: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(WhatsappMessageTemplate).order_by(
            desc(WhatsappMessageTemplate.is_default), desc(WhatsappMessageTemplate.id)
        )
    )
    items = res.scalars().all()
    if not items:
        seed = WhatsappMessageTemplate(
            name="Envio Padrão — Auditoria Mensal",
            description="Mensagem executiva padrão com variáveis dinâmicas de titular, competência e hash SHA-256.",
            message_body=DEFAULT_WHATSAPP_TEMPLATE,
            is_default=True,
        )
        db.add(seed)
        await db.commit()
        await db.refresh(seed)
        return [seed]
    return items


@digisac_router.post(
    "/whatsapp-templates", response_model=WhatsappTemplateRead, status_code=status.HTTP_201_CREATED
)
async def create_whatsapp_template(
    payload: WhatsappTemplateCreate,
    _: dict = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    if payload.is_default:
        await db.execute(update(WhatsappMessageTemplate).values(is_default=False))

    tpl = WhatsappMessageTemplate(**payload.model_dump())
    db.add(tpl)
    await db.commit()
    await db.refresh(tpl)
    return tpl


@digisac_router.put("/whatsapp-templates/{template_id}", response_model=WhatsappTemplateRead)
async def update_whatsapp_template(
    template_id: int,
    payload: WhatsappTemplateCreate,
    _: dict = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(WhatsappMessageTemplate).where(WhatsappMessageTemplate.id == template_id)
    )
    tpl = res.scalar_one_or_none()
    if not tpl:
        raise HTTPException(status_code=404, detail="Modelo de mensagem WhatsApp não encontrado.")

    if payload.is_default:
        await db.execute(
            update(WhatsappMessageTemplate)
            .where(WhatsappMessageTemplate.id != template_id)
            .values(is_default=False)
        )

    for k, v in payload.model_dump().items():
        setattr(tpl, k, v)

    await db.commit()
    await db.refresh(tpl)
    return tpl


@digisac_router.delete("/whatsapp-templates/{template_id}")
async def delete_whatsapp_template(
    template_id: int,
    _: dict = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(WhatsappMessageTemplate).where(WhatsappMessageTemplate.id == template_id)
    )
    tpl = res.scalar_one_or_none()
    if not tpl:
        raise HTTPException(status_code=404, detail="Modelo de mensagem WhatsApp não encontrado.")
    await db.delete(tpl)
    await db.commit()
    return {"status": "deleted", "id": template_id}


# ==============================================================================
# 4. DISPAROS WHATSAPP (HISTÓRICO, DIRETO, EM LOTE & LOGS)
# ==============================================================================


@digisac_router.post("/audit/history/{history_id}/send-whatsapp")
async def send_history_report_whatsapp(
    history_id: int,
    payload: SendWhatsappFromHistoryRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    creds = await get_effective_digisac_credentials(db)
    if not creds["is_enabled"] or not creds["api_token"]:
        raise HTTPException(
            status_code=400,
            detail="Integração Digisac não configurada ou desativada. Configure o Token na aba Admin.",
        )

    phones = _sanitize_phone_list(payload.phones)
    if not phones:
        raise HTTPException(status_code=400, detail="Informe pelo menos um número de WhatsApp válido.")

    h_res = await db.execute(select(AuditReportHistory).where(AuditReportHistory.id == history_id))
    hist = h_res.scalar_one_or_none()
    if not hist:
        raise HTTPException(status_code=404, detail="Relatório não encontrado no histórico.")

    cm_res = await db.execute(select(ClientMapping).where(ClientMapping.id == hist.client_mapping_id))
    cm = cm_res.scalar_one_or_none()
    holder = await _find_holder_for_client(db, cm) if cm else None

    client_name = hist.client_name or (cm.display_name if cm else "Cliente")
    holder_name = holder.holder_name if holder else client_name

    snap = dict(hist.snapshot_payload)
    lh_dict = await _load_letterhead_dict(db, snap.get("letterhead_id"))
    pdf_bytes, sha256_hash = generate_softlan_audit_pdf(
        snap,
        generated_by=hist.generated_by,
        letterhead=lh_dict,
    )

    safe_slug = "".join(c if c.isalnum() else "_" for c in client_name)
    filename = f"Auditoria_Mensal_Softlan_{safe_slug}_{hist.reference_month}.pdf"

    msg_text = await _resolve_whatsapp_message_text(
        db,
        custom_text=payload.message_text,
        whatsapp_template_id=payload.whatsapp_template_id,
        client_name=client_name,
        holder_name=holder_name,
        reference_month=hist.reference_month,
        sha256_hash=sha256_hash,
    )

    digisac = DigisacClient(
        base_url=creds["base_url"],
        api_token=creds["api_token"],
        default_service_id=payload.service_id or creds["default_service_id"],
    )

    sender_email = _user_email(current_user)
    results = []
    for idx, phone in enumerate(phones):
        if idx > 0:
            await asyncio.sleep(random.uniform(6.0, 11.0))
        try:
            send_res = await digisac.send_pdf_message(
                phone=phone,
                contact_name=holder_name,
                message_text=msg_text,
                pdf_bytes=pdf_bytes,
                pdf_filename=filename,
                service_id=payload.service_id,
            )
            db.add(
                WhatsappDispatchLog(
                    client_mapping_id=cm.id if cm else None,
                    history_report_id=hist.id,
                    client_name=client_name,
                    reference_month=hist.reference_month,
                    recipient_phone=phone,
                    recipient_label=holder_name,
                    message_sent=msg_text,
                    pdf_filename=filename,
                    trigger_source="manual",
                    dispatched_by_email=sender_email,
                    status="sent",
                    digisac_message_id=send_res.get("message_id"),
                )
            )
            results.append({"phone": phone, "status": "sent", "message_id": send_res.get("message_id")})
        except Exception as exc:
            logger.exception("Falha no envio WhatsApp (history_id=%s)", hist.id)
            db.add(
                WhatsappDispatchLog(
                    client_mapping_id=cm.id if cm else None,
                    history_report_id=hist.id,
                    client_name=client_name,
                    reference_month=hist.reference_month,
                    recipient_phone=phone,
                    recipient_label=holder_name,
                    message_sent=msg_text,
                    pdf_filename=filename,
                    trigger_source="manual",
                    dispatched_by_email=sender_email,
                    status="error",
                    error_detail=str(exc)[:500],
                )
            )
            await db.commit()
            raise HTTPException(
                status_code=502,
                detail="Não foi possível concluir o envio via Digisac. Verifique a conexão e tente novamente.",
            )

    await db.commit()
    logger.info(
        "AUDIT_EVENT action=send_whatsapp_history history_id=%s recipients_count=%s",
        hist.id,
        len(results),
    )
    return {"status": "sent", "results": results}


@digisac_router.post("/whatsapp/send-collect")
async def send_whatsapp_collect(
    payload: SendWhatsappCollectRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    creds = await get_effective_digisac_credentials(db)
    if not creds["is_enabled"] or not creds["api_token"]:
        raise HTTPException(
            status_code=400,
            detail="Integração Digisac não configurada ou desativada. Configure o Token na aba Admin.",
        )

    res = await db.execute(select(ClientMapping).where(ClientMapping.id == payload.client_mapping_id))
    client = res.scalar_one_or_none()
    if not client:
        raise HTTPException(status_code=404, detail="Ecossistema não encontrado.")

    holder = await _find_holder_for_client(db, client)
    phones = _sanitize_phone_list(payload.phones)
    if not phones:
        raise HTTPException(
            status_code=400,
            detail="Informe explicitamente pelo menos um número de WhatsApp de destino.",
        )

    sender_email = _user_email(current_user)
    try:
        pdf_bytes, sha256_hash, hist_id = await _collect_and_render_pdf(
            db,
            client=client,
            reference_month=payload.reference_month,
            report_template_id=payload.report_template_id,
            letterhead_id=payload.letterhead_id,
            generated_by=sender_email,
            save_to_history=payload.save_to_history,
        )
    except Exception:
        logger.exception("Falha ao gerar PDF para envio WhatsApp (client_id=%s)", client.id)
        raise HTTPException(
            status_code=502,
            detail="Não foi possível coletar os dados e gerar o PDF agora. Tente novamente.",
        )

    holder_name = holder.holder_name if holder else client.display_name
    safe_slug = "".join(c if c.isalnum() else "_" for c in client.display_name)
    filename = f"Auditoria_Mensal_Softlan_{safe_slug}_{payload.reference_month}.pdf"

    msg_text = await _resolve_whatsapp_message_text(
        db,
        custom_text=payload.message_text,
        whatsapp_template_id=payload.whatsapp_template_id,
        client_name=client.display_name,
        holder_name=holder_name,
        reference_month=payload.reference_month,
        sha256_hash=sha256_hash,
    )

    digisac = DigisacClient(
        base_url=creds["base_url"],
        api_token=creds["api_token"],
        default_service_id=payload.service_id or creds["default_service_id"],
    )

    results = []
    for idx, phone in enumerate(phones):
        if idx > 0:
            await asyncio.sleep(random.uniform(6.0, 11.0))
        try:
            send_res = await digisac.send_pdf_message(
                phone=phone,
                contact_name=holder_name,
                message_text=msg_text,
                pdf_bytes=pdf_bytes,
                pdf_filename=filename,
                service_id=payload.service_id,
            )
            db.add(
                WhatsappDispatchLog(
                    client_mapping_id=client.id,
                    history_report_id=hist_id,
                    client_name=client.display_name,
                    reference_month=payload.reference_month,
                    recipient_phone=phone,
                    recipient_label=holder_name,
                    message_sent=msg_text,
                    pdf_filename=filename,
                    trigger_source="manual",
                    dispatched_by_email=sender_email,
                    status="sent",
                    digisac_message_id=send_res.get("message_id"),
                )
            )
            results.append({"phone": phone, "status": "sent", "message_id": send_res.get("message_id")})
        except Exception as exc:
            logger.exception("Falha no envio WhatsApp direto (client_id=%s)", client.id)
            db.add(
                WhatsappDispatchLog(
                    client_mapping_id=client.id,
                    history_report_id=hist_id,
                    client_name=client.display_name,
                    reference_month=payload.reference_month,
                    recipient_phone=phone,
                    recipient_label=holder_name,
                    message_sent=msg_text,
                    pdf_filename=filename,
                    trigger_source="manual",
                    dispatched_by_email=sender_email,
                    status="error",
                    error_detail=str(exc)[:500],
                )
            )
            await db.commit()
            raise HTTPException(
                status_code=502,
                detail="Não foi possível concluir o envio via Digisac. Verifique a conexão e tente novamente.",
            )

    await db.commit()
    logger.info(
        "AUDIT_EVENT action=send_whatsapp_collect client_id=%s month=%s recipients_count=%s",
        client.id,
        payload.reference_month,
        len(results),
    )
    return {"status": "sent", "history_report_id": hist_id, "results": results}


async def _run_batch_whatsapp_background(
    payload: SendWhatsappBatchRequest,
    dispatched_by_email: str,
) -> None:
    async with AsyncSessionLocal() as db:
        creds = await get_effective_digisac_credentials(db)
        if not creds["is_enabled"] or not creds["api_token"]:
            logger.error("Disparo em lote WhatsApp abortado: Digisac não configurado.")
            return

        digisac = DigisacClient(
            base_url=creds["base_url"],
            api_token=creds["api_token"],
            default_service_id=payload.service_id or creds["default_service_id"],
        )

        for item_idx, item in enumerate(payload.items):
            if item_idx > 0:
                await asyncio.sleep(random.uniform(12.0, 22.0))

            try:
                res = await db.execute(select(ClientMapping).where(ClientMapping.id == item.client_mapping_id))
                client = res.scalar_one_or_none()
                if not client:
                    continue

                holder = await _find_holder_for_client(db, client)
                raw_phones = item.phones or (list(holder.whatsapp_numbers or []) if holder else [])
                phones = _sanitize_phone_list(raw_phones)
                if not phones:
                    db.add(
                        WhatsappDispatchLog(
                            client_mapping_id=client.id,
                            history_report_id=item.history_report_id,
                            client_name=client.display_name,
                            reference_month=payload.reference_month,
                            recipient_phone="N/A",
                            recipient_label=holder.holder_name if holder else None,
                            message_sent=payload.message_text or "",
                            pdf_filename="",
                            trigger_source="batch",
                            dispatched_by_email=dispatched_by_email,
                            status="error",
                            error_detail="Cliente sem número de WhatsApp cadastrado.",
                        )
                    )
                    await db.commit()
                    continue

                if item.history_report_id:
                    h_res = await db.execute(
                        select(AuditReportHistory).where(AuditReportHistory.id == item.history_report_id)
                    )
                    hist = h_res.scalar_one_or_none()
                    if not hist:
                        continue
                    ref_month = hist.reference_month
                    snap = dict(hist.snapshot_payload)
                    lh_dict = await _load_letterhead_dict(db, snap.get("letterhead_id"))
                    pdf_bytes, sha256_hash = generate_softlan_audit_pdf(
                        snap, generated_by=hist.generated_by, letterhead=lh_dict
                    )
                    hist_id = hist.id
                else:
                    ref_month = payload.reference_month
                    pdf_bytes, sha256_hash, hist_id = await _collect_and_render_pdf(
                        db,
                        client=client,
                        reference_month=ref_month,
                        report_template_id=payload.report_template_id,
                        letterhead_id=payload.letterhead_id,
                        generated_by=dispatched_by_email,
                        save_to_history=True,
                    )

                holder_name = holder.holder_name if holder else client.display_name
                safe_slug = "".join(c if c.isalnum() else "_" for c in client.display_name)
                filename = f"Auditoria_Mensal_Softlan_{safe_slug}_{ref_month}.pdf"

                msg_text = await _resolve_whatsapp_message_text(
                    db,
                    custom_text=payload.message_text,
                    whatsapp_template_id=payload.whatsapp_template_id,
                    client_name=client.display_name,
                    holder_name=holder_name,
                    reference_month=ref_month,
                    sha256_hash=sha256_hash,
                )

                for p_idx, phone in enumerate(phones):
                    if p_idx > 0:
                        await asyncio.sleep(random.uniform(7.0, 12.0))
                    try:
                        send_res = await digisac.send_pdf_message(
                            phone=phone,
                            contact_name=holder_name,
                            message_text=msg_text,
                            pdf_bytes=pdf_bytes,
                            pdf_filename=filename,
                            service_id=payload.service_id,
                        )
                        db.add(
                            WhatsappDispatchLog(
                                client_mapping_id=client.id,
                                history_report_id=hist_id,
                                client_name=client.display_name,
                                reference_month=ref_month,
                                recipient_phone=phone,
                                recipient_label=holder_name,
                                message_sent=msg_text,
                                pdf_filename=filename,
                                trigger_source="batch",
                                dispatched_by_email=dispatched_by_email,
                                status="sent",
                                digisac_message_id=send_res.get("message_id"),
                            )
                        )
                    except Exception as p_exc:
                        logger.exception("Falha em item de lote WhatsApp (client_id=%s)", client.id)
                        db.add(
                            WhatsappDispatchLog(
                                client_mapping_id=client.id,
                                history_report_id=hist_id,
                                client_name=client.display_name,
                                reference_month=ref_month,
                                recipient_phone=phone,
                                recipient_label=holder_name,
                                message_sent=msg_text,
                                pdf_filename=filename,
                                trigger_source="batch",
                                dispatched_by_email=dispatched_by_email,
                                status="error",
                                error_detail=str(p_exc)[:500],
                            )
                        )
                await db.commit()
            except Exception:
                logger.exception("Erro no item de lote WhatsApp (client_id=%s)", item.client_mapping_id)
                await db.rollback()


@digisac_router.post("/whatsapp/send-batch")
async def send_whatsapp_batch(
    payload: SendWhatsappBatchRequest,
    background_tasks: BackgroundTasks,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    creds = await get_effective_digisac_credentials(db)
    if not creds["is_enabled"] or not creds["api_token"]:
        raise HTTPException(
            status_code=400,
            detail="Integração Digisac não configurada ou desativada. Configure o Token na aba Admin.",
        )

    background_tasks.add_task(_run_batch_whatsapp_background, payload, _user_email(current_user))
    logger.info("AUDIT_EVENT action=queue_whatsapp_batch total_items=%s", len(payload.items))
    return {
        "status": "queued",
        "total_items": len(payload.items),
        "message": (
            f"Fila de envio iniciada para {len(payload.items)} ecossistema(s) com intervalo seguro anti-bloqueio."
        ),
    }


@digisac_router.get("/whatsapp/logs", response_model=list[WhatsappDispatchLogRead])
async def list_whatsapp_dispatch_logs(
    _: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(WhatsappDispatchLog).order_by(desc(WhatsappDispatchLog.created_at)).limit(250)
    )
    return res.scalars().all()