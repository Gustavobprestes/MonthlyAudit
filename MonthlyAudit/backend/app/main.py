from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, text

from app.api.digisac_routes import digisac_router
from app.api.justica_aberta_routes import justica_aberta_router
from app.api.routes import router
from app.core.config import settings
from app.core.database import AsyncSessionLocal, init_db
from app.models.domain import ReportTemplate
from app.services.scheduler_service import start_scheduler, stop_scheduler


async def _ensure_gmail_columns() -> None:
    """Garante que as colunas incrementais existam em bancos PostgreSQL já criados."""
    async with AsyncSessionLocal() as db:
        await db.execute(
            text("ALTER TABLE user_accounts ADD COLUMN IF NOT EXISTS gmail_refresh_token_enc TEXT;")
        )
        await db.execute(
            text("ALTER TABLE user_accounts ADD COLUMN IF NOT EXISTS gmail_connected_at TIMESTAMPTZ;")
        )
        await db.execute(
            text("ALTER TABLE user_accounts ADD COLUMN IF NOT EXISTS email_signature_data TEXT;")
        )
        await db.execute(
            text(
                "ALTER TABLE client_accounts ADD COLUMN IF NOT EXISTS whatsapp_numbers JSONB NOT NULL DEFAULT '[]'::jsonb;"
            )
        )
        await db.execute(
            text(
                "ALTER TABLE client_accounts ADD COLUMN IF NOT EXISTS registry_type VARCHAR(180);"
            )
        )
        await db.execute(
            text(
                "ALTER TABLE scheduled_email_jobs ADD COLUMN IF NOT EXISTS include_signature_card BOOLEAN NOT NULL DEFAULT TRUE;"
            )
        )
        await db.execute(
            text(
                "ALTER TABLE scheduled_email_jobs ADD COLUMN IF NOT EXISTS history_report_id INTEGER REFERENCES audit_report_history(id) ON DELETE SET NULL;"
            )
        )
        await db.execute(
            text(
                "ALTER TABLE scheduled_email_jobs ADD COLUMN IF NOT EXISTS letterhead_id INTEGER REFERENCES pdf_letterheads(id) ON DELETE SET NULL;"
            )
        )
        await db.execute(
            text(
                "ALTER TABLE scheduled_email_jobs ADD COLUMN IF NOT EXISTS dispatch_channel VARCHAR(32) NOT NULL DEFAULT 'email';"
            )
        )
        await db.execute(
            text(
                "ALTER TABLE scheduled_email_jobs ADD COLUMN IF NOT EXISTS whatsapp_recipients JSONB NOT NULL DEFAULT '[]'::jsonb;"
            )
        )
        await db.execute(
            text(
                "ALTER TABLE scheduled_email_jobs ADD COLUMN IF NOT EXISTS whatsapp_template_id INTEGER REFERENCES whatsapp_message_templates(id) ON DELETE SET NULL;"
            )
        )
        await db.execute(
            text(
                "ALTER TABLE report_templates ADD COLUMN IF NOT EXISTS show_plantao_obito BOOLEAN NOT NULL DEFAULT TRUE;"
            )
        )
        await db.execute(
            text(
                "ALTER TABLE report_templates ADD COLUMN IF NOT EXISTS letterhead_id INTEGER REFERENCES pdf_letterheads(id) ON DELETE SET NULL;"
            )
        )
        await db.execute(
            text(
                "ALTER TABLE client_mappings ADD COLUMN IF NOT EXISTS client_account_id INTEGER REFERENCES client_accounts(id) ON DELETE SET NULL;"
            )
        )
        await db.commit()


async def _seed_default_templates() -> None:
    """Garante que os modelos padrão de relatório da Softlan TI existam no PostgreSQL."""
    async with AsyncSessionLocal() as db:
        res = await db.execute(select(ReportTemplate).limit(1))
        if res.scalar_one_or_none() is None:
            defaults = [
                ReportTemplate(
                    name="Padrão Completo Softlan TI (CNJ + Segurança + Backups)",
                    description="Relatório executivo completo para serventias extrajudiciais e empresas.",
                    show_glpi_tickets=True,
                    show_glpi_inventory=True,
                    show_provimento_cnj=True,
                    show_plantao_obito=True,
                    show_bitdefender=True,
                    show_backups=True,
                    created_by="system@softlanti.com.br",
                ),
                ReportTemplate(
                    name="Executivo Corporativo (Sem Provimento CNJ)",
                    description="Focado em empresas privadas: chamados, inventário, Bitdefender e backups.",
                    show_glpi_tickets=True,
                    show_glpi_inventory=True,
                    show_provimento_cnj=False,
                    show_plantao_obito=False,
                    show_bitdefender=True,
                    show_backups=True,
                    created_by="system@softlanti.com.br",
                ),
            ]
            db.add_all(defaults)
            await db.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    await _ensure_gmail_columns()
    await _seed_default_templates()
    start_scheduler()
    try:
        yield
    finally:
        stop_scheduler()


app = FastAPI(
    title="Softlan TI - Monthly Audit API",
    version="2.8.0",
    lifespan=lifespan,
    docs_url="/api/docs" if settings.APP_ENV != "production" else None,
    redoc_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[f"https://{settings.DOMAIN}", "http://localhost:8080", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["*"],
)

app.include_router(router)
app.include_router(digisac_router, prefix="/api/v1")
app.include_router(justica_aberta_router, prefix="/api/v1")


@app.get("/api/health")
async def health_check():
    return {"status": "ok", "service": "softlan-monthly-audit", "version": "2.8.0"}