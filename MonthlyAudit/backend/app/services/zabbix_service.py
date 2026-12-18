import asyncio
import calendar
import logging
import re
from datetime import datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

import httpx

from app.core.config import settings

logger = logging.getLogger("softlan.zabbix")
TZ_BR = ZoneInfo("America/Sao_Paulo")

# Ordem canônica idêntica às matrizes do Grafana (B2 Overview & B2Client X-Ray)
CHANNEL_ORDER: dict[str, int] = {
    "backup nuvem": 1,
    "replica": 2,
    "réplica": 2,
    "replica 2": 3,
    "réplica 2": 3,
    "storage": 4,
    "hd externo 1": 5,
    "hd externo 2": 6,
    "hd externo 3": 7,
    "hd externo 4": 8,
    "hd externo sist 1": 9,
    "hd externo sist 2": 10,
}

# Mapeamento oficial do valuemap "Status Auditoria Backup B2" (Zabbix 7.0 / b2ClientLogs)
BACKUP_STATUS_META: dict[int, dict[str, Any]] = {
    0: {
        "label": "Com Falha",
        "tone": "error",
        "is_healthy": False,
        "sla_mode": "fail",
    },
    1: {
        "label": "Funcional",
        "tone": "ok",
        "is_healthy": True,
        "sla_mode": "ok",
    },
    2: {
        "label": "Sem Alterações (0 B)",
        "tone": "info",
        "is_healthy": True,
        "sla_mode": "ok",
    },
    3: {
        "label": "Fim de Semana",
        "tone": "weekend",
        "is_healthy": True,
        "sla_mode": "exempt",
    },
    4: {
        "label": "Standby (Rodízio HD)",
        "tone": "standby",
        "is_healthy": True,
        "sla_mode": "exempt",
    },
    5: {
        "label": "Alerta de Rodízio HD",
        "tone": "warning",
        "is_healthy": False,
        "sla_mode": "fail",
    },
    6: {
        "label": "Inativo / Legado",
        "tone": "legacy",
        "is_healthy": True,
        "sla_mode": "legacy",
    },
    7: {
        "label": "Não Possui",
        "tone": "hidden",
        "is_healthy": True,
        "sla_mode": "hidden",
    },
}

CLIENT_FRIENDLY_NAMES: dict[str, str] = {
    "10notas": "10º Tabelionato de Notas de Curitiba",
    "1notasaraucaria": "1º Tabelionato de Notas de Araucária",
    "1protesto": "1º Tabelionato de Protesto de Curitiba",
    "1rcpn": "1º Ofício de Registro Civil (RCPN) de Pinhais",
    "2notassjp": "2º Cartório de Notas de São José dos Pinhais",
    "2r": "2º Ofício (2R)",
    "2ri": "2º Registro de Imóveis de Curitiba",
    "2rifrgrande": "Registro de Imóveis de Fazenda Rio Grande (RIFRG)",
    "2ripgrossa": "2º Registro de Imóveis de Ponta Grossa",
    "2risjpinhais": "2º Registro de Imóveis de São José dos Pinhais",
    "2rtd": "2º Registro de Títulos e Documentos de Curitiba",
    "3notas": "3º Tabelionato de Notas de Curitiba",
    "3protesto": "3º Cartório de Protesto de Curitiba",
    "3ri": "3º Registro de Imóveis de Curitiba",
    "4protesto": "4º Tabelionato de Protesto de Curitiba",
    "4ri": "4º Registro de Imóveis de Curitiba",
    "4rtd": "4º Registro de Títulos e Documentos de Curitiba",
    "5notas": "5º Tabelionato de Notas de Curitiba",
    "5protesto": "5º Tabelionato de Protesto de Curitiba",
    "9ri": "9º Ofício de Registro de Imóveis de Curitiba",
    "barreirinha": "Cartório Distrital da Barreirinha",
    "bateias": "Cartório Distrital de Bateias",
    "blackblaze-crt-2ri": "2º Registro de Imóveis (Bucket Legado CRT-2RI)",
    "cajuru": "Cartório Distrital do Cajuru",
    "castro": "Registro de Imóveis de Castro",
    "ccomprido": "Cartório Distrital de Campo Comprido",
    "consulfac": "Grupo Consulfac",
    "cont-curitiba": "Contabilidade Curitiba",
    "contjandrade": "Contabilidade José Andrade",
    "coval-laertes": "Coval - Laertes",
    "crtinaciomartins": "Cartório de Inácio Martins",
    "crtportao": "Cartório Distrital do Portão",
    "fazendargrande": "Cartório de Protesto de Fazenda Rio Grande",
    "glm": "GLM Turismo",
    "guaratuba": "Tabelionato de Notas e Protesto de Guaratuba",
    "guaratubaitaperucu": "Cartório Distrital de Itaperuçu (Guaratuba)",
    "intermedical": "Intermedical Comércio de Produtos Médicos Ltda",
    "itaperucu": "Cartório Distrital de Itaperuçu",
    "macedoeguedes": "Macedo & Guedes Advocacia",
    "monreal": "Monreal Construções Civis e Incorporações Ltda",
    "mribas": "Registro de Imóveis de Manoel Ribas",
    "mribas-notas": "Tabelionato de Notas e Protesto de Manoel Ribas",
    "murici": "Cartório Distrital de Colônia Murici",
    "notas-ri-saomarcos": "Tabelionato de Notas e Registro Civil de São Marcos",
    "notastamandare": "1º Tabelionato de Notas de Almirante Tamandaré",
    "oncocentro": "Oncocentro - Instituto de Cirurgia e Cancerologia Ltda",
    "petro": "1º Registro de Imóveis de Petrolina",
    "pjct": "Pedro Junior, Coelho & Tonello - A3 Advogados",
    "projecalc": "Projecalc Engenharia",
    "protimbituva": "Cartório de Protesto de Imbituva",
    "rally": "Rima Equipamentos de Som Automotivo (Rallysom)",
    "rcivil-clargo": "Registro Civil de Campo Largo",
    "rcjtavora": "Cartório de Registro Civil de Joaquim Távora",
    "rimorretes": "Registro de Imóveis e Registro Civil de Morretes",
    "riparanagua": "Cartório de Registro de Imóveis de Paranaguá",
    "ripinhais": "Registro de Imóveis de Pinhais",
    "ritamandare": "Cartório de Registro de Imóveis de Almirante Tamandaré",
    "scampos": "Cartório de Notas e Protesto de Siqueira Campos",
    "sincaces": "Sincaces",
    "sjp": "1º Registro de Imóveis de São José dos Pinhais",
    "tamandare": "Cartório de Almirante Tamandaré",
    "tatuquara": "Cartório Distrital do Tatuquara",
    "vidal": "Vidal Advogados",
    "worldservice": "World Service",
}


def _normalize_zabbix_url(raw_url: str) -> str:
    clean = raw_url.strip().rstrip("/")
    if not clean:
        return ""
    if clean.endswith("api_jsonrpc.php"):
        return clean
    return f"{clean}/api_jsonrpc.php"


def _month_epoch_bounds(reference_month: str | None) -> tuple[int, int]:
    """Retorna (time_from, time_till) em Unix timestamp para a competência YYYY-MM (America/Sao_Paulo)."""
    now = datetime.now(TZ_BR)
    if not reference_month or "-" not in reference_month:
        start_dt = now - timedelta(days=30)
        return int(start_dt.timestamp()), int(now.timestamp())

    try:
        year, month = map(int, reference_month.split("-")[:2])
        last_day = calendar.monthrange(year, month)[1]
        start_dt = datetime(year, month, 1, 0, 0, 0, tzinfo=TZ_BR)
        end_dt = datetime(year, month, last_day, 23, 59, 59, tzinfo=TZ_BR)
        if end_dt > now:
            end_dt = now
        return int(start_dt.timestamp()), int(end_dt.timestamp())
    except ValueError:
        start_dt = now - timedelta(days=30)
        return int(start_dt.timestamp()), int(now.timestamp())


def _parse_status_code(raw: Any) -> int:
    """Converte valores numéricos ou strings ('1', '1.000', '4.000') do Zabbix para código 0..7."""
    text = str(raw if raw is not None else "").strip()
    if not text:
        return 0
    try:
        code = int(round(float(text)))
        return code if 0 <= code <= 7 else (1 if code > 0 else 0)
    except ValueError:
        low = text.lower()
        if low in ("1", "ok", "sucesso", "operante", "funcional"):
            return 1
        if "sem altera" in low:
            return 2
        if "semana" in low:
            return 3
        if "standby" in low:
            return 4
        if "alerta" in low and "rod" in low:
            return 5
        if "legado" in low or "inativo" in low:
            return 6
        if "nao possui" in low or "não possui" in low:
            return 7
        return 0


def _clean_disk_volume_label(raw_name: str) -> str:
    cleaned = re.sub(r"(?i)^espa[cç]o\s+uso\s*%\s*-\s*", "", str(raw_name or "").strip())
    cleaned = re.sub(r"(?i)\bespaco\b", "Espaço", cleaned)
    cleaned = re.sub(r"(?i)\breplica\b", "Réplica", cleaned)
    return cleaned or raw_name


def _classify_disk_usage(pct: float, explicit_status_code: int | None = None) -> tuple[int, str, str]:
    """Classifica ocupação de disco conforme limiares Zabbix 7.0 / Grafana v2 (90%, 95%, 99%)."""
    if explicit_status_code is not None and 0 <= explicit_status_code <= 3:
        code = explicit_status_code
    elif pct >= 99.0:
        code = 3
    elif pct >= 95.0:
        code = 2
    elif pct >= 90.0:
        code = 1
    else:
        code = 0

    if code == 3:
        return 3, "Crítico", "critical"
    if code == 2:
        return 2, "Alerta", "alert"
    if code == 1:
        return 1, "Atenção", "warning"
    return 0, "Normal", "ok"


def _channel_sort_key(channel_name: str) -> tuple[int, str]:
    norm = str(channel_name or "").strip().lower()
    return (CHANNEL_ORDER.get(norm, 50), norm)


def build_normalized_backup_payload(
    zbx_data: dict[str, Any] | None,
    fallback_slug: str | None = None,
    zbx_err: str | None = None,
) -> dict[str, Any] | None:
    """Padroniza o dicionário backup_summary consumido pelas rotas, PDF e agendador."""
    slug = str(fallback_slug or "").strip()
    if zbx_data and isinstance(zbx_data, dict) and (
        zbx_data.get("host_slug")
        or zbx_data.get("active_channels")
        or zbx_data.get("disk_usage")
        or zbx_data.get("audit_summary")
    ):
        return {
            "host_slug": zbx_data.get("host_slug", slug),
            "host_name": zbx_data.get("host_name") or CLIENT_FRIENDLY_NAMES.get(slug, slug),
            "overall_sla_percent": zbx_data.get("overall_sla_percent", 100.0),
            "active_channels": zbx_data.get("active_channels") or [],
            "disk_usage": zbx_data.get("disk_usage") or [],
            "audit_summary": zbx_data.get("audit_summary") or "",
            "audit_summary_parts": zbx_data.get("audit_summary_parts") or [],
            "rotation": zbx_data.get("rotation")
            or {
                "has_rotation": False,
                "status_code": 7,
                "status_label": "Não aplicável",
                "status_tone": "hidden",
                "days_without_swap": 0,
                "days_tone": "ok",
                "is_compliant": True,
            },
            "error_channels_count": int(zbx_data.get("error_channels_count") or 0),
            "warning_channels_count": int(zbx_data.get("warning_channels_count") or 0),
            "analyst_note": zbx_data.get(
                "analyst_note",
                "Rotinas de cópia de segurança auditadas via Backblaze B2 e Zabbix.",
            ),
            "error": zbx_data.get("error") or zbx_err,
        }

    if zbx_err and slug:
        return {
            "host_slug": slug,
            "host_name": CLIENT_FRIENDLY_NAMES.get(slug, slug),
            "overall_sla_percent": 0.0,
            "active_channels": [],
            "disk_usage": [],
            "audit_summary": "",
            "audit_summary_parts": [],
            "rotation": {
                "has_rotation": False,
                "status_code": 7,
                "status_label": "Indisponível",
                "status_tone": "hidden",
                "days_without_swap": 0,
                "days_tone": "ok",
                "is_compliant": False,
            },
            "error_channels_count": 0,
            "warning_channels_count": 0,
            "analyst_note": "Falha temporária na coleta de backups no Zabbix.",
            "error": zbx_err,
        }

    return None


class ZabbixService:
    def __init__(self) -> None:
        self.api_url = _normalize_zabbix_url(settings.ZABBIX_API_URL)
        self.api_token = settings.ZABBIX_API_TOKEN.strip()
        self.zbx_user = settings.ZABBIX_USER.strip()
        self.zbx_password = settings.ZABBIX_PASSWORD.strip()
        self.backup_group = settings.ZABBIX_BACKUP_GROUP.strip() or "LogsBackups"
        self._session_token: str | None = None

    async def _login_with_credentials(self, client: httpx.AsyncClient) -> str | None:
        """Realiza login via user.login caso ZABBIX_USER e ZABBIX_PASSWORD estejam configurados."""
        if not self.zbx_user or not self.zbx_password:
            return None
        payload = {
            "jsonrpc": "2.0",
            "method": "user.login",
            "params": {"username": self.zbx_user, "password": self.zbx_password},
            "id": 1,
        }
        resp = await client.post(
            self.api_url,
            json=payload,
            headers={"Content-Type": "application/json-rpc"},
        )
        resp.raise_for_status()
        data = resp.json()
        if "result" in data:
            self._session_token = str(data["result"])
            return self._session_token
        return None

    async def _rpc(self, method: str, params: dict[str, Any]) -> Any:
        if not self.api_url:
            return None

        async with httpx.AsyncClient(timeout=20.0, verify=False) as client:
            token = self._session_token or self.api_token
            if not token and self.zbx_user and self.zbx_password:
                token = await self._login_with_credentials(client)

            if not token:
                logger.warning("Zabbix não configurado: defina ZABBIX_API_TOKEN no .env.")
                return None

            headers = {
                "Content-Type": "application/json-rpc",
                "Authorization": f"Bearer {token}",
            }
            payload: dict[str, Any] = {
                "jsonrpc": "2.0",
                "method": method,
                "params": params,
                "id": 1,
            }

            resp = await client.post(self.api_url, json=payload, headers=headers)
            resp.raise_for_status()
            data = resp.json()

            if "error" in data:
                err_data = str(data["error"].get("data", ""))
                if "Session terminated" in err_data and self.zbx_user and self.zbx_password:
                    new_token = await self._login_with_credentials(client)
                    if new_token:
                        headers["Authorization"] = f"Bearer {new_token}"
                        resp_retry = await client.post(self.api_url, json=payload, headers=headers)
                        resp_retry.raise_for_status()
                        data_retry = resp_retry.json()
                        if "result" in data_retry:
                            return data_retry["result"]

                logger.error(
                    "Falha na API Zabbix (%s): %s — Verifique se ZABBIX_API_TOKEN no .env é um API Token válido.",
                    method,
                    data["error"],
                )
                raise RuntimeError(f"Zabbix RPC ({method}): {data['error']}")

            return data.get("result")

    async def _fetch_last_value_in_window(
        self,
        item: dict[str, Any],
        time_from: int,
        time_till: int,
    ) -> tuple[str, int]:
        """Obtém (valor, clock) dentro da competência solicitada ou faz fallback para lastvalue."""
        last_clock = int(item.get("lastclock", 0))
        last_val = str(item.get("lastvalue", "")).strip()
        val_type = int(item.get("value_type", 3))

        if last_clock > time_till:
            try:
                hist = await self._rpc(
                    "history.get",
                    {
                        "output": ["clock", "value"],
                        "history": val_type,
                        "itemids": [item["itemid"]],
                        "time_from": time_from,
                        "time_till": time_till,
                        "sortfield": "clock",
                        "sortorder": "DESC",
                        "limit": 1,
                    },
                )
                if hist:
                    return str(hist[0].get("value", last_val)).strip(), int(
                        hist[0].get("clock", last_clock)
                    )
            except Exception:
                pass

        return last_val, last_clock

    async def list_backup_hosts(self) -> list[dict[str, Any]]:
        """Lista todos os hosts de clientes criados no grupo LogsBackups (ou via LLD no host agregado)."""
        if not self.api_url or (not self.api_token and not self.zbx_user):
            return []
        try:
            groups = await self._rpc(
                "hostgroup.get",
                {"output": ["groupid", "name"], "filter": {"name": [self.backup_group]}},
            )
            if not groups:
                groups = await self._rpc(
                    "hostgroup.get",
                    {"output": ["groupid", "name"], "search": {"name": self.backup_group}},
                )

            host_params: dict[str, Any] = {
                "output": ["hostid", "host", "name", "status"],
                "selectItems": ["itemid", "key_"],
            }
            if groups:
                host_params["groupids"] = [g["groupid"] for g in groups]

            hosts = await self._rpc("host.get", host_params)

            if not hosts:
                all_hosts = await self._rpc(
                    "host.get",
                    {
                        "output": ["hostid", "host", "name", "status"],
                        "selectItems": ["itemid", "key_"],
                    },
                )
                hosts = [
                    h
                    for h in (all_hosts or [])
                    if any(
                        str(it.get("key_", "")).startswith(
                            ("backup.item[", "disk.space.", "backup.audit.summary[")
                        )
                        for it in h.get("items", [])
                    )
                ]

            result: list[dict[str, Any]] = []
            aggregate_host: dict[str, Any] | None = None

            for h in hosts or []:
                slug = str(h.get("host", "")).strip()
                if not slug or str(h.get("status", "0")) != "0":
                    continue
                if slug.lower() == "logsbackups_clientes":
                    aggregate_host = h
                    continue

                raw_name = str(h.get("name") or slug).strip()
                friendly = CLIENT_FRIENDLY_NAMES.get(slug.lower())
                display_name = (
                    f"{friendly} ({slug})"
                    if (friendly and raw_name.lower() == slug.lower())
                    else raw_name
                )
                result.append(
                    {
                        "hostid": str(h["hostid"]),
                        "slug": slug,
                        "name": display_name,
                        "items_count": len(h.get("items", [])),
                    }
                )

            if not result and aggregate_host:
                by_slug_count: dict[str, int] = {}
                for it in aggregate_host.get("items", []):
                    m = re.match(r"^(?:backup\.item|disk\.space\.pct|backup\.audit\.summary)\[([^,\]]+)", str(it.get("key_", "")))
                    if m:
                        c_slug = m.group(1).strip()
                        by_slug_count[c_slug] = by_slug_count.get(c_slug, 0) + 1
                for c_slug, count in by_slug_count.items():
                    friendly = CLIENT_FRIENDLY_NAMES.get(c_slug.lower())
                    result.append(
                        {
                            "hostid": str(aggregate_host["hostid"]),
                            "slug": c_slug,
                            "name": f"{friendly} ({c_slug})" if friendly else c_slug,
                            "items_count": count,
                        }
                    )

            return sorted(result, key=lambda x: x["slug"].lower())
        except Exception as exc:
            logger.error("Não foi possível carregar hosts do Zabbix: %s", exc)
            return []

    async def collect_backup_audit(
        self, host_slug: str | None, reference_month: str | None = None
    ) -> dict[str, Any]:
        """Coleta métricas b2ClientLogs v2 no Zabbix 7.0: canais (0..7), resumo B2, rodízio HD e discos."""
        if not host_slug or not self.api_url:
            return {}

        clean_slug = host_slug.strip()

        try:
            hosts = await self._rpc(
                "host.get",
                {
                    "output": ["hostid", "host", "name"],
                    "filter": {"host": [clean_slug]},
                },
            )
            if not hosts:
                hosts = await self._rpc(
                    "host.get",
                    {
                        "output": ["hostid", "host", "name"],
                        "search": {"host": clean_slug},
                    },
                )

            items: list[dict[str, Any]] = []
            host_display_name = CLIENT_FRIENDLY_NAMES.get(clean_slug.lower(), clean_slug)

            if hosts:
                host_id = hosts[0]["hostid"]
                raw_hname = str(hosts[0].get("name") or clean_slug).strip()
                if raw_hname and raw_hname.lower() != clean_slug.lower():
                    host_display_name = raw_hname
                items = (
                    await self._rpc(
                        "item.get",
                        {
                            "output": [
                                "itemid",
                                "name",
                                "key_",
                                "lastvalue",
                                "lastclock",
                                "value_type",
                            ],
                            "hostids": [host_id],
                            "filter": {"status": "0"},
                        },
                    )
                    or []
                )

            # Fallback para host agregado LogsBackups_Clientes caso os itens LLD estejam centralizados
            if not items:
                agg_hosts = await self._rpc(
                    "host.get",
                    {
                        "output": ["hostid", "host"],
                        "filter": {"host": ["LogsBackups_Clientes"]},
                    },
                )
                if agg_hosts:
                    agg_items = (
                        await self._rpc(
                            "item.get",
                            {
                                "output": [
                                    "itemid",
                                    "name",
                                    "key_",
                                    "lastvalue",
                                    "lastclock",
                                    "value_type",
                                ],
                                "hostids": [agg_hosts[0]["hostid"]],
                                "search": {"key_": f"[{clean_slug}"},
                                "filter": {"status": "0"},
                            },
                        )
                        or []
                    )
                    prefix_comma = f"[{clean_slug},"
                    prefix_close = f"[{clean_slug}]"
                    items = [
                        it
                        for it in agg_items
                        if prefix_comma in str(it.get("key_", ""))
                        or prefix_close in str(it.get("key_", ""))
                    ]

            if not items:
                return {}

            time_from, time_till = _month_epoch_bounds(reference_month)

            summary_item: dict[str, Any] | None = None
            rot_status_item: dict[str, Any] | None = None
            rot_days_item: dict[str, Any] | None = None
            disk_pct_items: list[dict[str, Any]] = []
            disk_status_by_suffix: dict[str, dict[str, Any]] = {}
            backup_channel_items: list[dict[str, Any]] = []

            for item in items:
                key_ = str(item.get("key_", "")).strip()
                item_name = str(item.get("name", "")).strip()
                name_low = item_name.lower()

                if key_.startswith("backup.audit.summary[") or name_low == "auditoria b2 - resumo":
                    summary_item = item
                elif (
                    key_.startswith("backup.rotation.status[")
                    or name_low == "rodizio hd externo - status"
                ):
                    rot_status_item = item
                elif (
                    key_.startswith("backup.rotation.days[")
                    or name_low == "rodizio hd externo - dias sem troca"
                ):
                    rot_days_item = item
                elif key_.startswith("disk.space.status["):
                    suffix = key_[len("disk.space.status") :]
                    disk_status_by_suffix[suffix] = item
                elif (
                    key_.startswith("disk.space.pct[")
                    or "espaco uso %" in name_low
                    or "espaço uso %" in name_low
                ):
                    disk_pct_items.append(item)
                elif key_.startswith("backup.item["):
                    backup_channel_items.append(item)

            # 1. Resumo textual B2 e métricas de Rodízio de HD Externo
            audit_summary = ""
            if summary_item and int(summary_item.get("lastclock", 0)) > 0:
                val, _ = await self._fetch_last_value_in_window(summary_item, time_from, time_till)
                audit_summary = val.strip()

            audit_summary_parts = [
                part.strip() for part in audit_summary.split(" | ") if part.strip()
            ]

            rot_code = 7
            if rot_status_item and int(rot_status_item.get("lastclock", 0)) > 0:
                r_val, _ = await self._fetch_last_value_in_window(
                    rot_status_item, time_from, time_till
                )
                rot_code = _parse_status_code(r_val)

            rot_days = 0
            if rot_days_item and int(rot_days_item.get("lastclock", 0)) > 0:
                d_val, _ = await self._fetch_last_value_in_window(
                    rot_days_item, time_from, time_till
                )
                try:
                    rot_days = max(0, int(round(float(d_val))))
                except ValueError:
                    rot_days = 0

            # 2. Espaço em disco com limiares Zabbix 7.0 / Grafana v2 (90%, 95%, 99%)
            disk_usage: list[dict[str, Any]] = []
            for d_item in disk_pct_items:
                if int(d_item.get("lastclock", 0)) == 0:
                    continue
                d_key = str(d_item.get("key_", "")).strip()
                suffix = d_key[len("disk.space.pct") :] if d_key.startswith("disk.space.pct[") else ""
                pct_raw, _ = await self._fetch_last_value_in_window(d_item, time_from, time_till)
                try:
                    pct = round(float(pct_raw), 1)
                except ValueError:
                    continue

                explicit_disk_code: int | None = None
                st_item = disk_status_by_suffix.get(suffix)
                if st_item and int(st_item.get("lastclock", 0)) > 0:
                    st_raw, _ = await self._fetch_last_value_in_window(
                        st_item, time_from, time_till
                    )
                    try:
                        explicit_disk_code = int(round(float(st_raw)))
                    except ValueError:
                        explicit_disk_code = None

                sev_code, sev_label, sev_tone = _classify_disk_usage(pct, explicit_disk_code)
                disk_usage.append(
                    {
                        "volume": _clean_disk_volume_label(str(d_item.get("name", ""))),
                        "used_percent": pct,
                        "status": sev_label,
                        "status_code": sev_code,
                        "tone": sev_tone,
                    }
                )

            disk_usage.sort(key=lambda d: (-float(d["used_percent"]), d["volume"].lower()))

            # 3. Canais de backup (concorrência controlada para consultar history.get)
            sem = asyncio.Semaphore(6)

            async def _evaluate_channel(ch_item: dict[str, Any]) -> dict[str, Any] | None:
                key_ = str(ch_item.get("key_", "")).strip()
                raw_name = str(ch_item.get("name", "")).strip()
                # Caso o nome do protótipo no host agregado venha com prefixo do cliente, limpa
                clean_name = re.sub(rf"(?i)^{re.escape(clean_slug)}\s*[-:]\s*", "", raw_name)
                last_clock = int(ch_item.get("lastclock", 0))
                last_val_raw = str(ch_item.get("lastvalue", "")).strip()
                val_type = int(ch_item.get("value_type", 3))

                if last_clock == 0 and not last_val_raw:
                    return None

                history: list[dict[str, Any]] = []
                async with sem:
                    try:
                        history = (
                            await self._rpc(
                                "history.get",
                                {
                                    "output": ["clock", "value"],
                                    "history": val_type,
                                    "itemids": [ch_item["itemid"]],
                                    "time_from": time_from,
                                    "time_till": time_till,
                                    "sortfield": "clock",
                                    "sortorder": "ASC",
                                    "limit": 1000,
                                },
                            )
                            or []
                        )
                    except Exception as hist_exc:
                        logger.warning("Falha ao consultar history.get (%s): %s", key_, hist_exc)

                by_day_code: dict[str, int] = {}
                if history:
                    for h in history:
                        clk = int(h.get("clock", 0))
                        code_h = _parse_status_code(h.get("value", "0"))
                        day_key = datetime.fromtimestamp(clk, tz=TZ_BR).strftime("%d/%m")
                        # Mesmo comportamento do Grafana groupBy(1d, last)
                        by_day_code[day_key] = code_h

                    last_h = history[-1]
                    current_code = _parse_status_code(last_h.get("value", "0"))
                    last_dt = datetime.fromtimestamp(
                        int(last_h.get("clock", 0)), tz=TZ_BR
                    ).strftime("%d/%m/%Y %H:%M")
                else:
                    current_code = _parse_status_code(last_val_raw)
                    last_dt = (
                        datetime.fromtimestamp(last_clock, tz=TZ_BR).strftime("%d/%m/%Y %H:%M")
                        if last_clock > 0
                        else "Sem leitura"
                    )
                    if last_clock > 0:
                        day_key = datetime.fromtimestamp(last_clock, tz=TZ_BR).strftime("%d/%m")
                        by_day_code[day_key] = current_code

                # Código 7 = Não Possui (ocultado exatamente como no Grafana B2Client X-Ray)
                if current_code == 7:
                    return None

                meta = BACKUP_STATUS_META.get(current_code, BACKUP_STATUS_META[0])

                ok_days = 0
                fail_days = 0
                exempt_days = 0
                for d_code in by_day_code.values():
                    d_mode = BACKUP_STATUS_META.get(d_code, BACKUP_STATUS_META[0])["sla_mode"]
                    if d_mode == "ok":
                        ok_days += 1
                    elif d_mode == "fail":
                        fail_days += 1
                    else:
                        exempt_days += 1

                evaluated_days = ok_days + fail_days
                if evaluated_days > 0:
                    sla_percent = round((ok_days / evaluated_days) * 100, 1)
                else:
                    sla_percent = 100.0 if meta["is_healthy"] else 0.0

                timeline: list[dict[str, Any]] = []
                for d_str, d_code in list(by_day_code.items())[-7:]:
                    d_meta = BACKUP_STATUS_META.get(d_code, BACKUP_STATUS_META[0])
                    timeline.append(
                        {
                            "date": d_str,
                            "ok": bool(d_meta["is_healthy"]),
                            "status_code": d_code,
                            "status_label": d_meta["label"],
                            "tone": d_meta["tone"],
                        }
                    )

                return {
                    "key": key_,
                    "channel": clean_name,
                    "status_code": current_code,
                    "status": meta["label"],
                    "tone": meta["tone"],
                    "is_healthy": bool(meta["is_healthy"]),
                    "is_legacy": current_code == 6,
                    "sla_30d_percent": sla_percent,
                    "ok_days": ok_days,
                    "evaluated_days": evaluated_days,
                    "exempt_days": exempt_days,
                    "total_days": len(by_day_code),
                    "last_check": last_dt,
                    "timeline": timeline,
                }

            evaluated = await asyncio.gather(
                *[_evaluate_channel(it) for it in backup_channel_items]
            )
            active_channels = [ch for ch in evaluated if ch is not None]
            active_channels.sort(key=lambda c: _channel_sort_key(c["channel"]))

            # Deriva rodízio caso o item backup.rotation.status ainda não exista, mas haja HDs externos
            has_hd_channels = any(
                c["channel"].lower().startswith("hd externo") for c in active_channels
            )
            has_rotation = (rot_code != 7) or has_hd_channels
            if rot_code == 7 and has_hd_channels:
                hd_codes = [
                    c["status_code"]
                    for c in active_channels
                    if c["channel"].lower().startswith("hd externo")
                ]
                if 0 in hd_codes:
                    rot_code = 0
                elif 5 in hd_codes:
                    rot_code = 5
                elif 1 in hd_codes or 2 in hd_codes:
                    rot_code = 1
                elif 3 in hd_codes:
                    rot_code = 3
                else:
                    rot_code = 6

            rot_meta = BACKUP_STATUS_META.get(rot_code, BACKUP_STATUS_META[7])
            days_tone = "error" if rot_days >= 5 else ("warning" if rot_days >= 2 else "ok")
            rotation_info = {
                "has_rotation": has_rotation,
                "status_code": rot_code,
                "status_label": rot_meta["label"] if has_rotation else "Não aplicável",
                "status_tone": rot_meta["tone"] if has_rotation else "hidden",
                "days_without_swap": rot_days,
                "days_tone": days_tone,
                "is_compliant": rot_code not in (0, 5),
            }

            non_legacy_channels = [c for c in active_channels if not c.get("is_legacy")]
            sla_pool = non_legacy_channels if non_legacy_channels else active_channels
            overall_sla = (
                round(
                    sum(float(c["sla_30d_percent"]) for c in sla_pool) / len(sla_pool),
                    1,
                )
                if sla_pool
                else 100.0
            )

            error_channels = [c["channel"] for c in active_channels if c["status_code"] == 0]
            warning_channels = [c["channel"] for c in active_channels if c["status_code"] == 5]

            if not active_channels:
                analyst_note = (
                    f"Cliente '{host_display_name}' localizado no Zabbix, sem rotinas ativas "
                    "de backup reportadas na competência selecionada."
                )
            elif error_channels or warning_channels:
                issues = error_channels + warning_channels
                analyst_note = (
                    f"Auditoria Backblaze B2 & Zabbix: SLA consolidado de {overall_sla}%. "
                    f"Pontos de atenção identificados em: {', '.join(issues)}."
                )
            else:
                analyst_note = (
                    f"Auditoria Backblaze B2 & Zabbix: {len(non_legacy_channels or active_channels)} "
                    f"camada(s) ativa(s) em conformidade operacional (SLA consolidado de {overall_sla}%)."
                )

            return {
                "host_slug": clean_slug,
                "host_name": host_display_name,
                "overall_sla_percent": overall_sla,
                "active_channels": active_channels,
                "disk_usage": disk_usage,
                "audit_summary": audit_summary,
                "audit_summary_parts": audit_summary_parts,
                "rotation": rotation_info,
                "error_channels_count": len(error_channels),
                "warning_channels_count": len(warning_channels),
                "analyst_note": analyst_note,
            }
        except Exception as exc:
            logger.error("Erro ao coletar backup Zabbix para %s: %s", clean_slug, exc)
            return {
                "host_slug": clean_slug,
                "host_name": CLIENT_FRIENDLY_NAMES.get(clean_slug.lower(), clean_slug),
                "overall_sla_percent": 0.0,
                "active_channels": [],
                "disk_usage": [],
                "audit_summary": "",
                "audit_summary_parts": [],
                "rotation": {
                    "has_rotation": False,
                    "status_code": 7,
                    "status_label": "Indisponível",
                    "status_tone": "hidden",
                    "days_without_swap": 0,
                    "days_tone": "ok",
                    "is_compliant": False,
                },
                "error_channels_count": 0,
                "warning_channels_count": 0,
                "error": str(exc),
            }