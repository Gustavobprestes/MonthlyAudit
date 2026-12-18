import hashlib
import logging
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlparse

from jinja2 import Environment, FileSystemLoader
from weasyprint import HTML, default_url_fetcher

try:
    from zoneinfo import ZoneInfo

    BRT_TZ = ZoneInfo("America/Sao_Paulo")
except Exception:
    BRT_TZ = timezone(timedelta(hours=-3))

logger = logging.getLogger(__name__)

TEMPLATES_DIR = Path(__file__).resolve().parent.parent / "templates"
TEMPLATES_DIR_RESOLVED = TEMPLATES_DIR.resolve()

ALLOWED_DATA_IMAGE_PREFIXES = (
    "data:image/png;base64,",
    "data:image/jpeg;base64,",
    "data:image/jpg;base64,",
    "data:image/webp;base64,",
)


def now_brt() -> datetime:
    """Retorna a data e hora oficiais de Brasília (America/Sao_Paulo, UTC-3)."""
    return datetime.now(BRT_TZ)


def format_brt_timestamp(dt: datetime | None = None) -> str:
    target = dt.astimezone(BRT_TZ) if dt else now_brt()
    return target.strftime("%d/%m/%Y às %H:%M")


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


def build_audit_placeholders(
    audit_data: dict[str, Any],
    *,
    generated_by: str = "Equipe SoftlanTI",
    generated_at: str | None = None,
    sha256_hash: str = "",
) -> dict[str, str]:
    """Constrói o dicionário completo de placeholders a partir dos dados coletados e do titular."""
    client_name = str(audit_data.get("client_name") or "").strip()
    ref_month = str(audit_data.get("reference_month") or "").strip()
    mapping_id = int(audit_data.get("client_mapping_id") or 1)
    report_code = f"AUD-{ref_month.replace('-', '')}-{mapping_id:02d}"
    emission_str = generated_at or format_brt_timestamp()

    holder = audit_data.get("holder_info") or audit_data.get("client_account") or {}
    if not isinstance(holder, dict):
        holder = {}

    holder_name = str(holder.get("holder_name") or "").strip() or client_name
    legal_name = str(holder.get("legal_name") or "").strip() or client_name
    cns_code = str(holder.get("cns_code") or "").strip() or "Não informado"
    document_number = str(holder.get("document_number") or "").strip() or "Não informado"
    registry_class = str(holder.get("registry_class") or "").strip() or "Não informada"
    registry_type = str(holder.get("registry_type") or "").strip() or "Não informada"
    address = str(holder.get("address") or "").strip() or "Não informado"

    emails_list = holder.get("emails") if isinstance(holder.get("emails"), list) else []
    wa_list = holder.get("whatsapp_numbers") if isinstance(holder.get("whatsapp_numbers"), list) else []

    glpi = audit_data.get("glpi_summary") or {}
    bd = audit_data.get("bitdefender_summary") or {}
    bkp = audit_data.get("backup_summary") or {}
    cnj = audit_data.get("provimento_cnj") or {}
    assets = audit_data.get("unified_assets") or []

    total_machines = len(assets) or int((glpi.get("inventory") or {}).get("total_machines") or 0)
    protected_seats = int(bd.get("used_seats") or bd.get("managed_endpoints") or 0)
    total_seats = int(bd.get("total_seats") or bd.get("total_endpoints") or 0)
    health_pct = bd.get("security_health_percent", 100)
    blocked_events = int(bd.get("total_blocked_events") or bd.get("quarantine_items") or 0)
    expiration_date = str(bd.get("expiration_date") or "Não informada")

    opened_tickets = int(glpi.get("total_opened") or 0)
    resolved_tickets = int(glpi.get("total_resolved") or 0)
    sla_suporte = glpi.get("sla_percent", 100)

    cnj_pct = cnj.get("progress_percent", 0)
    cnj_title = str(cnj.get("project_title") or "Adequação ao Provimento 243/2026 CNJ")

    has_bkp = isinstance(bkp, dict) and bool(
        bkp.get("active_channels") or bkp.get("audit_summary") or bkp.get("host_slug")
    )
    sla_backups_str = (
        f"{bkp.get('overall_sla_percent', 100.0)}%" if has_bkp else "Não vinculado"
    )
    rot_info = bkp.get("rotation") if isinstance(bkp, dict) else {}
    if not isinstance(rot_info, dict):
        rot_info = {}
    has_rot = bool(rot_info.get("has_rotation"))
    rodizio_status_str = (
        str(rot_info.get("status_label") or "Funcional") if has_rot else "Não aplicável"
    )
    rodizio_dias_str = (
        f"{int(rot_info.get('days_without_swap') or 0)} dia(s)" if has_rot else "N/A"
    )
    resumo_b2_str = (
        str(bkp.get("audit_summary") or bkp.get("analyst_note") or "").strip()
        if isinstance(bkp, dict)
        else ""
    ) or "Sem observações adicionais de backup."

    return {
        "{cliente}": client_name,
        "{competencia}": ref_month,
        "{mes}": ref_month,
        "{codigo_relatorio}": report_code,
        "{data_emissao}": emission_str,
        "{responsavel_tecnico}": str(generated_by or "Equipe SoftlanTI"),
        "{hash}": sha256_hash[:16] if sha256_hash else "Pendente",
        "{titular}": holder_name,
        "{razao_social}": legal_name,
        "{cns}": cns_code,
        "{documento}": document_number,
        "{classe}": registry_class,
        "{atribuicao}": registry_type,
        "{endereco}": address,
        "{emails}": ", ".join(str(e) for e in emails_list) if emails_list else "Não informado",
        "{whatsapps}": ", ".join(str(w) for w in wa_list) if wa_list else "Não informado",
        "{total_estacoes}": str(total_machines),
        "{estacoes_protegidas}": f"{protected_seats}/{total_seats}" if total_seats else str(protected_seats),
        "{indice_seguranca}": f"{health_pct}%",
        "{ameacas_bloqueadas}": str(blocked_events),
        "{vigencia_antivirus}": expiration_date,
        "{chamados_abertos}": str(opened_tickets),
        "{chamados_concluidos}": str(resolved_tickets),
        "{sla_suporte}": f"{sla_suporte}%",
        "{progresso_cnj}": f"{cnj_pct}%",
        "{titulo_cnj}": cnj_title,
        "{sla_backups}": sla_backups_str,
        "{rodizio_hd_status}": rodizio_status_str,
        "{rodizio_hd_dias}": rodizio_dias_str,
        "{resumo_b2}": resumo_b2_str,
    }


def resolve_placeholders(text: str | None, placeholders: dict[str, str]) -> str:
    """Substitui todas as variáveis dinâmicas ({cliente}, {cns}, {endereco}, etc.) em um texto."""
    if not text:
        return ""
    result = str(text)
    for token, value in placeholders.items():
        if token in result:
            result = result.replace(token, value)
    return result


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

    generated_at = format_brt_timestamp()
    placeholders = build_audit_placeholders(
        sanitized,
        generated_by=generated_by,
        generated_at=generated_at,
    )

    if sanitized.get("executive_summary"):
        sanitized["executive_summary"] = resolve_placeholders(
            str(sanitized["executive_summary"]), placeholders
        )

    raw_section_texts = sanitized.get("section_texts")
    if isinstance(raw_section_texts, dict):
        sanitized["section_texts"] = {
            str(k): resolve_placeholders(str(v), placeholders)
            for k, v in raw_section_texts.items()
            if v is not None and str(v).strip()
        }
    else:
        sanitized["section_texts"] = {}

    env = Environment(loader=FileSystemLoader(str(TEMPLATES_DIR)), autoescape=True)
    template = env.get_template("report_softlan.html")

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