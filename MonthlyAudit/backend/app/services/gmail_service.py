import base64
import hashlib
import html
import logging
import re
from email.mime.application import MIMEApplication
from email.mime.image import MIMEImage
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from urllib.parse import urlencode

import httpx
from cryptography.fernet import Fernet, InvalidToken

from app.core.config import settings

logger = logging.getLogger(__name__)

GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send"
GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GMAIL_SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send"

ALLOWED_SIGNATURE_SUBTYPES = {"png", "jpeg", "jpg", "webp"}


def _sanitize_header_value(value: str) -> str:
    """Remove caracteres CR/LF para prevenir SMTP/MIME Header Injection."""
    return re.sub(r"[\r\n]+", " ", str(value or "")).strip()


def _sanitize_attachment_name(filename: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9._-]", "_", _sanitize_header_value(filename))
    return cleaned[:120] or "Auditoria_SoftlanTI.pdf"


def _get_fernet() -> Fernet:
    """Retorna instância Fernet usando TOKEN_ENCRYPTION_KEY ou derivação de SECRET_KEY."""
    raw_key = settings.TOKEN_ENCRYPTION_KEY.strip()
    if raw_key:
        return Fernet(raw_key.encode("utf-8"))
    if settings.APP_ENV == "production":
        logger.warning(
            "TOKEN_ENCRYPTION_KEY não definida em produção; configure uma chave Fernet dedicada."
        )
    digest = hashlib.sha256(settings.SECRET_KEY.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_token(plain_token: str) -> str:
    return _get_fernet().encrypt(plain_token.encode("utf-8")).decode("utf-8")


def decrypt_token(encrypted_token: str) -> str:
    return _get_fernet().decrypt(encrypted_token.encode("utf-8")).decode("utf-8")


class GmailService:
    def __init__(self) -> None:
        self.client_id = settings.GOOGLE_CLIENT_ID.strip()
        self.client_secret = settings.GOOGLE_CLIENT_SECRET.strip()
        self.redirect_uri = settings.GMAIL_REDIRECT_URI.strip()

    def ensure_configured(self) -> None:
        if not self.client_id or not self.client_secret:
            raise RuntimeError(
                "Credenciais OAuth do Gmail não configuradas (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET)."
            )

    def build_auth_url(self, state: str, login_hint: str | None = None) -> str:
        """Gera a URL de autorização OAuth 2.0 restrita ao escopo gmail.send."""
        self.ensure_configured()
        params = {
            "client_id": self.client_id,
            "redirect_uri": self.redirect_uri,
            "response_type": "code",
            "scope": GMAIL_SEND_SCOPE,
            "access_type": "offline",
            "prompt": "consent",
            "include_granted_scopes": "true",
            "state": state,
        }
        if login_hint:
            params["login_hint"] = login_hint
        return f"{GOOGLE_AUTH_URL}?{urlencode(params)}"

    async def exchange_code_for_refresh_token(self, code: str) -> str:
        """Troca o authorization code pelo refresh_token permanente do usuário."""
        self.ensure_configured()
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                GOOGLE_TOKEN_URL,
                data={
                    "code": code,
                    "client_id": self.client_id,
                    "client_secret": self.client_secret,
                    "redirect_uri": self.redirect_uri,
                    "grant_type": "authorization_code",
                },
            )
            resp.raise_for_status()
            data = resp.json()
            refresh_token = data.get("refresh_token")
            if not refresh_token:
                raise RuntimeError(
                    "O Google não retornou refresh_token. Revogue o acesso anterior e tente conectar novamente."
                )
            return str(refresh_token)

    async def _get_access_token(self, refresh_token: str, timeout: float = 20.0) -> str:
        self.ensure_configured()
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.post(
                GOOGLE_TOKEN_URL,
                data={
                    "client_id": self.client_id,
                    "client_secret": self.client_secret,
                    "refresh_token": refresh_token,
                    "grant_type": "refresh_token",
                },
            )
            resp.raise_for_status()
            token = resp.json().get("access_token")
            if not token:
                raise RuntimeError("Falha ao renovar access_token do Gmail.")
            return str(token)

    async def verify_refresh_token(self, encrypted_refresh_token: str) -> tuple[bool, str | None]:
        """Valida criptograficamente e junto ao Google OAuth2 se o refresh_token ainda está ativo."""
        try:
            plain_token = decrypt_token(encrypted_refresh_token)
        except (InvalidToken, Exception):
            return False, "Token Gmail corrompido ou chave alterada. Reconecte sua conta."

        try:
            await self._get_access_token(plain_token, timeout=8.0)
            return True, None
        except httpx.HTTPStatusError as exc:
            if exc.response.status_code in (400, 401):
                logger.warning(
                    "Token OAuth do Gmail rejeitado pelo Google (HTTP %s).",
                    exc.response.status_code,
                )
                return (
                    False,
                    "Autorização Gmail expirada ou revogada no Google. Clique em Conectar Conta Gmail.",
                )
            return True, None
        except Exception:
            # Em falha transitória de rede com o Google, evita desconectar visualmente o usuário
            return True, "Não foi possível confirmar o status com o Google agora."

    async def send_pdf_email(
        self,
        *,
        encrypted_refresh_token: str,
        sender_email: str,
        to_emails: list[str],
        cc_emails: list[str] | None,
        subject: str,
        body_text: str,
        pdf_bytes: bytes,
        pdf_filename: str,
        signature_card_data: str | None = None,
    ) -> dict:
        """Monta mensagem MIME com corpo HTML (e cartão de assinatura inline opcional) + anexo PDF."""
        refresh_token = decrypt_token(encrypted_refresh_token)
        access_token = await self._get_access_token(refresh_token)

        safe_sender = _sanitize_header_value(sender_email)
        safe_to = [_sanitize_header_value(e) for e in to_emails if _sanitize_header_value(e)]
        safe_cc = (
            [_sanitize_header_value(e) for e in cc_emails if _sanitize_header_value(e)]
            if cc_emails
            else []
        )
        safe_subject = _sanitize_header_value(subject)
        safe_filename = _sanitize_attachment_name(pdf_filename)

        msg = MIMEMultipart("mixed")
        msg["From"] = safe_sender
        msg["To"] = ", ".join(safe_to)
        if safe_cc:
            msg["Cc"] = ", ".join(safe_cc)
        msg["Subject"] = safe_subject

        related = MIMEMultipart("related")
        alternative = MIMEMultipart("alternative")
        alternative.attach(MIMEText(body_text, "plain", "utf-8"))

        escaped_html = html.escape(body_text).replace("\n", "<br>")
        sig_img_part = None

        if signature_card_data and signature_card_data.startswith("data:image/"):
            try:
                header_part, b64_part = signature_card_data.split(",", 1)
                subtype = header_part.split(";")[0].split("/")[-1].lower()
                if subtype in ALLOWED_SIGNATURE_SUBTYPES:
                    mime_subtype = "jpeg" if subtype == "jpg" else subtype
                    img_bytes = base64.b64decode(b64_part)
                    sig_img_part = MIMEImage(img_bytes, _subtype=mime_subtype)
                    sig_img_part.add_header("Content-ID", "<softlan_signature_card>")
                    sig_img_part.add_header(
                        "Content-Disposition", "inline", filename=f"assinatura.{mime_subtype}"
                    )
            except Exception:
                sig_img_part = None

        signature_html = (
            '<div style="margin-top:18px;">'
            '<img src="cid:softlan_signature_card" alt="Assinatura Softlan TI" '
            'style="max-width:520px; width:100%; height:auto; border-radius:12px; display:block;" />'
            "</div>"
            if sig_img_part
            else ""
        )

        html_body = (
            '<div style="font-family:Inter,Arial,sans-serif; font-size:14px; '
            'line-height:1.55; color:#1e293b;">'
            f"{escaped_html}{signature_html}</div>"
        )
        alternative.attach(MIMEText(html_body, "html", "utf-8"))
        related.attach(alternative)

        if sig_img_part:
            related.attach(sig_img_part)

        msg.attach(related)

        attachment = MIMEApplication(pdf_bytes, _subtype="pdf")
        attachment.add_header("Content-Disposition", "attachment", filename=safe_filename)
        msg.attach(attachment)

        raw_b64 = base64.urlsafe_b64encode(msg.as_bytes()).decode("ascii")

        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                GMAIL_SEND_URL,
                headers={
                    "Authorization": f"Bearer {access_token}",
                    "Content-Type": "application/json",
                },
                json={"raw": raw_b64},
            )
            resp.raise_for_status()
            return resp.json()