import base64
import hashlib
import logging
import os
import re
from typing import Any, Optional

import httpx
from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.domain import SystemIntegrationConfig

logger = logging.getLogger("softlan.digisac")

DEFAULT_WHATSAPP_TEMPLATE = (
    "Olá, *{titular}*! Segue em anexo o Relatório Executivo de Auditoria Técnica Mensal "
    "referente à competência *{competencia}* ({cliente}).\n\n"
    "Código de integridade SHA-256: `{hash}`\n"
    "Atenciosamente,\n"
    "*Equipe Softlan TI*"
)


def _env_or_setting(key: str, default: str = "") -> str:
    val = getattr(settings, key, None)
    if val:
        return str(val)
    return os.getenv(key, default)


def _get_legacy_fernet() -> Fernet:
    digest = hashlib.sha256(settings.SECRET_KEY.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def _get_primary_fernet() -> Fernet:
    """Usa TOKEN_ENCRYPTION_KEY dedicada quando configurada (separação de chaves Art. 46 LGPD)."""
    raw_key = getattr(settings, "TOKEN_ENCRYPTION_KEY", "").strip()
    if raw_key:
        return Fernet(raw_key.encode("utf-8"))
    return _get_legacy_fernet()


def encrypt_secret(plain_text: str) -> str:
    if not plain_text:
        return ""
    return _get_primary_fernet().encrypt(plain_text.encode("utf-8")).decode("ascii")


def decrypt_secret(cipher_text: str) -> str:
    if not cipher_text:
        return ""
    raw = cipher_text.encode("ascii")
    try:
        return _get_primary_fernet().decrypt(raw).decode("utf-8")
    except (InvalidToken, Exception):
        try:
            return _get_legacy_fernet().decrypt(raw).decode("utf-8")
        except (InvalidToken, Exception):
            return ""


def normalize_br_phone(raw_phone: str) -> str:
    digits = re.sub(r"\D", "", raw_phone or "")
    if not digits:
        return ""
    if digits.startswith("00"):
        digits = digits[2:]
    if len(digits) in (10, 11):
        digits = f"55{digits}"
    return digits


def is_valid_br_phone(raw_phone: str) -> bool:
    normalized = normalize_br_phone(raw_phone)
    return 12 <= len(normalized) <= 13 and normalized.startswith("55")


def format_phone_display(raw_phone: str) -> str:
    digits = normalize_br_phone(raw_phone)
    if len(digits) == 13 and digits.startswith("55"):
        return f"+55 ({digits[2:4]}) {digits[4:9]}-{digits[9:]}"
    if len(digits) == 12 and digits.startswith("55"):
        return f"+55 ({digits[2:4]}) {digits[4:8]}-{digits[8:]}"
    return raw_phone


def render_whatsapp_message(
    template_text: Optional[str],
    *,
    client_name: str,
    holder_name: Optional[str],
    reference_month: str,
    sha256_hash: str = "",
) -> str:
    body = (template_text or "").strip() or DEFAULT_WHATSAPP_TEMPLATE
    safe_holder = (holder_name or "").strip() or client_name
    replacements = {
        "{titular}": safe_holder,
        "{cliente}": client_name,
        "{competencia}": reference_month,
        "{hash}": sha256_hash[:16] if sha256_hash else "N/A",
    }
    for key, value in replacements.items():
        body = body.replace(key, value)
    return body


def _normalize_api_base(url: str) -> str:
    clean = (url or "").strip().rstrip("/")
    if not clean:
        clean = "https://softlanti.digisac.app"
    if not clean.endswith("/api/v1"):
        clean = f"{clean}/api/v1"
    return clean


async def get_effective_digisac_credentials(db: AsyncSession) -> dict[str, Any]:
    env_url = _env_or_setting("DIGISAC_API_URL", "https://softlanti.digisac.app")
    env_token = _env_or_setting("DIGISAC_API_TOKEN", "")
    env_service = _env_or_setting("DIGISAC_DEFAULT_SERVICE_ID", "")

    stmt = select(SystemIntegrationConfig).where(SystemIntegrationConfig.provider == "digisac")
    res = await db.execute(stmt)
    cfg = res.scalar_one_or_none()

    if cfg:
        token = decrypt_secret(cfg.api_token_enc) if cfg.api_token_enc else ""
        if not token and env_token:
            token = env_token
        return {
            "base_url": _normalize_api_base(cfg.base_url or env_url),
            "raw_url": (cfg.base_url or env_url).rstrip("/"),
            "api_token": token,
            "default_service_id": cfg.default_service_id or env_service or None,
            "default_service_name": cfg.default_service_name,
            "is_enabled": bool(cfg.is_enabled),
            "updated_by_email": cfg.updated_by_email,
            "updated_at": cfg.updated_at,
        }

    return {
        "base_url": _normalize_api_base(env_url),
        "raw_url": env_url.rstrip("/"),
        "api_token": env_token,
        "default_service_id": env_service or None,
        "default_service_name": None,
        "is_enabled": bool(env_token),
        "updated_by_email": None,
        "updated_at": None,
    }


async def save_digisac_credentials(
    db: AsyncSession,
    *,
    base_url: str,
    api_token: Optional[str],
    default_service_id: Optional[str],
    default_service_name: Optional[str],
    is_enabled: bool,
    updated_by_email: str,
) -> SystemIntegrationConfig:
    stmt = select(SystemIntegrationConfig).where(SystemIntegrationConfig.provider == "digisac")
    res = await db.execute(stmt)
    cfg = res.scalar_one_or_none()

    clean_url = (base_url or "https://softlanti.digisac.app").strip().rstrip("/")
    if clean_url.endswith("/api/v1"):
        clean_url = clean_url[: -len("/api/v1")]

    if not cfg:
        cfg = SystemIntegrationConfig(provider="digisac")
        db.add(cfg)

    cfg.base_url = clean_url
    if api_token is not None and api_token.strip():
        cfg.api_token_enc = encrypt_secret(api_token.strip())
    if default_service_id is not None:
        cfg.default_service_id = default_service_id.strip() or None
    if default_service_name is not None:
        cfg.default_service_name = default_service_name.strip() or None
    cfg.is_enabled = is_enabled
    cfg.updated_by_email = updated_by_email

    await db.commit()
    await db.refresh(cfg)
    return cfg


class DigisacClient:
    def __init__(self, base_url: str, api_token: str, default_service_id: Optional[str] = None):
        self.base_url = _normalize_api_base(base_url)
        self.api_token = api_token.strip()
        self.default_service_id = default_service_id

    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self.api_token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        }

    async def list_services(self) -> list[dict[str, Any]]:
        if not self.api_token:
            raise ValueError("Token da API Digisac não configurado.")

        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(f"{self.base_url}/services", headers=self._headers())
            if resp.status_code == 401:
                raise PermissionError("Token Digisac inválido ou sem permissão (401 Unauthorized).")
            resp.raise_for_status()
            payload = resp.json()

        raw_items = payload.get("data", payload) if isinstance(payload, dict) else payload
        if not isinstance(raw_items, list):
            return []

        services: list[dict[str, Any]] = []
        for item in raw_items:
            if not isinstance(item, dict):
                continue
            sid = str(item.get("id") or "")
            if not sid:
                continue
            services.append(
                {
                    "id": sid,
                    "name": item.get("name") or item.get("title") or f"Conexão {sid[:8]}",
                    "status": item.get("status") or ("active" if item.get("active", True) else "inactive"),
                }
            )
        return services

    async def find_or_create_contact(
        self,
        client: httpx.AsyncClient,
        *,
        phone_digits: str,
        contact_name: str,
        service_id: str,
    ) -> str:
        search_params = {"where[data.number]": phone_digits, "perPage": 5}
        resp = await client.get(f"{self.base_url}/contacts", headers=self._headers(), params=search_params)
        if resp.status_code == 200:
            body = resp.json()
            items = body.get("data", body) if isinstance(body, dict) else body
            if isinstance(items, list):
                for c in items:
                    if not isinstance(c, dict):
                        continue
                    c_service = str(c.get("serviceId") or "")
                    if c.get("id") and (not c_service or c_service == service_id):
                        return str(c["id"])

        create_payload = {
            "name": contact_name[:120],
            "serviceId": service_id,
            "data": {"number": phone_digits},
        }
        create_resp = await client.post(f"{self.base_url}/contacts", headers=self._headers(), json=create_payload)
        if create_resp.status_code in (200, 201):
            created = create_resp.json()
            if isinstance(created, dict) and created.get("id"):
                return str(created["id"])

        fallback_resp = await client.get(
            f"{self.base_url}/contacts",
            headers=self._headers(),
            params={"search": phone_digits, "perPage": 5},
        )
        if fallback_resp.status_code == 200:
            f_body = fallback_resp.json()
            f_items = f_body.get("data", f_body) if isinstance(f_body, dict) else f_body
            if isinstance(f_items, list) and f_items and isinstance(f_items[0], dict) and f_items[0].get("id"):
                return str(f_items[0]["id"])

        raise RuntimeError(
            f"Não foi possível localizar ou criar contato no Digisac (HTTP {create_resp.status_code})."
        )

    async def send_pdf_message(
        self,
        *,
        phone: str,
        contact_name: str,
        message_text: str,
        pdf_bytes: bytes,
        pdf_filename: str,
        service_id: Optional[str] = None,
    ) -> dict[str, Any]:
        if not self.api_token:
            raise ValueError("Integração Digisac não configurada. Informe o Token na aba Admin.")

        phone_digits = normalize_br_phone(phone)
        if not is_valid_br_phone(phone_digits):
            raise ValueError(f"Número de WhatsApp inválido: '{phone}'. Informe DDD + número.")

        resolved_service_id = (service_id or self.default_service_id or "").strip()
        if not resolved_service_id:
            services = await self.list_services()
            if not services:
                raise RuntimeError("Nenhuma conexão WhatsApp encontrada na instância Digisac.")
            resolved_service_id = services[0]["id"]

        safe_filename = re.sub(r"[^a-zA-Z0-9._-]", "_", str(pdf_filename or "relatorio.pdf"))[:120]
        b64_pdf = base64.b64encode(pdf_bytes).decode("ascii")

        async with httpx.AsyncClient(timeout=45.0) as client:
            contact_id = await self.find_or_create_contact(
                client,
                phone_digits=phone_digits,
                contact_name=contact_name,
                service_id=resolved_service_id,
            )

            msg_payload: dict[str, Any] = {
                "contactId": contact_id,
                "serviceId": resolved_service_id,
                "text": message_text,
                "dontOpenTicket": True,
                "origin": "bot",
                "file": {
                    "base64": b64_pdf,
                    "mimetype": "application/pdf",
                    "name": safe_filename,
                },
            }

            resp = await client.post(f"{self.base_url}/messages", headers=self._headers(), json=msg_payload)
            if resp.status_code not in (200, 201):
                raise RuntimeError(
                    f"Digisac recusou o envio (HTTP {resp.status_code})."
                )

            data = resp.json() if resp.content else {}
            msg_id = str(data.get("id") or "") if isinstance(data, dict) else ""
            return {
                "message_id": msg_id,
                "contact_id": contact_id,
                "service_id": resolved_service_id,
                "phone": phone_digits,
            }