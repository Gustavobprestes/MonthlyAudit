import asyncio
import logging
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.models.domain import (
    AuditReportHistory,
    ClientMapping,
    ReportTemplate,
    ScheduledEmailJob,
    UserAccount,
)
from app.services.bitdefender_service import BitdefenderService
from app.services.glpi_service import GLPIService
from app.services.gmail_service import GmailService
from app.services.pdf_service import generate_softlan_audit_pdf
from app.services.zabbix_service import ZabbixService

logger = logging.getLogger("softlan.scheduler")
TZ_BR = ZoneInfo("America/Sao_Paulo")

scheduler = AsyncIOScheduler(timezone=TZ_BR)


def _compute_reference_month(now: datetime, month_offset: int) -> str:
    year, month = now.year, now.month
    if month_offset == -1:
        month -= 1
        if month == 0:
            month = 12
            year -= 1
    return f"{year:04d}-{month:02d}"


def _parse_email_list(raw: str | None) -> list[str]:
    if not raw:
        return []
    return [e.strip() for e in raw.replace(";", ",").split(",") if e.strip()]


async def execute_scheduled_job(job_id: int) -> dict:
    """Coleta dados, gera o PDF aplicando o modelo/timbrado e envia via Gmail do perfil dono do job."""
    from app.api.routes import _merge_inventory_and_bitdefender, _resolve_letterhead

    async with AsyncSessionLocal() as db:
        job_res = await db.execute(select(ScheduledEmailJob).where(ScheduledEmailJob.id == job_id))
        job = job_res.scalar_one_or_none()
        if not job:
            return {"ok": False, "error": "Agendamento não encontrado."}

        now_br = datetime.now(TZ_BR)
        ref_month = _compute_reference_month(now_br, job.month_offset)

        try:
            owner_res = await db.execute(
                select(UserAccount).where(UserAccount.email == job.owner_email.lower())
            )
            owner = owner_res.scalar_one_or_none()
            if not owner or not owner.gmail_refresh_token_enc:
                raise RuntimeError(
                    f"Conta Gmail ({job.owner_email}) não está conectada para envios."
                )

            if job.history_report_id:
                rec_res = await db.execute(
                    select(AuditReportHistory).where(
                        AuditReportHistory.id == job.history_report_id
                    )
                )
                record = rec_res.scalar_one_or_none()
                if not record:
                    raise RuntimeError("Relatório histórico vinculado não encontrado.")

                to_list = _parse_email_list(job.recipients)
                cc_list = _parse_email_list(job.cc_recipients)
                if not to_list:
                    raise RuntimeError("Nenhum destinatário válido informado.")

                lh_id = job.letterhead_id or record.snapshot_payload.get("letterhead_id")
                letterhead = await _resolve_letterhead(db, lh_id)
                pdf_bytes, _ = generate_softlan_audit_pdf(
                    record.snapshot_payload, generated_by=record.generated_by, letterhead=letterhead
                )
                safe_client = record.client_name.replace(" ", "_")
                filename = f"Auditoria_SoftlanTI_{record.reference_month}_{safe_client}.pdf"

                subject = job.subject.replace("{cliente}", record.client_name).replace(
                    "{mes}", record.reference_month
                )
                body = job.body.replace("{cliente}", record.client_name).replace(
                    "{mes}", record.reference_month
                )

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
                        owner.email_signature_data if job.include_signature_card else None
                    ),
                )

                job.last_run_at = datetime.now(timezone.utc)
                job.last_status = "sent"
                job.last_error = None
                job.is_active = False
                await db.commit()
                logger.info(
                    "Agendamento de histórico #%s enviado com sucesso para %s", job.id, to_list
                )
                return {
                    "ok": True,
                    "reference_month": record.reference_month,
                    "recipients": to_list,
                }

            client_res = await db.execute(
                select(ClientMapping).where(ClientMapping.id == job.client_mapping_id)
            )
            client_map = client_res.scalar_one_or_none()
            if not client_map:
                raise RuntimeError("Cliente mapeado não encontrado.")

            tpl = None
            if job.template_id:
                tpl_res = await db.execute(
                    select(ReportTemplate).where(ReportTemplate.id == job.template_id)
                )
                tpl = tpl_res.scalar_one_or_none()

            glpi = GLPIService()
            bd = BitdefenderService()
            zbx = ZabbixService()

            glpi_data, bd_data, zbx_data = await asyncio.gather(
                glpi.collect_client_audit(client_map.glpi_entity_id, ref_month),
                bd.collect_security_audit(client_map.bitdefender_company_id, ref_month),
                zbx.collect_backup_audit(client_map.zabbix_host_slug, ref_month),
            )

            provimento = glpi_data.pop("provimento_cnj", None)
            plantao_obito = glpi_data.pop("plantao_obito", [])

            normalized_backup = None
            if zbx_data and isinstance(zbx_data, dict):
                normalized_backup = {
                    "host_slug": zbx_data.get("host_slug", client_map.zabbix_host_slug or ""),
                    "overall_sla_percent": zbx_data.get("overall_sla_percent", 100.0),
                    "active_channels": zbx_data.get("active_channels") or [],
                    "disk_usage": zbx_data.get("disk_usage") or [],
                    "analyst_note": zbx_data.get(
                        "analyst_note",
                        "Rotinas de cópia de segurança auditadas continuamente.",
                    ),
                    "error": zbx_data.get("error"),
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
                    "error": bd_data.get("error"),
                }

            glpi_machines = (glpi_data.get("inventory") or {}).get("machines") or []
            bd_endpoints = (normalized_bd or {}).get("endpoints") or []
            unified_assets = _merge_inventory_and_bitdefender(glpi_machines, bd_endpoints)

            default_summary = (
                f"Durante a competência {ref_month}, a equipe de engenharia executou o acompanhamento "
                f"proativo da infraestrutura, rotinas de continuidade e controles de segurança de {client_map.display_name}."
            )

            effective_lh_id = job.letterhead_id or (tpl.letterhead_id if tpl else None)

            data_dict = {
                "client_mapping_id": client_map.id,
                "client_name": client_map.display_name,
                "reference_month": ref_month,
                "template_name": tpl.name if tpl else "Padrão Completo Softlan TI",
                "letterhead_id": effective_lh_id,
                "show_glpi_tickets": tpl.show_glpi_tickets if tpl else True,
                "show_glpi_inventory": tpl.show_glpi_inventory if tpl else True,
                "show_provimento_cnj": (
                    tpl.show_provimento_cnj if tpl else bool(provimento and provimento.get("has_project"))
                ),
                "show_plantao_obito": (
                    bool(plantao_obito) and (tpl.show_plantao_obito if tpl else True)
                ),
                "show_bitdefender": tpl.show_bitdefender if tpl else bool(normalized_bd),
                "show_backups": tpl.show_backups if tpl else bool(normalized_backup),
                "executive_summary": (
                    tpl.default_executive_summary
                    if (tpl and tpl.default_executive_summary)
                    else default_summary
                ),
                "glpi_summary": glpi_data,
                "provimento_cnj": provimento,
                "plantao_obito": plantao_obito,
                "bitdefender_summary": normalized_bd,
                "backup_summary": normalized_backup,
                "unified_assets": unified_assets,
            }

            letterhead = await _resolve_letterhead(db, effective_lh_id)
            pdf_bytes, sha256_hash = generate_softlan_audit_pdf(
                data_dict, generated_by=owner.name, letterhead=letterhead
            )

            history_entry = AuditReportHistory(
                client_mapping_id=client_map.id,
                client_name=client_map.display_name,
                reference_month=ref_month,
                template_name=data_dict["template_name"],
                snapshot_payload=data_dict,
                sha256_hash=sha256_hash,
                generated_by=owner.email,
            )
            db.add(history_entry)

            to_list = _parse_email_list(job.recipients)
            cc_list = _parse_email_list(job.cc_recipients)
            if not to_list:
                raise RuntimeError("Nenhum destinatário válido informado.")

            safe_client = client_map.display_name.replace(" ", "_")
            filename = f"Auditoria_SoftlanTI_{ref_month}_{safe_client}.pdf"

            subject = job.subject.replace("{cliente}", client_map.display_name).replace(
                "{mes}", ref_month
            )
            body = job.body.replace("{cliente}", client_map.display_name).replace(
                "{mes}", ref_month
            )

            gmail = GmailService()
            await gmail.send_pdf_email(
                encrypted_refresh_token=owner.gmail_refresh_token_enc,
                sender_email=owner.email,
                to_emails=to_list,
                cc_emails=cc_list,
                subject=subject,
                body_text=body,
                pdf_bytes=pdf_bytes,
                pdf_filename=filename,
                signature_card_data=(
                    owner.email_signature_data if job.include_signature_card else None
                ),
            )

            job.last_run_at = datetime.now(timezone.utc)
            job.last_status = "sent"
            job.last_error = None
            await db.commit()
            logger.info("Agendamento #%s enviado com sucesso para %s", job.id, to_list)
            return {"ok": True, "reference_month": ref_month, "recipients": to_list}

        except Exception as exc:
            logger.exception("Falha ao executar agendamento #%s: %s", job_id, exc)
            job.last_run_at = datetime.now(timezone.utc)
            job.last_status = "error"
            job.last_error = str(exc)[:500]
            await db.commit()
            return {"ok": False, "error": str(exc)}


async def _poll_due_jobs() -> None:
    """Verifica a cada minuto os agendamentos ativos programados para o dia/hora/minuto atual."""
    now_br = datetime.now(TZ_BR)
    async with AsyncSessionLocal() as db:
        res = await db.execute(
            select(ScheduledEmailJob).where(
                ScheduledEmailJob.is_active.is_(True),
                ScheduledEmailJob.day_of_month == now_br.day,
                ScheduledEmailJob.send_hour == now_br.hour,
                ScheduledEmailJob.send_minute == now_br.minute,
            )
        )
        jobs = res.scalars().all()

    for job in jobs:
        if job.last_run_at and job.last_run_at.astimezone(TZ_BR).date() == now_br.date():
            continue
        asyncio.create_task(execute_scheduled_job(job.id))


def start_scheduler() -> None:
    if not scheduler.running:
        scheduler.add_job(
            _poll_due_jobs,
            trigger="interval",
            minutes=1,
            id="softlan_email_poller",
            replace_existing=True,
        )
        scheduler.start()
        logger.info("APScheduler iniciado (timezone America/Sao_Paulo).")


def stop_scheduler() -> None:
    if scheduler.running:
        scheduler.shutdown(wait=False)