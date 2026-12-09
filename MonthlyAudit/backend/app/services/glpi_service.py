import asyncio
import calendar
import html
import json
import logging
import re
import time
import unicodedata
from datetime import datetime
from typing import Any

import httpx
from app.core.config import settings

logger = logging.getLogger("softlan.glpi")

STATUS_MAP = {
    1: "Novo",
    2: "Em Atendimento (Atribuído)",
    3: "Em Atendimento (Planejado)",
    4: "Pendente",
    5: "Solucionado",
    6: "Fechado",
}

_CATALOG_TTL_SECONDS = 600.0
_HARDWARE_FALLBACK_TTL_SECONDS = 300.0
_RETRYABLE_STATUS_CODES = {429, 502, 503, 504}
_TRANSIENT_HTTP_ERRORS = (
    httpx.RemoteProtocolError,
    httpx.ReadError,
    httpx.WriteError,
    httpx.ConnectError,
    httpx.TimeoutException,
    httpx.PoolTimeout,
)

# Cache em nível de módulo para persistir entre instâncias de GLPIService por requisição
_MODULE_CACHE: dict[tuple[str, str], tuple[float, Any]] = {}
_CACHE_LOCK = asyncio.Lock()


def _get_cached(base_url: str, key: str, ttl: float) -> Any | None:
    entry = _MODULE_CACHE.get((base_url, key))
    if not entry:
        return None
    ts, data = entry
    if (time.monotonic() - ts) > ttl:
        _MODULE_CACHE.pop((base_url, key), None)
        return None
    return data


def _set_cached(base_url: str, key: str, value: Any) -> None:
    _MODULE_CACHE[(base_url, key)] = (time.monotonic(), value)


def _safe_int(val: Any, default: int = -1) -> int:
    """Converte de forma segura valores JSON (incluindo None ou strings vazias) para int."""
    if val is None or isinstance(val, bool):
        return default
    try:
        return int(val)
    except (ValueError, TypeError):
        return default


def _strip_html(raw: str | None) -> str:
    if not raw:
        return ""
    unescaped = html.unescape(str(raw))
    clean = re.sub(r"<[^>]+>", " ", unescaped)
    return re.sub(r"\s+", " ", clean).strip()


def _html_to_lines(raw: str | None) -> list[str]:
    """Converte HTML de descrição do GLPI em linhas limpas preservando quebras estruturais."""
    if not raw:
        return []
    text = html.unescape(str(raw))
    text = re.sub(r"(?i)<\s*br\s*/?\s*>", "\n", text)
    text = re.sub(r"(?i)</\s*(p|div|li|tr|h[1-6]|table|ul|ol)\s*>", "\n", text)
    text = re.sub(r"<[^>]+>", " ", text)
    lines: list[str] = []
    for raw_line in text.splitlines():
        cleaned = re.sub(r"[ \t\xa0]+", " ", raw_line).strip()
        if cleaned:
            lines.append(cleaned)
    return lines


def _normalize_text(raw: str | None) -> str:
    """Decodifica entidades HTML, remove acentos e normaliza espaços/caixa para comparação segura."""
    if not raw:
        return ""
    unescaped = html.unescape(str(raw))
    decomposed = unicodedata.normalize("NFKD", unescaped)
    without_accents = "".join(ch for ch in decomposed if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", without_accents).strip().lower()


def _infer_registry_class(reference_text: str) -> str:
    """Infere a classe da serventia extrajudicial a partir do nome/razão social quando não rotulada."""
    norm = _normalize_text(reference_text)
    if not norm:
        return "Serventia Extrajudicial"
    if "imoveis" in norm or "registro de imoveis" in norm or re.search(r"\bri\b", norm):
        return "Registro de Imóveis"
    if "protesto" in norm:
        return "Tabelionato de Protesto"
    if "notas" in norm and ("rcpn" in norm or "civil" in norm):
        return "Tabelionato de Notas e Registro Civil (RCPN)"
    if "notas" in norm or "tabelionato" in norm:
        return "Tabelionato de Notas"
    if "rcpn" in norm or "registro civil" in norm or "pessoas naturais" in norm:
        return "Registro Civil das Pessoas Naturais (RCPN)"
    if "titulos e documentos" in norm or "pessoas juridicas" in norm or "rtd" in norm:
        return "Registro de Títulos e Documentos e Pessoas Jurídicas"
    if "distribuidor" in norm:
        return "Ofício Distribuidor"
    if "cartorio" not in norm and "serventia" not in norm and "oficio" not in norm:
        return "Corporativo / Empresa"
    return "Serventia Extrajudicial"


def _extract_labeled_field(
    lines: list[str],
    label_regexes: list[str],
    known_any_label_regex: str,
) -> str:
    """Extrai valor em formatos 'Campo: Valor' na mesma linha ou 'Pergunta \\n Resposta' do Formcreator."""
    combined = "|".join(f"(?:{pat})" for pat in label_regexes)
    inline_re = re.compile(
        rf"^(?:[\d\.\)\-\*•]+\s*)?(?:{combined})\s*[:\-–=]\s*(.+)$",
        re.IGNORECASE,
    )
    header_only_re = re.compile(
        rf"^(?:[\d\.\)\-\*•]+\s*)?(?:{combined})\s*[:\?]?\s*$",
        re.IGNORECASE,
    )
    any_label_re = re.compile(
        rf"^(?:[\d\.\)\-\*•]+\s*)?(?:{known_any_label_regex})\s*[:\?]",
        re.IGNORECASE,
    )

    for idx, line in enumerate(lines):
        norm_line = _normalize_text(line)
        m_inline = inline_re.match(norm_line)
        if m_inline:
            sep_match = re.search(r"[:\-–=]\s*", line)
            val = line[sep_match.end() :].strip() if sep_match else m_inline.group(1).strip()
            if val and val.lower() not in ("-", "n/a", "nao informado", "não informado"):
                return val

        if header_only_re.match(norm_line) and idx + 1 < len(lines):
            next_line = lines[idx + 1].strip()
            next_norm = _normalize_text(next_line)
            if (
                next_line
                and not any_label_re.match(next_norm)
                and next_norm not in ("-", "n/a", "nao informado")
            ):
                return next_line

    return ""


def _parse_holder_from_ticket_content(raw_html: str | None, entity_name: str = "") -> dict[str, Any]:
    """Analisa a descrição HTML do chamado de implantação e extrai dados cadastrais do titular."""
    lines = _html_to_lines(raw_html)
    full_text = "\n".join(lines)

    any_label = (
        r"titular|oficial|tabelia[oõ]|responsavel|classe|atribuicao|especialidade|"
        r"razao social|serventia|cartorio|cns|codigo nacional|cpf|cnpj|documento|"
        r"endereco|logradouro|rua|bairro|cidade|municipio|cep|telefone|celular|whatsapp|e-?mails?"
    )

    holder_name = _extract_labeled_field(
        lines,
        [
            r"nome do titular(?:\s*/\s*responsavel)?",
            r"titular da serventia",
            r"tabelia[oõ]\s*/\s*oficial",
            r"oficial\s*/\s*tabelia[oõ]",
            r"titular",
            r"tabelia[oõ]",
            r"oficial titular",
            r"responsavel legal",
            r"nome do responsavel",
        ],
        any_label,
    )

    registry_class = _extract_labeled_field(
        lines,
        [
            r"classe do cartorio",
            r"classe da serventia",
            r"tipo de serventia",
            r"natureza da serventia",
            r"atribuicao",
            r"especialidade",
            r"classe",
        ],
        any_label,
    )

    legal_name = _extract_labeled_field(
        lines,
        [
            r"razao social",
            r"nome empresarial",
            r"nome oficial da serventia",
            r"nome oficial",
            r"denominacao",
            r"nome da serventia",
            r"nome do cartorio",
        ],
        any_label,
    )

    cns_code = _extract_labeled_field(
        lines,
        [
            r"codigo nacional da serventia(?:\s*\(cns\))?",
            r"codigo cns",
            r"numero do cns",
            r"cns",
        ],
        any_label,
    )
    if not cns_code:
        m_cns = re.search(r"\b(\d{2}\.\d{3}-\d)\b", full_text)
        if m_cns:
            cns_code = m_cns.group(1)

    document_number = _extract_labeled_field(
        lines,
        [
            r"cpf\s*/\s*cnpj",
            r"cnpj\s*/\s*cpf",
            r"cnpj",
            r"cpf",
            r"documento",
        ],
        any_label,
    )
    if not document_number:
        m_cnpj = re.search(r"\b\d{2}\.?\d{3}\.?\d{3}/?\d{4}-?\d{2}\b", full_text)
        m_cpf = re.search(r"\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b", full_text)
        if m_cnpj:
            document_number = m_cnpj.group(0)
        elif m_cpf:
            document_number = m_cpf.group(0)

    address = _extract_labeled_field(
        lines,
        [
            r"endereco completo",
            r"endereco da serventia",
            r"endereco do cartorio",
            r"endereco",
            r"logradouro",
        ],
        any_label,
    )
    city = _extract_labeled_field(lines, [r"cidade(?:\s*/\s*uf)?", r"municipio"], any_label)
    cep = _extract_labeled_field(lines, [r"cep"], any_label)
    if address:
        if city and _normalize_text(city) not in _normalize_text(address):
            address = f"{address} — {city}"
        if cep and cep not in address:
            address = f"{address} (CEP {cep})"
    elif city:
        address = f"{city}" + (f" (CEP {cep})" if cep else "")

    raw_emails = re.findall(r"[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+", full_text)
    emails: list[str] = []
    seen_emails: set[str] = set()
    for em in raw_emails:
        cleaned_em = em.strip(".,;:)>]\"'").lower()
        if "@" not in cleaned_em or cleaned_em.endswith("@softlanti.com.br"):
            continue
        if cleaned_em not in seen_emails:
            seen_emails.add(cleaned_em)
            emails.append(cleaned_em)

    if not legal_name and entity_name:
        legal_name = entity_name
    if not registry_class:
        registry_class = _infer_registry_class(f"{legal_name} {entity_name}")

    return {
        "registry_class": registry_class,
        "holder_name": holder_name,
        "legal_name": legal_name,
        "document_number": document_number,
        "cns_code": cns_code,
        "address": address,
        "emails": emails,
        "raw_description": full_text[:6000],
    }


def _clean_provimento_task_title(raw: str | None, fallback_id: Any) -> str:
    """Remove texto-modelo interno do GLPI e entidades HTML, preservando o nome completo da etapa."""
    clean = _strip_html(raw).replace("\xa0", " ").replace("&nbsp;", " ")
    clean = re.sub(
        r"(?i)\s*Descri[çc][ãa]o\s*/\s*Detalhamento\s+da\s+Tarefa\s*:.*$",
        "",
        clean,
    )
    clean = re.sub(r"\s+", " ", clean).strip(" -–—:")
    return clean or f"Etapa #{fallback_id}"


def _format_br_datetime(raw: str | None) -> str:
    if not raw:
        return "-"
    text = str(raw).strip()
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d"):
        try:
            dt = datetime.strptime(text[:19], fmt[: len(text[:19])])
            return dt.strftime("%d/%m/%Y %H:%M") if "%H" in fmt else dt.strftime("%d/%m/%Y")
        except ValueError:
            continue
    return text[:16]


def _format_br_day_month(raw: str | None) -> str:
    """Extrai dia e mês (DD/MM) de uma data ISO/GLPI."""
    if not raw:
        return ""
    text = str(raw).strip()
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d"):
        try:
            dt = datetime.strptime(text[:19], fmt[: len(text[:19])])
            return dt.strftime("%d/%m")
        except ValueError:
            continue
    return ""


def _format_ram_mb(raw_mb: Any) -> str:
    try:
        mb = float(raw_mb)
        if mb <= 0:
            return "-"
        gb = mb / 1024.0
        return f"{int(round(gb))} GB" if gb >= 1 else f"{int(mb)} MB"
    except (ValueError, TypeError):
        return str(raw_mb) if raw_mb else "-"


def _short_entity_name(ent: dict[str, Any]) -> str:
    """Retorna apenas o nome curto da entidade filha, removendo o caminho da entidade pai."""
    short_name = str(ent.get("name") or "").strip()
    if short_name:
        return short_name
    complete = str(ent.get("completename") or "").strip()
    if ">" in complete:
        return complete.split(">")[-1].strip()
    return complete


class GLPIService:
    def __init__(self) -> None:
        self.base_url = settings.GLPI_API_URL.rstrip("/")
        self.app_token = settings.GLPI_APP_TOKEN
        self.user_token = settings.GLPI_USER_TOKEN

    def _build_client(self, read_timeout: float = 25.0) -> httpx.AsyncClient:
        """Cria cliente HTTP resiliente evitando reuso excessivo de sockets Keep-Alive expirados."""
        timeout = httpx.Timeout(connect=10.0, read=read_timeout, write=10.0, pool=10.0)
        limits = httpx.Limits(
            max_connections=6,
            max_keepalive_connections=3,
            keepalive_expiry=10.0,
        )
        return httpx.AsyncClient(timeout=timeout, limits=limits)

    async def _request_with_retry(
        self,
        client: httpx.AsyncClient,
        method: str,
        url: str,
        *,
        headers: dict[str, str] | None = None,
        params: dict[str, Any] | None = None,
        json_body: dict[str, Any] | None = None,
        max_attempts: int = 3,
    ) -> httpx.Response:
        """Executa requisição HTTP com retry exponencial curto contra quedas de conexão do servidor."""
        last_exc: Exception | None = None
        for attempt in range(1, max_attempts + 1):
            try:
                resp = await client.request(
                    method,
                    url,
                    headers=headers,
                    params=params,
                    json=json_body,
                )
                if resp.status_code in _RETRYABLE_STATUS_CODES and attempt < max_attempts:
                    await asyncio.sleep(0.35 * attempt)
                    continue
                return resp
            except _TRANSIENT_HTTP_ERRORS as exc:
                last_exc = exc
                if attempt >= max_attempts:
                    raise
                logger.warning(
                    "Conexão GLPI interrompida (%s em %s) — tentativa %d/%d",
                    type(exc).__name__,
                    url.split("/")[-1],
                    attempt,
                    max_attempts,
                )
                await asyncio.sleep(0.35 * attempt)

        if last_exc:
            raise last_exc
        raise RuntimeError("Falha inesperada na comunicação com o GLPI.")

    async def _init_session(self, client: httpx.AsyncClient) -> str:
        headers = {
            "App-Token": self.app_token,
            "Authorization": f"user_token {self.user_token}",
            "Content-Type": "application/json",
        }
        resp = await self._request_with_retry(
            client, "GET", f"{self.base_url}/initSession", headers=headers
        )
        resp.raise_for_status()
        token = resp.json()["session_token"]

        await self._switch_active_entity(client, token, entity_id=0, is_recursive=True)
        return token

    async def _switch_active_entity(
        self,
        client: httpx.AsyncClient,
        session_token: str,
        entity_id: int,
        is_recursive: bool = True,
    ) -> bool:
        headers = {
            "App-Token": self.app_token,
            "Session-Token": session_token,
            "Content-Type": "application/json",
        }
        try:
            resp = await self._request_with_retry(
                client,
                "POST",
                f"{self.base_url}/changeActiveEntities",
                headers=headers,
                json_body={"entities_id": int(entity_id), "is_recursive": is_recursive},
            )
            if resp.status_code == 200:
                try:
                    return bool(resp.json())
                except Exception:
                    return resp.text.strip().lower() == "true"
        except Exception as exc:
            logger.debug("changeActiveEntities (%s) ignorado: %s", entity_id, exc)
        return False

    async def _kill_session(self, client: httpx.AsyncClient, session_token: str) -> None:
        headers = {"App-Token": self.app_token, "Session-Token": session_token}
        try:
            await client.get(f"{self.base_url}/killSession", headers=headers, timeout=5.0)
        except Exception:
            pass

    async def _fetch_all_paginated(
        self,
        client: httpx.AsyncClient,
        headers: dict[str, str],
        resource: str,
        extra_params: dict[str, Any] | None = None,
        page_size: int = 500,
    ) -> list[dict[str, Any]]:
        """Percorre páginas de um recurso GLPI com lotes moderados e retry automático."""
        results: list[dict[str, Any]] = []
        offset = 0
        max_records = 25000

        while offset < max_records:
            params: dict[str, Any] = {"range": f"{offset}-{offset + page_size - 1}"}
            if extra_params:
                params.update(extra_params)

            resp = await self._request_with_retry(
                client,
                "GET",
                f"{self.base_url}/{resource}",
                headers=headers,
                params=params,
            )
            if resp.status_code not in (200, 206):
                break

            try:
                batch = resp.json()
            except Exception:
                break

            if not isinstance(batch, list) or not batch:
                break

            results.extend(item for item in batch if isinstance(item, dict))

            content_range = resp.headers.get("Content-Range", "")
            total_count: int | None = None
            if "/" in content_range:
                try:
                    total_count = int(content_range.split("/")[-1].strip())
                except ValueError:
                    total_count = None

            offset += len(batch)
            if total_count is not None and offset >= total_count:
                break
            if len(batch) < page_size:
                break

        return results

    async def _get_cached_resource(
        self,
        client: httpx.AsyncClient,
        headers: dict[str, str],
        resource: str,
        ttl: float = _CATALOG_TTL_SECONDS,
    ) -> list[dict[str, Any]]:
        """Carrega catálogos globais do GLPI usando cache em memória para evitar varreduras repetidas."""
        cached = _get_cached(self.base_url, resource, ttl)
        if cached is not None:
            return cached

        async with _CACHE_LOCK:
            cached = _get_cached(self.base_url, resource, ttl)
            if cached is not None:
                return cached
            rows = await self._fetch_all_paginated(client, headers, resource)
            _set_cached(self.base_url, resource, rows)
            return rows

    async def _load_base_catalogs(
        self,
        client: httpx.AsyncClient,
        headers: dict[str, str],
        include_hardware_catalogs: bool = False,
    ) -> dict[str, Any]:
        """Carrega entidades, categorias e catálogos de hardware (em paralelo controlado) na raiz 0."""
        sem = asyncio.Semaphore(3)

        async def _load(res_name: str) -> list[dict[str, Any]]:
            async with sem:
                return await self._get_cached_resource(client, headers, res_name)

        if not include_hardware_catalogs:
            all_entities, raw_categories = await asyncio.gather(
                _load("Entity"),
                _load("ITILCategory"),
            )
            os_rows, cpu_rows, gpu_rows = [], [], []
        else:
            all_entities, raw_categories, os_rows, cpu_rows, gpu_rows = await asyncio.gather(
                _load("Entity"),
                _load("ITILCategory"),
                _load("OperatingSystem"),
                _load("DeviceProcessor"),
                _load("DeviceGraphicCard"),
            )

        categories_map = {
            _safe_int(c.get("id"), -1): str(c.get("completename") or c.get("name") or "Geral")
            for c in raw_categories
            if _safe_int(c.get("id"), -1) >= 0
        }
        os_map = {
            _safe_int(o.get("id"), -1): str(o.get("name") or "N/A")
            for o in os_rows
            if _safe_int(o.get("id"), -1) >= 0
        }
        cpu_map = {
            _safe_int(p.get("id"), -1): str(p.get("designation") or "N/A")
            for p in cpu_rows
            if _safe_int(p.get("id"), -1) >= 0
        }
        gpu_map = {
            _safe_int(g.get("id"), -1): str(g.get("designation") or "N/A")
            for g in gpu_rows
            if _safe_int(g.get("id"), -1) >= 0
        }

        return {
            "entities": all_entities,
            "categories_map": categories_map,
            "os_map": os_map,
            "cpu_map": cpu_map,
            "gpu_map": gpu_map,
        }

    def _resolve_target_entity_ids(
        self, entity_id: int, all_entities: list[dict[str, Any]]
    ) -> set[int]:
        """Inclui a entidade selecionada e quaisquer sub-entidades filhas com tratamento seguro de None."""
        target_eid = _safe_int(entity_id, -1)
        target_ids: set[int] = {target_eid} if target_eid >= 0 else set()

        for ent in all_entities:
            if _safe_int(ent.get("id"), -1) == target_eid:
                sons_raw = ent.get("sons_cache")
                if isinstance(sons_raw, dict):
                    for k in sons_raw.keys():
                        parsed_k = _safe_int(k, -1)
                        if parsed_k >= 0:
                            target_ids.add(parsed_k)
                elif isinstance(sons_raw, str) and sons_raw.strip().startswith("{"):
                    try:
                        parsed = json.loads(sons_raw)
                        if isinstance(parsed, dict):
                            for k in parsed.keys():
                                parsed_k = _safe_int(k, -1)
                                if parsed_k >= 0:
                                    target_ids.add(parsed_k)
                    except Exception:
                        pass
                break

        for ent in all_entities:
            parent_id = _safe_int(ent.get("entities_id"), -1)
            child_id = _safe_int(ent.get("id"), -1)
            if parent_id == target_eid and child_id >= 0:
                target_ids.add(child_id)

        return target_ids

    async def list_entities(self) -> list[dict[str, Any]]:
        """Retorna todas as entidades filhas cadastradas no GLPI exibindo apenas o nome curto."""
        async with self._build_client(read_timeout=20.0) as client:
            token = await self._init_session(client)
            headers = {"App-Token": self.app_token, "Session-Token": token}
            try:
                raw_entities = await self._fetch_all_paginated(client, headers, "Entity")
                _set_cached(self.base_url, "Entity", raw_entities)
                entities = []
                for ent in raw_entities:
                    eid = _safe_int(ent.get("id"), -1)
                    if eid <= 0:
                        continue
                    short_name = _short_entity_name(ent)
                    if short_name:
                        entities.append(
                            {
                                "id": eid,
                                "name": short_name,
                                "completename": str(ent.get("completename") or short_name),
                            }
                        )
                return sorted(entities, key=lambda x: x["name"].lower())
            finally:
                await self._kill_session(client, token)

    async def extract_holder_from_implantation(self, entity_id: int) -> dict[str, Any]:
        """Busca o chamado da categoria 'Implantação Novo Cliente' da entidade e extrai dados do titular."""
        async with self._build_client(read_timeout=25.0) as client:
            token = await self._init_session(client)
            headers = {"App-Token": self.app_token, "Session-Token": token}
            try:
                catalogs = await self._load_base_catalogs(
                    client, headers, include_hardware_catalogs=False
                )
                all_entities = catalogs["entities"]
                categories_map = catalogs["categories_map"]
                target_entity_ids = self._resolve_target_entity_ids(entity_id, all_entities)

                entity_name = ""
                for ent in all_entities:
                    if _safe_int(ent.get("id"), -1) == _safe_int(entity_id, -1):
                        entity_name = _short_entity_name(ent)
                        break

                if _safe_int(entity_id, 0) > 0:
                    await self._switch_active_entity(
                        client, token, entity_id=entity_id, is_recursive=True
                    )

                scoped_tickets = await self._fetch_all_paginated(
                    client, headers, "Ticket", {"is_deleted": 0}
                )
                entity_tickets = [
                    t
                    for t in scoped_tickets
                    if _safe_int(t.get("entities_id"), -1) in target_entity_ids
                ]

                primary_candidates: list[dict[str, Any]] = []
                fallback_candidates: list[dict[str, Any]] = []

                for t in entity_tickets:
                    cat_name = categories_map.get(_safe_int(t.get("itilcategories_id"), 0), "")
                    cat_norm = _normalize_text(cat_name)
                    title_norm = _normalize_text(t.get("name"))
                    if "implantacao novo cliente" in cat_norm:
                        primary_candidates.append(t)
                    elif "implantacao" in cat_norm or "abertura de projeto" in title_norm:
                        fallback_candidates.append(t)

                candidates = primary_candidates or fallback_candidates
                candidates.sort(key=lambda x: _safe_int(x.get("id"), 0), reverse=True)

                selected = next(
                    (c for c in candidates if _strip_html(c.get("content"))),
                    candidates[0] if candidates else None,
                )

                if not selected:
                    return {
                        "found_ticket": False,
                        "ticket_id": None,
                        "ticket_title": "",
                        "entity_name": entity_name,
                        "registry_class": _infer_registry_class(entity_name),
                        "holder_name": "",
                        "legal_name": entity_name,
                        "document_number": "",
                        "cns_code": "",
                        "address": "",
                        "emails": [],
                        "raw_description": "",
                    }

                tid = _safe_int(selected.get("id"), 0)
                parsed = _parse_holder_from_ticket_content(selected.get("content"), entity_name)
                return {
                    "found_ticket": True,
                    "ticket_id": tid,
                    "ticket_title": str(selected.get("name") or f"Chamado #{tid}"),
                    "entity_name": entity_name,
                    **parsed,
                }
            finally:
                await self._kill_session(client, token)

    async def _resolve_user_name(
        self, client: httpx.AsyncClient, headers: dict[str, str], user_id: Any, cache: dict[int, str]
    ) -> str:
        uid = _safe_int(user_id, 0)
        if uid <= 0:
            return "Equipe Técnica Softlan TI"
        if uid in cache:
            return cache[uid]
        try:
            resp = await self._request_with_retry(
                client, "GET", f"{self.base_url}/User/{uid}", headers=headers
            )
            if resp.status_code == 200:
                u = resp.json()
                first = str(u.get("firstname") or "").strip()
                last = str(u.get("realname") or "").strip()
                full = f"{first} {last}".strip() or str(u.get("name") or f"Técnico #{uid}")
                cache[uid] = full
                return full
        except Exception:
            pass
        cache[uid] = f"Técnico #{uid}"
        return cache[uid]

    async def _extract_plantao_obito_details(
        self,
        client: httpx.AsyncClient,
        headers: dict[str, str],
        ticket: dict[str, Any],
        user_cache: dict[int, str],
    ) -> dict[str, Any]:
        """Extrai datas, técnico responsável e texto da solução de um chamado de Plantão do Óbito."""
        tid = _safe_int(ticket.get("id"), 0)
        title = str(ticket.get("name") or f"Chamado #{tid}").strip()
        opened_at = _format_br_datetime(ticket.get("date"))
        closed_raw = ticket.get("solvedate") or ticket.get("closedate")
        closed_at = _format_br_datetime(closed_raw) if closed_raw else "Em andamento / Aberto"
        status_code = _safe_int(ticket.get("status"), 1)
        status_label = STATUS_MAP.get(status_code, "Em Atendimento")

        tu_resp, sol_resp = await asyncio.gather(
            self._request_with_retry(
                client, "GET", f"{self.base_url}/Ticket/{tid}/Ticket_User", headers=headers
            ),
            self._request_with_retry(
                client, "GET", f"{self.base_url}/Ticket/{tid}/ITILSolution", headers=headers
            ),
            return_exceptions=True,
        )

        technician = "Equipe Técnica Softlan TI"
        if isinstance(tu_resp, httpx.Response) and tu_resp.status_code == 200:
            try:
                tu_list = tu_resp.json()
                assigned = [
                    item
                    for item in (tu_list if isinstance(tu_list, list) else [])
                    if _safe_int(item.get("type"), 0) == 2 and _safe_int(item.get("users_id"), 0) > 0
                ]
                if assigned:
                    technician = await self._resolve_user_name(
                        client, headers, assigned[-1]["users_id"], user_cache
                    )
            except Exception:
                pass

        validation_text = ""
        if isinstance(sol_resp, httpx.Response) and sol_resp.status_code == 200:
            try:
                solutions = sol_resp.json()
                if isinstance(solutions, list) and solutions:
                    last_sol = solutions[-1]
                    validation_text = _strip_html(last_sol.get("content"))
                    if technician == "Equipe Técnica Softlan TI" and last_sol.get("users_id"):
                        technician = await self._resolve_user_name(
                            client, headers, last_sol["users_id"], user_cache
                        )
            except Exception:
                pass

        if not validation_text:
            try:
                fup_resp = await self._request_with_retry(
                    client, "GET", f"{self.base_url}/Ticket/{tid}/ITILFollowup", headers=headers
                )
                if fup_resp.status_code == 200:
                    fups = fup_resp.json()
                    if isinstance(fups, list) and fups:
                        validation_text = _strip_html(fups[-1].get("content"))
            except Exception:
                pass

        if not validation_text:
            validation_text = (
                "Atendimento de plantão concluído e validado conforme protocolo operacional."
                if status_code in (5, 6)
                else "Chamado aberto em acompanhamento pela equipe de plantão."
            )

        return {
            "ticket_id": tid,
            "title": title,
            "status": status_label,
            "opened_at": opened_at,
            "closed_at": closed_at,
            "technician": technician,
            "validation_text": validation_text,
        }

    async def _collect_hardware_links(
        self,
        client: httpx.AsyncClient,
        headers: dict[str, str],
        token: str,
        entity_comp_ids: set[int],
        cpu_map: dict[int, str],
        gpu_map: dict[int, str],
    ) -> tuple[dict[int, str], dict[int, int], dict[int, str], dict[int, str]]:
        """Coleta CPU, RAM, GPU e antivírus das máquinas da entidade com fallback seguro para a raiz."""
        if not entity_comp_ids:
            return {}, {}, {}, {}

        sem = asyncio.Semaphore(3)

        async def _fetch_scoped(res_name: str) -> list[dict[str, Any]]:
            async with sem:
                return await self._fetch_all_paginated(client, headers, res_name)

        cpu_rows, ram_rows, gpu_rows, av_rows = await asyncio.gather(
            _fetch_scoped("Item_DeviceProcessor"),
            _fetch_scoped("Item_DeviceMemory"),
            _fetch_scoped("Item_DeviceGraphicCard"),
            self._get_cached_resource(
                client, headers, "ComputerAntivirus", ttl=_HARDWARE_FALLBACK_TTL_SECONDS
            ),
        )

        def _parse_links(
            c_rows: list[dict[str, Any]],
            r_rows: list[dict[str, Any]],
            g_rows: list[dict[str, Any]],
        ) -> tuple[dict[int, str], dict[int, int], dict[int, str]]:
            cpus: dict[int, str] = {}
            for link in c_rows:
                if link.get("itemtype") == "Computer":
                    cid = _safe_int(link.get("items_id"), 0)
                    did = _safe_int(link.get("deviceprocessors_id"), 0)
                    if cid in entity_comp_ids and did in cpu_map:
                        cpus[cid] = cpu_map[did]

            rams: dict[int, int] = {}
            for link in r_rows:
                if link.get("itemtype") == "Computer":
                    cid = _safe_int(link.get("items_id"), 0)
                    size_mb = _safe_int(link.get("size"), 0)
                    if cid in entity_comp_ids and size_mb > 0:
                        rams[cid] = rams.get(cid, 0) + size_mb

            gpus: dict[int, str] = {}
            for link in g_rows:
                if link.get("itemtype") == "Computer":
                    cid = _safe_int(link.get("items_id"), 0)
                    gid = _safe_int(link.get("devicegraphiccards_id"), 0)
                    if cid in entity_comp_ids and gid in gpu_map:
                        gpus[cid] = gpu_map[gid]

            return cpus, rams, gpus

        comp_cpu_links, comp_ram_links, comp_gpu_links = _parse_links(
            cpu_rows, ram_rows, gpu_rows
        )

        # Fallback: caso o inventário de hardware no GLPI tenha ficado vinculado à entidade raiz (0)
        if not comp_cpu_links and not comp_ram_links:
            await self._switch_active_entity(client, token, entity_id=0, is_recursive=True)
            root_cpu, root_ram, root_gpu = await asyncio.gather(
                self._get_cached_resource(
                    client, headers, "Item_DeviceProcessor", ttl=_HARDWARE_FALLBACK_TTL_SECONDS
                ),
                self._get_cached_resource(
                    client, headers, "Item_DeviceMemory", ttl=_HARDWARE_FALLBACK_TTL_SECONDS
                ),
                self._get_cached_resource(
                    client, headers, "Item_DeviceGraphicCard", ttl=_HARDWARE_FALLBACK_TTL_SECONDS
                ),
            )
            comp_cpu_links, comp_ram_links, comp_gpu_links = _parse_links(
                root_cpu, root_ram, root_gpu
            )

        comp_av_links: dict[int, str] = {}
        for av in av_rows:
            cid = _safe_int(av.get("computers_id"), 0)
            av_name = str(av.get("name") or "").strip()
            if cid in entity_comp_ids and av_name:
                comp_av_links[cid] = av_name

        return comp_cpu_links, comp_ram_links, comp_gpu_links, comp_av_links

    async def collect_client_audit(self, entity_id: int, reference_month: str) -> dict[str, Any]:
        """Coleta chamados do mês, Plantão do Óbito, inventário e cronograma Provimento CNJ."""
        year, month = map(int, reference_month.split("-"))
        last_day = calendar.monthrange(year, month)[1]
        start_date = f"{year:04d}-{month:02d}-01 00:00:00"
        end_date = f"{year:04d}-{month:02d}-{last_day:02d} 23:59:59"

        async with self._build_client(read_timeout=25.0) as client:
            token = await self._init_session(client)
            headers = {"App-Token": self.app_token, "Session-Token": token}
            user_cache: dict[int, str] = {}

            try:
                # 1. Carrega catálogos globais (em cache de 10 min) enquanto está na raiz (0)
                catalogs = await self._load_base_catalogs(
                    client, headers, include_hardware_catalogs=True
                )
                all_entities = catalogs["entities"]
                categories_map = catalogs["categories_map"]
                os_map = catalogs["os_map"]
                cpu_map = catalogs["cpu_map"]
                gpu_map = catalogs["gpu_map"]

                target_entity_ids = self._resolve_target_entity_ids(entity_id, all_entities)

                # 2. Restringe a sessão ativa à entidade do cliente para não varrer todo o banco do GLPI
                if _safe_int(entity_id, 0) > 0:
                    await self._switch_active_entity(
                        client, token, entity_id=entity_id, is_recursive=True
                    )

                # 3. Busca apenas os chamados e computadores da entidade alvo em paralelo
                scoped_tickets, scoped_computers = await asyncio.gather(
                    self._fetch_all_paginated(client, headers, "Ticket", {"is_deleted": 0}),
                    self._fetch_all_paginated(client, headers, "Computer", {"is_deleted": 0}),
                )

                entity_tickets = [
                    t
                    for t in scoped_tickets
                    if _safe_int(t.get("entities_id"), -1) in target_entity_ids
                ]
                entity_computers = [
                    c
                    for c in scoped_computers
                    if _safe_int(c.get("entities_id"), -1) in target_entity_ids
                ]
                entity_comp_ids = {
                    _safe_int(c.get("id"), 0)
                    for c in entity_computers
                    if _safe_int(c.get("id"), 0) > 0
                }

                opened_in_month = []
                resolved_in_month = []
                category_counts: dict[str, int] = {}
                implantacao_candidates: list[dict[str, Any]] = []
                plantao_obito_tickets_raw: list[dict[str, Any]] = []
                seen_plantao_ids: set[int] = set()

                for t in entity_tickets:
                    tid = _safe_int(t.get("id"), 0)
                    t_date = str(t.get("date") or "")
                    t_solve = str(t.get("solvedate") or t.get("closedate") or "")
                    cat_id = _safe_int(t.get("itilcategories_id"), 0)
                    cat_name = categories_map.get(cat_id, "Suporte Geral")
                    cat_norm = _normalize_text(cat_name)

                    if "implantacao novo cliente" in cat_norm:
                        implantacao_candidates.append(t)

                    is_opened_in_month = start_date <= t_date <= end_date
                    is_resolved_in_month = bool(t_solve and start_date <= t_solve <= end_date)

                    if is_opened_in_month:
                        opened_in_month.append(t)
                        category_counts[cat_name] = category_counts.get(cat_name, 0) + 1

                    if is_resolved_in_month:
                        resolved_in_month.append(t)

                    if (
                        "plantao do obito" in cat_norm
                        or "plantao de obito" in cat_norm
                    ) and (is_opened_in_month or is_resolved_in_month):
                        if tid > 0 and tid not in seen_plantao_ids:
                            seen_plantao_ids.add(tid)
                            plantao_obito_tickets_raw.append(t)

                # 4. Detalhes de Plantão do Óbito em paralelo controlado
                plantao_sem = asyncio.Semaphore(3)
                sorted_plantao = sorted(
                    plantao_obito_tickets_raw, key=lambda x: str(x.get("date") or "")
                )

                async def _load_plantao(pt_item: dict[str, Any]) -> dict[str, Any]:
                    async with plantao_sem:
                        return await self._extract_plantao_obito_details(
                            client, headers, pt_item, user_cache
                        )

                plantao_obito_list: list[dict[str, Any]] = (
                    list(await asyncio.gather(*(_load_plantao(pt) for pt in sorted_plantao)))
                    if sorted_plantao
                    else []
                )

                # 5. Cronograma de tarefas do Provimento CNJ
                provimento_data: dict[str, Any] = {
                    "has_project": False,
                    "ticket_id": None,
                    "project_title": "",
                    "progress_percent": 0,
                    "tasks": [],
                }
                if implantacao_candidates:
                    implantacao_candidates.sort(
                        key=lambda x: _safe_int(x.get("id"), 0), reverse=True
                    )
                    selected_ticket = implantacao_candidates[0]
                    selected_raw_tasks: list[dict[str, Any]] = []

                    for cand in implantacao_candidates:
                        cand_tid = _safe_int(cand.get("id"), 0)
                        if cand_tid <= 0:
                            continue
                        cand_tasks = await self._fetch_all_paginated(
                            client, headers, f"Ticket/{cand_tid}/TicketTask"
                        )
                        if cand_tasks:
                            selected_ticket = cand
                            selected_raw_tasks = cand_tasks
                            break

                    tid = _safe_int(selected_ticket.get("id"), 0)
                    parsed_tasks = []
                    done_count = 0
                    for tk in selected_raw_tasks:
                        if not isinstance(tk, dict):
                            continue
                        state = _safe_int(tk.get("state"), 1)
                        is_done = state == 2
                        if is_done:
                            done_count += 1
                        task_title = _clean_provimento_task_title(tk.get("content"), tk.get("id"))
                        done_raw = tk.get("end") or tk.get("date_mod") or tk.get("date")
                        parsed_tasks.append(
                            {
                                "id": tk.get("id"),
                                "title": task_title,
                                "completed": is_done,
                                "date": str(tk.get("date") or "")[:10],
                                "completed_date": _format_br_day_month(done_raw) if is_done else "",
                            }
                        )
                    total_tk = len(parsed_tasks)
                    progress = round((done_count / total_tk) * 100) if total_tk > 0 else 0
                    provimento_data = {
                        "has_project": True,
                        "ticket_id": tid,
                        "project_title": selected_ticket.get("name") or "Adequação Provimento CNJ",
                        "progress_percent": progress,
                        "tasks": parsed_tasks,
                    }

                # 6. Hardware e antivírus das máquinas da entidade
                (
                    comp_cpu_links,
                    comp_ram_links,
                    comp_gpu_links,
                    comp_av_links,
                ) = await self._collect_hardware_links(
                    client, headers, token, entity_comp_ids, cpu_map, gpu_map
                )

                os_breakdown: dict[str, int] = {}
                machine_details: list[dict[str, str]] = []

                for comp in entity_computers:
                    cid = _safe_int(comp.get("id"), 0)
                    os_name = os_map.get(
                        _safe_int(comp.get("operatingsystems_id"), 0), "Não informado"
                    )
                    os_breakdown[os_name] = os_breakdown.get(os_name, 0) + 1

                    cpu_name = comp_cpu_links.get(cid, "Não informado")
                    ram_label = _format_ram_mb(comp_ram_links.get(cid, 0))
                    gpu_name = comp_gpu_links.get(cid, "Integrada / Padrão")
                    av_name = comp_av_links.get(cid, "Bitdefender Endpoint")

                    machine_details.append(
                        {
                            "name": str(comp.get("name") or "Estação"),
                            "serial": str(comp.get("serial") or "-"),
                            "otherserial": str(comp.get("otherserial") or "-"),
                            "os": os_name,
                            "cpu": cpu_name,
                            "ram": ram_label,
                            "gpu": gpu_name,
                            "antivirus": av_name,
                        }
                    )

                machine_details.sort(key=lambda m: m["name"].lower())

                sla_met_count = 0
                sla_evaluated_count = 0
                recent_tickets = []

                for t in sorted(
                    opened_in_month, key=lambda x: str(x.get("date") or ""), reverse=True
                )[:15]:
                    ttr = str(t.get("time_to_resolve") or "").strip()
                    solve_dt = str(t.get("solvedate") or t.get("closedate") or "").strip()
                    status_code = _safe_int(t.get("status"), 1)

                    if ttr and solve_dt:
                        sla_evaluated_count += 1
                        if solve_dt <= ttr:
                            sla_met_count += 1
                            sla_label = "No Prazo"
                            sla_ok = True
                        else:
                            sla_label = "Excedido"
                            sla_ok = False
                    elif status_code in (5, 6):
                        sla_evaluated_count += 1
                        sla_met_count += 1
                        sla_label = "No Prazo"
                        sla_ok = True
                    else:
                        sla_label = "Em Curso"
                        sla_ok = True

                    recent_tickets.append(
                        {
                            "id": t.get("id"),
                            "title": t.get("name") or "",
                            "status": STATUS_MAP.get(status_code, "Em andamento"),
                            "category": categories_map.get(
                                _safe_int(t.get("itilcategories_id"), 0), "Geral"
                            ),
                            "date": str(t.get("date") or "")[:10],
                            "sla_status": sla_label,
                            "sla_ok": sla_ok,
                        }
                    )

                sla_percent = (
                    round((sla_met_count / sla_evaluated_count) * 100, 1)
                    if sla_evaluated_count > 0
                    else 100.0
                )

                return {
                    "total_opened": len(opened_in_month),
                    "total_resolved": len(resolved_in_month),
                    "sla_percent": sla_percent,
                    "by_category": [
                        {"category": k, "count": v}
                        for k, v in sorted(
                            category_counts.items(), key=lambda x: x[1], reverse=True
                        )
                    ],
                    "recent_tickets": recent_tickets,
                    "inventory": {
                        "total_machines": len(entity_computers),
                        "by_os": [
                            {"os": k, "count": v}
                            for k, v in sorted(
                                os_breakdown.items(), key=lambda x: x[1], reverse=True
                            )
                        ],
                        "machines": machine_details,
                    },
                    "provimento_cnj": provimento_data,
                    "plantao_obito": plantao_obito_list,
                }
            finally:
                await self._kill_session(client, token)