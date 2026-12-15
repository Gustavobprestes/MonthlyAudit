import hashlib
import logging
import re
from datetime import datetime
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlparse

from jinja2 import Environment, FileSystemLoader
from weasyprint import HTML, default_url_fetcher

logger = logging.getLogger(__name__)

TEMPLATES_DIR = Path(__file__).resolve().parent.parent / "templates"
TEMPLATES_DIR_RESOLVED = TEMPLATES_DIR.resolve()

ALLOWED_DATA_IMAGE_PREFIXES = (
    "data:image/png;base64,",
    "data:image/jpeg;base64,",
    "data:image/jpg;base64,",
    "data:image/webp;base64,",
)


def _safe_url_fetcher(url: str, *args: Any, **kwargs: Any) -> dict[str, Any]:
    """Bloqueia SSRF e leitura de arquivos fora de TEMPLATES_DIR no WeasyPrint (fail-closed)."""
    if url.startswith(ALLOWED_DATA_IMAGE_PREFIXES):
        return default_url_fetcher(url, *args, **kwargs)

    parsed = urlparse(url)
    if parsed.scheme == "file":
        target_path = Path(unquote(parsed.path)).resolve()
        try:
            if target_path.is_relative_to(TEMPLATES_DIR_RESOLVED):
                return default_url_fetcher(url, *args, **kwargs)
        except ValueError:
            pass

    logger.warning("WeasyPrint bloqueou acesso a recurso não permitido: scheme=%s", parsed.scheme)
    raise ValueError("Recurso externo ou caminho não autorizado bloqueado na geração do PDF.")


def _sanitize_cnj_title(raw_title: str, client_name: str = "") -> str:
    """Remove prefixos de equipes internas (Comercial, SoftlanTI, EBGNET, Cliente) apenas para o PDF."""
    text = str(raw_title or "").strip()
    if not text:
        return ""

    if " - " in text:
        prefix, rest = text.split(" - ", 1)
        prefix_lower = prefix.lower()
        if any(
            team in prefix_lower
            for team in (
                "comercial",
                "softlan",
                "ebgnet",
                client_name.lower()[:12] if client_name else "___",
            )
        ):
            text = rest.strip()

    patterns = [
        r"(?i)\bcomercial\b\s*[,/\-|]*\s*",
        r"(?i)\bsoftlan\s*ti\b\s*[,/\-|]*\s*",
        r"(?i)\bebgnet\b\s*[,/\-|]*\s*",
    ]
    if client_name and len(client_name.strip()) > 3:
        escaped_client = re.escape(client_name.strip())
        patterns.append(rf"(?i){escaped_client}\s*[,/\-|]*\s*")

    for pat in patterns:
        text = re.sub(pat, "", text).strip(" ,-|/")

    return text or raw_title


def generate_softlan_audit_pdf(
    audit_data: dict[str, Any],
    generated_by: str,
    letterhead: dict[str, Any] | None = None,
) -> tuple[bytes, str]:
    """Renderiza o relatório de auditoria técnica em PDF de alta fidelidade usando report_softlan.html."""
    sanitized = dict(audit_data)
    client_name = str(sanitized.get("client_name", ""))

    provimento = sanitized.get("provimento_cnj")
    if isinstance(provimento, dict) and provimento.get("has_project"):
        prov_copy = dict(provimento)
        prov_copy["project_title"] = _sanitize_cnj_title(
            str(prov_copy.get("project_title", "")), client_name
        )
        cleaned_tasks = []
        for tk in prov_copy.get("tasks") or []:
            if isinstance(tk, dict):
                tk_copy = dict(tk)
                tk_copy["title"] = _sanitize_cnj_title(str(tk_copy.get("title", "")), client_name)
                cleaned_tasks.append(tk_copy)
        prov_copy["tasks"] = cleaned_tasks
        sanitized["provimento_cnj"] = prov_copy

    env = Environment(loader=FileSystemLoader(str(TEMPLATES_DIR)), autoescape=True)
    template = env.get_template("report_softlan.html")

    generated_at = datetime.now().strftime("%d/%m/%Y às %H:%M")
    html_str = template.render(
        data=sanitized,
        generated_by=generated_by,
        generated_at=generated_at,
        letterhead=letterhead,
    )

    pdf_bytes = HTML(
        string=html_str,
        base_url=str(TEMPLATES_DIR),
        url_fetcher=_safe_url_fetcher,
    ).write_pdf()
    sha256_hash = hashlib.sha256(pdf_bytes).hexdigest()
    return pdf_bytes, sha256_hash