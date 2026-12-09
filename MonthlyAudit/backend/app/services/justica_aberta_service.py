from __future__ import annotations

import asyncio
import re
import unicodedata
from datetime import date
from typing import Any

import httpx
from fastapi import HTTPException

CNJ_API_BASE_URL = "https://justicaabertaapi.cnj.jus.br/v1/api"
CNJ_HTTP_TIMEOUT_SECONDS = 15.0

# Faixas vigentes pelo Provimento CNJ nº 213/2026 com redação do Provimento nº 243/2026
CLASS_1_MAX_SEMESTRAL_BRL = 300_000.00
CLASS_2_MAX_SEMESTRAL_BRL = 1_500_000.00
CLASS_1_BORDERLINE_UPPER_BRL = 420_000.00
CLASS_2_BORDERLINE_UPPER_BRL = 2_100_000.00

VALID_UFS = {
    "",
    "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO",
    "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI",
    "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
}

PT_LOWER_WORDS = {"de", "da", "do", "das", "dos", "e", "em", "na", "no", "nas", "nos", "a", "o"}
PT_UPPER_WORDS = {"I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "CEP", "CNPJ", "CPF", "CNS", "RCPN", "RTD", "RCPJ"}

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PERIOD_REGEX = re.compile(
    r"(\d{2})/(\d{2})/(\d{4})\s+at[eé]\s+(\d{2})/(\d{2})/(\d{4})",
    re.IGNORECASE,
)


def _strip_accents_lower(text: str) -> str:
    normalized = unicodedata.normalize("NFD", str(text or ""))
    return "".join(ch for ch in normalized if unicodedata.category(ch) != "Mn").lower().strip()


def _title_case_pt(text: str | None) -> str:
    if not text:
        return ""
    tokens = re.split(r"(\s+)", text.strip())
    result: list[str] = []
    word_index = 0
    for token in tokens:
        if not token or token.isspace():
            result.append(token)
            continue
        upper = token.upper()
        lower = token.lower()
        if upper in PT_UPPER_WORDS or (len(token) == 2 and upper in VALID_UFS):
            result.append(upper)
        elif word_index > 0 and lower in PT_LOWER_WORDS:
            result.append(lower)
        else:
            result.append(lower.capitalize())
        word_index += 1
    return "".join(result)


def normalize_cns_digits(raw_cns: str) -> str:
    digits = re.sub(r"\D", "", str(raw_cns or ""))
    if not digits or len(digits) > 6:
        raise HTTPException(
            status_code=400,
            detail="CNS inválido. Informe até 6 dígitos numéricos (ex.: 060772 ou 06.077-2).",
        )
    return digits.zfill(6)


def format_cns_code(cns_digits: str) -> str:
    clean = re.sub(r"\D", "", str(cns_digits or "")).zfill(6)
    if len(clean) != 6:
        return str(cns_digits or "").strip()
    return f"{clean[:2]}.{clean[2:5]}-{clean[5]}"


def format_cep(raw_cep: str | None) -> str:
    digits = re.sub(r"\D", "", str(raw_cep or ""))
    if len(digits) == 8:
        return f"{digits[:5]}-{digits[5:]}"
    return digits


def format_brazilian_phone(raw_phone: str | None) -> tuple[str | None, bool]:
    digits = re.sub(r"\D", "", str(raw_phone or ""))
    if digits.startswith("55") and len(digits) in (12, 13):
        digits = digits[2:]
    if len(digits) == 11:
        formatted = f"({digits[:2]}) {digits[2:7]}-{digits[7:]}"
        is_mobile = digits[2] == "9"
        return formatted, is_mobile
    if len(digits) == 10:
        formatted = f"({digits[:2]}) {digits[2:6]}-{digits[6:]}"
        return formatted, False
    return None, False


def _parse_currency_amount(raw_value: Any) -> float | None:
    if raw_value is None:
        return None
    if isinstance(raw_value, (int, float)):
        return float(raw_value)
    cleaned = str(raw_value).strip().replace("R$", "").replace(" ", "")
    if not cleaned:
        return None
    if "," in cleaned and "." in cleaned:
        if cleaned.rfind(",") > cleaned.rfind("."):
            cleaned = cleaned.replace(".", "").replace(",", ".")
        else:
            cleaned = cleaned.replace(",", "")
    elif "," in cleaned:
        cleaned = cleaned.replace(",", ".")
    try:
        return float(cleaned)
    except ValueError:
        return None


def _parse_period_end_date(period_text: str) -> date | None:
    match = PERIOD_REGEX.search(str(period_text or ""))
    if not match:
        return None
    try:
        end_day = int(match.group(4))
        end_month = int(match.group(5))
        end_year = int(match.group(6))
        return date(end_year, end_month, end_day)
    except ValueError:
        return None


def normalize_registry_type(raw_attributions: str | None, fallback_nature: str | None = None) -> str:
    source = (raw_attributions or "").strip() or (fallback_nature or "").strip()
    if not source:
        return "Serventia Extrajudicial"

    folded = _strip_accents_lower(source)
    detected: list[str] = []

    attribution_rules: list[tuple[tuple[str, ...], str]] = [
        (("imoveis", "imovel"), "Registro de Imóveis"),
        (("notas", "tabelionato de notas"), "Notas"),
        (("protesto",), "Protesto"),
        (("pessoas naturais", "registro civil", "rcpn", "interdicoes"), "Registro Civil (RCPN)"),
        (("titulos e documentos", "pessoas juridicas", "rtd", "rcpj"), "Títulos e Documentos (RTD/RCPJ)"),
        (("distribuicao", "distribuidor"), "Distribuidor"),
        (("maritimos", "contratos maritimos"), "Contratos Marítimos"),
    ]

    for keywords, canonical_label in attribution_rules:
        if any(kw in folded for kw in keywords):
            detected.append(canonical_label)

    if detected:
        return " / ".join(detected)
    return _title_case_pt(source)


def classify_registry_by_revenues(
    revenues: list[dict[str, Any]],
) -> dict[str, Any]:
    """Classifica o cartório em Classe 1, 2 ou 3 pela média semestral (Prov. CNJ 213/2026 + 243/2026)."""
    parsed_entries: list[dict[str, Any]] = []
    for item in revenues:
        amount = _parse_currency_amount(item.get("arrecadacao"))
        if amount is None or amount <= 0:
            continue
        period_str = str(item.get("periodo") or "").strip()
        end_dt = _parse_period_end_date(period_str)
        parsed_entries.append(
            {
                "periodo": period_str,
                "arrecadacao": round(amount, 2),
                "atos_praticados": item.get("atos_praticados"),
                "end_date": end_dt,
            }
        )

    if not parsed_entries:
        return {
            "registry_class": None,
            "semestral_average": None,
            "reference_year": None,
            "calculation_note": "Sem declarações de arrecadação disponíveis no Justiça Aberta para calcular a classe automaticamente.",
            "borderline_warning": None,
            "revenue_periods": [],
        }

    parsed_entries.sort(
        key=lambda row: row["end_date"] or date(1900, 1, 1),
        reverse=True,
    )

    previous_year = date.today().year - 1
    prev_year_entries = [
        row for row in parsed_entries if row["end_date"] and row["end_date"].year == previous_year
    ]

    if prev_year_entries:
        selected = prev_year_entries[:2]
        ref_year = previous_year
        basis_desc = f"exercício anterior ({previous_year})"
    else:
        selected = parsed_entries[:2]
        ref_year = selected[0]["end_date"].year if selected[0]["end_date"] else None
        basis_desc = "semestres mais recentes declarados"

    average = round(sum(row["arrecadacao"] for row in selected) / len(selected), 2)

    if average <= CLASS_1_MAX_SEMESTRAL_BRL:
        registry_class = "Classe 1"
        borderline_warning = None
    elif average <= CLASS_2_MAX_SEMESTRAL_BRL:
        registry_class = "Classe 2"
        borderline_warning = (
            "Média bruta próxima ao teto da Classe 1 (R$ 300 mil). Após dedução de repasses legais "
            "obrigatórios (Prov. CNJ 243/2026), a serventia pode se enquadrar como Classe 1."
            if average <= CLASS_1_BORDERLINE_UPPER_BRL
            else None
        )
    else:
        registry_class = "Classe 3"
        borderline_warning = (
            "Média bruta próxima ao teto da Classe 2 (R$ 1,5 milhão). Após dedução de repasses legais "
            "obrigatórios (Prov. CNJ 243/2026), a serventia pode se enquadrar como Classe 2."
            if average <= CLASS_2_BORDERLINE_UPPER_BRL
            else None
        )

    clean_periods = [
        {
            "periodo": row["periodo"],
            "arrecadacao": row["arrecadacao"],
            "atos_praticados": row["atos_praticados"],
        }
        for row in selected
    ]

    return {
        "registry_class": registry_class,
        "semestral_average": average,
        "reference_year": ref_year,
        "calculation_note": (
            f"Calculado pela média de {len(selected)} semestre(s) do {basis_desc} "
            "(Provimento CNJ nº 213/2026 + 243/2026)."
        ),
        "borderline_warning": borderline_warning,
        "revenue_periods": clean_periods,
    }


def _build_formatted_address(item: dict[str, Any]) -> str | None:
    street = _title_case_pt(item.get("endereco"))
    number = str(item.get("numero") or "").strip()
    neighborhood = _title_case_pt(item.get("bairro"))
    city = _title_case_pt(item.get("cidade"))
    uf = str(item.get("uf") or "").strip().upper()
    cep = format_cep(item.get("cep"))

    parts: list[str] = []
    if street:
        if number and number.lower() not in ("sn", "s/n", "null", "none") and number not in street:
            parts.append(f"{street}, {number}")
        else:
            parts.append(street)
    if neighborhood:
        parts.append(neighborhood)
    if city and uf:
        parts.append(f"{city} - {uf}")
    elif city:
        parts.append(city)
    elif uf:
        parts.append(uf)
    if cep:
        parts.append(f"CEP {cep}")

    return ", ".join(parts) if parts else None


def _build_legal_name(item: dict[str, Any]) -> str | None:
    fantasia = str(item.get("denominacao_fantasia") or "").strip()
    padrao = str(item.get("denominacao_padrao") or "").strip()
    city = _title_case_pt(item.get("cidade"))
    uf = str(item.get("uf") or "").strip().upper()

    base = _title_case_pt(fantasia) if fantasia else _title_case_pt(padrao)
    if not base:
        return None
    if city and _strip_accents_lower(city) not in _strip_accents_lower(base):
        suffix = f"{city}/{uf}" if uf else city
        return f"{base} — {suffix}"
    return base


async def search_serventias_cnj(
    query: str,
    uf: str = "",
    per_page: int = 12,
) -> dict[str, Any]:
    clean_query = (query or "").strip()
    if len(clean_query) < 2:
        raise HTTPException(
            status_code=400,
            detail="Informe pelo menos 2 caracteres (CNS, nome do cartório ou cidade).",
        )

    clean_uf = (uf or "").strip().upper()
    if clean_uf not in VALID_UFS:
        raise HTTPException(status_code=400, detail="UF inválida.")

    # Se o usuário digitou CNS com pontuação (ex.: 06.077-2), normaliza para 6 dígitos
    digits_only = re.sub(r"\D", "", clean_query)
    if digits_only and re.fullmatch(r"[\d.\-\s/]+", clean_query) and len(digits_only) <= 6:
        search_param = digits_only.zfill(6)
    else:
        search_param = clean_query

    safe_per_page = max(1, min(int(per_page), 25))

    try:
        async with httpx.AsyncClient(
            timeout=CNJ_HTTP_TIMEOUT_SECONDS,
            follow_redirects=True,
        ) as client:
            resp = await client.post(
                f"{CNJ_API_BASE_URL}/serventias",
                params={
                    "assignments": "",
                    "page": 1,
                    "perPage": safe_per_page,
                    "search": search_param,
                },
                json={"cidade_id": 0, "uf": clean_uf},
            )
            resp.raise_for_status()
            payload = resp.json()
    except httpx.TimeoutException as exc:
        raise HTTPException(
            status_code=504,
            detail="Tempo esgotado ao consultar o portal Justiça Aberta (CNJ).",
        ) from exc
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=502,
            detail="Não foi possível se conectar à API pública do Justiça Aberta (CNJ).",
        ) from exc

    raw_items = payload.get("data") or []
    meta = payload.get("meta") or {}

    items: list[dict[str, Any]] = []
    for row in raw_items:
        cns_raw = str(row.get("cns") or "").strip()
        if not cns_raw:
            continue
        resp_obj = row.get("responsavel") if isinstance(row.get("responsavel"), dict) else {}
        items.append(
            {
                "cns": cns_raw.zfill(6),
                "cns_formatted": format_cns_code(cns_raw),
                "denominacao_fantasia": _title_case_pt(row.get("denominacao_fantasia")),
                "denominacao_padrao": _title_case_pt(row.get("denominacao_padrao")),
                "registry_type": normalize_registry_type(
                    row.get("natureza"),
                    row.get("denominacao_padrao"),
                ),
                "holder_name": _title_case_pt(resp_obj.get("nome")) or None,
                "holder_role": resp_obj.get("situacao_juridica_responsavel"),
                "cidade": _title_case_pt(row.get("cidade")),
                "uf": str(row.get("uf") or "").strip().upper(),
                "status": row.get("status") or "Ativo",
            }
        )

    return {
        "total": int(meta.get("total") or len(items)),
        "items": items,
    }


async def get_serventia_details_by_cns(raw_cns: str) -> dict[str, Any]:
    cns = normalize_cns_digits(raw_cns)

    try:
        async with httpx.AsyncClient(
            timeout=CNJ_HTTP_TIMEOUT_SECONDS,
            follow_redirects=True,
        ) as client:
            search_req = client.post(
                f"{CNJ_API_BASE_URL}/serventias",
                params={"assignments": "", "page": 1, "perPage": 5, "search": cns},
                json={"cidade_id": 0, "uf": ""},
            )
            detail_req = client.get(f"{CNJ_API_BASE_URL}/serventias/{cns}")
            revenue_req = client.get(
                f"{CNJ_API_BASE_URL}/serventias/{cns}/arrecadacoes",
                params={"page": 1, "perPage": 10},
            )
            search_res, detail_res, revenue_res = await asyncio.gather(
                search_req,
                detail_req,
                revenue_req,
                return_exceptions=True,
            )
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail="Falha ao consultar a API pública do Justiça Aberta (CNJ).",
        ) from exc

    if isinstance(search_res, httpx.TimeoutException) and isinstance(detail_res, httpx.TimeoutException):
        raise HTTPException(
            status_code=504,
            detail="Tempo esgotado ao consultar o portal Justiça Aberta (CNJ).",
        )

    base_record: dict[str, Any] = {}
    if isinstance(search_res, httpx.Response) and search_res.status_code == 200:
        data_list = search_res.json().get("data") or []
        for candidate in data_list:
            if str(candidate.get("cns") or "").zfill(6) == cns:
                base_record = candidate
                break
        if not base_record and data_list:
            base_record = data_list[0]

    detail_record: dict[str, Any] = {}
    if isinstance(detail_res, httpx.Response) and detail_res.status_code == 200:
        detail_record = detail_res.json() or {}

    if not base_record and not detail_record:
        raise HTTPException(
            status_code=404,
            detail=f"Serventia com CNS {format_cns_code(cns)} não encontrada no Justiça Aberta.",
        )

    revenues_list: list[dict[str, Any]] = []
    if isinstance(revenue_res, httpx.Response) and revenue_res.status_code == 200:
        revenues_list = revenue_res.json().get("data") or []

    classification = classify_registry_by_revenues(revenues_list)

    raw_attributions = (
        detail_record.get("atribuicoes")
        or base_record.get("natureza")
        or detail_record.get("denominacao_padrao")
        or base_record.get("denominacao_padrao")
    )
    registry_type = normalize_registry_type(raw_attributions, base_record.get("denominacao_padrao"))

    resp_obj = base_record.get("responsavel") if isinstance(base_record.get("responsavel"), dict) else {}
    holder_name = _title_case_pt(resp_obj.get("nome")) or None

    raw_email = str(base_record.get("email") or "").strip().lower()
    emails = [raw_email] if EMAIL_REGEX.match(raw_email) else []

    formatted_phone, is_mobile = format_brazilian_phone(base_record.get("telefone"))
    phones = [formatted_phone] if formatted_phone else []

    merged_for_name = {**detail_record, **base_record}

    return {
        "cns": cns,
        "cns_code": format_cns_code(cns),
        "registry_class": classification["registry_class"],
        "registry_type": registry_type,
        "raw_attributions": raw_attributions,
        "holder_name": holder_name,
        "holder_role": resp_obj.get("situacao_juridica_responsavel"),
        "substitutes": _title_case_pt(base_record.get("substitutos")) or None,
        "legal_name": _build_legal_name(merged_for_name),
        "address": _build_formatted_address(base_record),
        "cidade": _title_case_pt(base_record.get("cidade")) or None,
        "uf": str(base_record.get("uf") or "").strip().upper() or None,
        "status": detail_record.get("status") or base_record.get("status") or "Ativo",
        "emails": emails,
        "phones": phones,
        "phone_is_mobile": is_mobile,
        "semestral_average": classification["semestral_average"],
        "reference_year": classification["reference_year"],
        "calculation_note": classification["calculation_note"],
        "borderline_warning": classification["borderline_warning"],
        "revenue_periods": classification["revenue_periods"],
    }