import json
import logging
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import delete, or_, select, text, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.domain import (
    AuditReportHistory,
    ClientAccount,
    ClientMapping,
    WhatsappDispatchLog,
)

logger = logging.getLogger("softlan.lgpd")

CURRENT_TERMS_VERSION = "2026.1-LGPD"
DEFAULT_RETENTION_MONTHS = 24

FORBIDDEN_LOG_KEYS = {
    "password",
    "secret",
    "token",
    "refresh_token",
    "api_token",
    "credential",
    "image_data",
    "snapshot_payload",
    "emails",
    "whatsapp_numbers",
    "recipient_phone",
}


def _sanitize_audit_details(details: dict[str, Any] | None) -> dict[str, Any]:
    """Remove segredos e campos de contato bruto antes de gravar na trilha de auditoria."""
    if not details:
        return {}
    clean: dict[str, Any] = {}
    for k, v in details.items():
        key_lower = str(k).lower()
        if any(bad in key_lower for bad in FORBIDDEN_LOG_KEYS):
            continue
        if isinstance(v, (str, int, float, bool)) or v is None:
            clean[str(k)] = v
        elif isinstance(v, list):
            clean[str(k)] = len(v)
    return clean


def get_privacy_notice_payload() -> dict[str, Any]:
    """Retorna o Aviso de Privacidade em camadas (padrão ANPD / Art. 9º Lei 13.709/2018)."""
    return {
        "version": CURRENT_TERMS_VERSION,
        "updated_at": "2026-12-16",
        "controller": {
            "name": "Softlan TI — Engenharia, Infraestrutura e Segurança",
            "dpo_contact": "dpo@softdpo.com.br",
        },
        "quick_summary": [
            {
                "label": "Papel no Tratamento",
                "value": "Controladora dos dados internos da equipe Softlan TI e Operadora dos dados técnicos/cadastrais dos clientes.",
            },
            {
                "label": "Dados Tratados",
                "value": "Identificação corporativa SSO, dados cadastrais de titulares/serventias (CNS, CNPJ/CPF, contatos) e telemetria técnica de TI.",
            },
            {
                "label": "Compartilhamento",
                "value": "Restrito a operadores essenciais (Google Workspace, Digisac, GLPI, Bitdefender e Zabbix/B2). Sem venda ou uso publicitário.",
            },
            {
                "label": "Retenção e Canal DPO",
                "value": "Retenção padrão de 24 meses (ou prazo contratual). Atendimento ao titular via dpo@softdpo.com.br.",
            },
        ],
        "legal_bases": [
            {
                "category": "Analistas e Administradores (@softlanti.com.br)",
                "basis": "Execução de contrato de trabalho, legítimo interesse corporativo e obrigação legal de segurança (Art. 7º, II, V e IX da LGPD).",
                "data_items": "Nome corporativo, e-mail institucional, foto de perfil Google e registros de auditoria.",
            },
            {
                "category": "Titulares de Serventias e Contatos de Clientes",
                "basis": "Execução de contrato de prestação de serviços de TI e auditoria mensal (Art. 7º, V da LGPD).",
                "data_items": "Nome do titular, razão social, CNPJ/CPF, código CNS, e-mails e telefones WhatsApp para entrega de relatórios.",
            },
            {
                "category": "Ativos Computacionais e Infraestrutura Gerenciada",
                "basis": "Execução contratual e proteção da segurança da informação (Art. 7º, V e IX da LGPD).",
                "data_items": "Hostname, IP interno, especificações de hardware, status EDR Bitdefender, rotinas Zabbix e chamados GLPI.",
            },
        ],
        "operators": [
            "Google Workspace (autenticação SSO e envio OAuth restrito ao escopo gmail.send)",
            "Digisac (mensageria corporativa WhatsApp sem abertura de ticket)",
            "GLPI, Bitdefender GravityZone e Zabbix / Backblaze B2 (coleta técnica de telemetria)",
        ],
        "retention_policy": {
            "default_months": DEFAULT_RETENTION_MONTHS,
            "description": "Relatórios históricos e logs de disparo são mantidos por 24 meses (ou prazo contratual específico) e podem ser anonimizados ou expurgados mediante solicitação.",
        },
        "cookies_notice": "Utilizamos apenas o cookie essencial e criptografado 'softlan_session' (HttpOnly) para manter sua sessão autenticada, sem rastreadores publicitários ou de terceiros.",
    }


async def record_security_audit(
    db: AsyncSession,
    *,
    actor_email: str,
    actor_role: str,
    action: str,
    resource_type: str | None = None,
    resource_id: int | str | None = None,
    details: dict[str, Any] | None = None,
) -> None:
    """Persiste evento na tabela security_audit_logs no PostgreSQL (Art. 37 e 46 LGPD)."""
    safe_details = _sanitize_audit_details(details)
    try:
        await db.execute(
            text(
                """
                INSERT INTO security_audit_logs
                    (actor_email, actor_role, action, resource_type, resource_id, details)
                VALUES
                    (:actor_email, :actor_role, :action, :resource_type, :resource_id, CAST(:details AS jsonb))
                """
            ),
            {
                "actor_email": str(actor_email or "system").strip().lower()[:255],
                "actor_role": str(actor_role or "user").strip().lower()[:32],
                "action": str(action).strip()[:80],
                "resource_type": str(resource_type)[:64] if resource_type else None,
                "resource_id": str(resource_id)[:64] if resource_id is not None else None,
                "details": json.dumps(safe_details, ensure_ascii=False),
            },
        )
        await db.commit()
    except Exception:
        logger.warning("Não foi possível persistir evento de auditoria action=%s", action)
        await db.rollback()


async def list_security_audit_logs(
    db: AsyncSession,
    limit: int = 150,
) -> list[dict[str, Any]]:
    safe_limit = max(1, min(500, int(limit)))
    res = await db.execute(
        text(
            """
            SELECT id, actor_email, actor_role, action, resource_type, resource_id, details, created_at
            FROM security_audit_logs
            ORDER BY created_at DESC
            LIMIT :limit
            """
        ),
        {"limit": safe_limit},
    )
    rows = res.mappings().all()
    return [
        {
            "id": r["id"],
            "actor_email": r["actor_email"],
            "actor_role": r["actor_role"],
            "action": r["action"],
            "resource_type": r["resource_type"],
            "resource_id": r["resource_id"],
            "details": r["details"] if isinstance(r["details"], dict) else {},
            "created_at": r["created_at"],
        }
        for r in rows
    ]


async def get_user_terms_status(db: AsyncSession, email: str) -> dict[str, Any]:
    res = await db.execute(
        text(
            """
            SELECT terms_accepted_at, terms_version
            FROM user_accounts
            WHERE email = :email
            LIMIT 1
            """
        ),
        {"email": email.strip().lower()},
    )
    row = res.mappings().first()
    accepted_at = row["terms_accepted_at"] if row else None
    accepted_version = row["terms_version"] if row else None
    is_current = bool(accepted_at and accepted_version == CURRENT_TERMS_VERSION)
    return {
        "terms_version": CURRENT_TERMS_VERSION,
        "accepted": is_current,
        "terms_accepted_at": accepted_at,
        "accepted_version": accepted_version,
    }


async def accept_user_terms(
    db: AsyncSession,
    *,
    email: str,
    role: str,
    terms_version: str,
) -> dict[str, Any]:
    if terms_version.strip() != CURRENT_TERMS_VERSION:
        raise ValueError(
            f"Versão dos termos desatualizada. Atualize a página para aceitar a versão {CURRENT_TERMS_VERSION}."
        )

    now = datetime.now(timezone.utc)
    normalized_email = email.strip().lower()
    await db.execute(
        text(
            """
            UPDATE user_accounts
            SET terms_accepted_at = :accepted_at,
                terms_version = :version
            WHERE email = :email
            """
        ),
        {
            "accepted_at": now,
            "version": CURRENT_TERMS_VERSION,
            "email": normalized_email,
        },
    )
    await db.commit()

    await record_security_audit(
        db,
        actor_email=normalized_email,
        actor_role=role,
        action="accept_internal_terms",
        resource_type="user_account",
        resource_id=normalized_email,
        details={"terms_version": CURRENT_TERMS_VERSION},
    )

    return {
        "terms_version": CURRENT_TERMS_VERSION,
        "accepted": True,
        "terms_accepted_at": now,
    }


async def export_holder_data_package(
    db: AsyncSession,
    *,
    account_id: int,
    actor_email: str,
    actor_role: str,
) -> dict[str, Any] | None:
    """Exporta dossiê completo dos dados pessoais vinculados a um titular (Art. 18, I e II LGPD)."""
    acc_res = await db.execute(select(ClientAccount).where(ClientAccount.id == account_id))
    account = acc_res.scalar_one_or_none()
    if not account:
        return None

    conditions = [ClientMapping.client_account_id == account.id]
    if account.glpi_entity_id is not None:
        conditions.append(ClientMapping.glpi_entity_id == account.glpi_entity_id)

    map_res = await db.execute(select(ClientMapping).where(or_(*conditions)))
    mappings = map_res.scalars().all()
    mapping_ids = [m.id for m in mappings]

    reports_summary: list[dict[str, Any]] = []
    whatsapp_logs_summary: list[dict[str, Any]] = []

    if mapping_ids:
        hist_res = await db.execute(
            select(AuditReportHistory)
            .where(AuditReportHistory.client_mapping_id.in_(mapping_ids))
            .order_by(AuditReportHistory.generated_at.desc())
            .limit(200)
        )
        for h in hist_res.scalars().all():
            reports_summary.append(
                {
                    "id": h.id,
                    "client_name": h.client_name,
                    "reference_month": h.reference_month,
                    "template_name": h.template_name,
                    "sha256_hash": h.sha256_hash,
                    "generated_at": h.generated_at.isoformat() if h.generated_at else None,
                }
            )

        wa_res = await db.execute(
            select(WhatsappDispatchLog)
            .where(WhatsappDispatchLog.client_mapping_id.in_(mapping_ids))
            .order_by(WhatsappDispatchLog.created_at.desc())
            .limit(200)
        )
        for w in wa_res.scalars().all():
            whatsapp_logs_summary.append(
                {
                    "id": w.id,
                    "reference_month": w.reference_month,
                    "recipient_phone": w.recipient_phone,
                    "status": w.status,
                    "created_at": w.created_at.isoformat() if w.created_at else None,
                }
            )

    await record_security_audit(
        db,
        actor_email=actor_email,
        actor_role=actor_role,
        action="export_holder_data",
        resource_type="client_account",
        resource_id=account.id,
        details={
            "linked_mappings": len(mappings),
            "history_reports": len(reports_summary),
            "whatsapp_dispatches": len(whatsapp_logs_summary),
        },
    )

    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "lgpd_basis": "Art. 18, incisos I e II da Lei nº 13.709/2018 (Confirmação e Acesso aos Dados)",
        "controller": "Softlan TI",
        "holder": {
            "id": account.id,
            "holder_name": account.holder_name,
            "legal_name": account.legal_name,
            "document_number": account.document_number,
            "cns_code": account.cns_code,
            "registry_class": account.registry_class,
            "registry_type": account.registry_type,
            "address": account.address,
            "emails": list(account.emails or []),
            "whatsapp_numbers": list(account.whatsapp_numbers or []),
            "glpi_entity_id": account.glpi_entity_id,
            "created_at": account.created_at.isoformat() if account.created_at else None,
        },
        "linked_ecosystems": [
            {
                "id": m.id,
                "display_name": m.display_name,
                "glpi_entity_id": m.glpi_entity_id,
            }
            for m in mappings
        ],
        "report_history_records": reports_summary,
        "whatsapp_dispatch_records": whatsapp_logs_summary,
    }


async def anonymize_holder_data(
    db: AsyncSession,
    *,
    account_id: int,
    actor_email: str,
    actor_role: str,
) -> dict[str, Any] | None:
    """Anonimiza de forma irreversível os dados pessoais de um titular (Art. 18, IV e VI LGPD)."""
    acc_res = await db.execute(select(ClientAccount).where(ClientAccount.id == account_id))
    account = acc_res.scalar_one_or_none()
    if not account:
        return None

    conditions = [ClientMapping.client_account_id == account.id]
    if account.glpi_entity_id is not None:
        conditions.append(ClientMapping.glpi_entity_id == account.glpi_entity_id)

    map_res = await db.execute(select(ClientMapping).where(or_(*conditions)))
    mappings = map_res.scalars().all()
    mapping_ids = [m.id for m in mappings]

    account.holder_name = f"Titular Anonimizado #{account.id}"
    account.legal_name = None
    account.document_number = None
    account.cns_code = None
    account.address = None
    account.emails = []
    account.whatsapp_numbers = []

    scrubbed_logs = 0
    if mapping_ids:
        upd_res = await db.execute(
            update(WhatsappDispatchLog)
            .where(WhatsappDispatchLog.client_mapping_id.in_(mapping_ids))
            .values(
                recipient_phone="ANONIMIZADO",
                recipient_label="Titular Anonimizado (LGPD)",
            )
        )
        scrubbed_logs = int(upd_res.rowcount or 0)

    await db.commit()

    await record_security_audit(
        db,
        actor_email=actor_email,
        actor_role=actor_role,
        action="anonymize_holder_data",
        resource_type="client_account",
        resource_id=account.id,
        details={"scrubbed_whatsapp_logs": scrubbed_logs},
    )

    return {
        "anonymized": True,
        "account_id": account.id,
        "scrubbed_whatsapp_logs": scrubbed_logs,
    }


async def purge_expired_retention_data(
    db: AsyncSession,
    *,
    retention_months: int,
    actor_email: str,
    actor_role: str,
) -> dict[str, Any]:
    """Expurga registros históricos e logs de disparo anteriores à janela de retenção (Art. 15 e 16 LGPD)."""
    safe_months = max(6, min(120, int(retention_months)))
    cutoff = datetime.now(timezone.utc) - timedelta(days=safe_months * 30)

    hist_del = await db.execute(
        delete(AuditReportHistory).where(AuditReportHistory.generated_at < cutoff)
    )
    wa_del = await db.execute(
        delete(WhatsappDispatchLog).where(WhatsappDispatchLog.created_at < cutoff)
    )
    audit_del = await db.execute(
        text("DELETE FROM security_audit_logs WHERE created_at < :cutoff"),
        {"cutoff": cutoff},
    )
    await db.commit()

    deleted_history = int(hist_del.rowcount or 0)
    deleted_whatsapp_logs = int(wa_del.rowcount or 0)
    deleted_audit_logs = int(audit_del.rowcount or 0)

    await record_security_audit(
        db,
        actor_email=actor_email,
        actor_role=actor_role,
        action="purge_expired_retention",
        resource_type="retention_policy",
        details={
            "retention_months": safe_months,
            "deleted_history": deleted_history,
            "deleted_whatsapp_logs": deleted_whatsapp_logs,
            "deleted_audit_logs": deleted_audit_logs,
        },
    )

    return {
        "purged": True,
        "retention_months": safe_months,
        "cutoff_iso": cutoff.isoformat(),
        "deleted_history": deleted_history,
        "deleted_whatsapp_logs": deleted_whatsapp_logs,
        "deleted_audit_logs": deleted_audit_logs,
    }