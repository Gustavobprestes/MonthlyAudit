from contextlib import asynccontextmanager
from urllib.parse import urlparse

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import select, text

from app.api.digisac_routes import digisac_router
from app.api.justica_aberta_routes import justica_aberta_router
from app.api.routes import router
from app.core.config import settings
from app.core.database import AsyncSessionLocal, init_db
from app.models.domain import ReportTemplate
from app.services.scheduler_service import start_scheduler, stop_scheduler

MUTATING_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


def _build_allowed_origins() -> list[str]:
    """Monta a allowlist exata de origens CORS conforme o ambiente."""
    origins: list[str] = []
    if getattr(settings, "DOMAIN", None):
        origins.append(f"https://{settings.DOMAIN.strip()}")
    if getattr(settings, "FRONTEND_URL", None):
        parsed = urlparse(settings.FRONTEND_URL.strip())
        if parsed.scheme and parsed.netloc:
            origin = f"{parsed.scheme}://{parsed.netloc}"
            if origin not in origins:
                origins.append(origin)
    if settings.APP_ENV != "production":
        for local_origin in ("http://localhost:8080", "http://localhost:5173"):
            if local_origin not in origins:
                origins.append(local_origin)
    return origins


ALLOWED_ORIGINS = _build_allowed_origins()


async def _ensure_gmail_columns() -> None:
    """Garante que as colunas incrementais e tabelas LGPD existam em bancos PostgreSQL já criados."""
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
            text("ALTER TABLE user_accounts ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;")
        )
        await db.execute(
            text("ALTER TABLE user_accounts ADD COLUMN IF NOT EXISTS terms_version VARCHAR(32);")
        )
        await db.execute(
            text(
                """
                CREATE TABLE IF NOT EXISTS security_audit_logs (
                    id SERIAL PRIMARY KEY,
                    actor_email VARCHAR(255) NOT NULL,
                    actor_role VARCHAR(32) NOT NULL DEFAULT 'user',
                    action VARCHAR(80) NOT NULL,
                    resource_type VARCHAR(64),
                    resource_id VARCHAR(64),
                    details JSONB NOT NULL DEFAULT '{}'::jsonb,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                );
                """
            )
        )
        await db.execute(
            text(
                "CREATE INDEX IF NOT EXISTS idx_security_audit_logs_created_at ON security_audit_logs (created_at DESC);"
            )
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
                "ALTER TABLE report_templates ADD COLUMN IF NOT EXISTS section_texts JSONB NOT NULL DEFAULT '{}'::jsonb;"
            )
        )
        await db.execute(
            text(
                "ALTER TABLE client_mappings ADD COLUMN IF NOT EXISTS client_account_id INTEGER REFERENCES client_accounts(id) ON DELETE SET NULL;"
            )
        )
        await db.execute(
            text(
                "ALTER TABLE client_mappings ADD COLUMN IF NOT EXISTS bitdefender_company_ids JSONB NOT NULL DEFAULT '[]'::jsonb;"
            )
        )
        await db.execute(
            text(
                """
                UPDATE client_mappings
                SET bitdefender_company_ids = jsonb_build_array(BTRIM(bitdefender_company_id))
                WHERE bitdefender_company_id IS NOT NULL
                  AND BTRIM(bitdefender_company_id) <> ''
                  AND jsonb_typeof(bitdefender_company_ids) = 'array'
                  AND jsonb_array_length(bitdefender_company_ids) = 0;
                """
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
                    section_texts={},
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
                    section_texts={},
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
    version="2.10.0",
    lifespan=lifespan,
    docs_url="/api/docs" if settings.APP_ENV != "production" else None,
    redoc_url=None,
    openapi_url="/api/openapi.json" if settings.APP_ENV != "production" else None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "X-Requested-With", "X-CSRF-Token"],
)


@app.middleware("http")
async def security_headers_and_origin_guard(request: Request, call_next):
    # Proteção anti-CSRF: valida Origin em mutações autenticadas por cookie
    if request.method in MUTATING_METHODS and request.cookies.get("softlan_session"):
        origin = request.headers.get("origin")
        if origin and origin not in ALLOWED_ORIGINS:
            return JSONResponse(
                status_code=403,
                content={"detail": "Origem não autorizada para esta operação."},
            )

    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["X-XSS-Protection"] = "0"
    if settings.APP_ENV == "production":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


app.include_router(router)
app.include_router(digisac_router, prefix="/api/v1")
app.include_router(justica_aberta_router, prefix="/api/v1")


@app.get("/api/health")
async def health_check():
    return {"status": "ok", "service": "softlan-monthly-audit", "version": "2.10.0"}