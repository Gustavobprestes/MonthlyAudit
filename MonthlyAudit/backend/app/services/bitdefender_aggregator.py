import asyncio
import logging
import re
from datetime import datetime
from typing import Any

from app.services.bitdefender_service import BitdefenderService

logger = logging.getLogger("softlan.bitdefender.aggregator")


def _normalize_ep_key(raw_name: str) -> str:
    base = str(raw_name or "").strip().lower().split(".")[0]
    return re.sub(r"[^a-z0-9]", "", base)


def _parse_br_date(date_str: str) -> datetime:
    try:
        return datetime.strptime(str(date_str).strip()[:10], "%d/%m/%Y")
    except ValueError:
        return datetime.max


def resolve_bitdefender_company_ids(client_map: Any) -> list[str]:
    """Extrai a lista deduplicada de entidades Bitdefender vinculadas ao cliente."""
    raw_list: list[str] = []
    ids_attr = getattr(client_map, "bitdefender_company_ids", None)
    single_attr = getattr(client_map, "bitdefender_company_id", None)

    if isinstance(ids_attr, list) and ids_attr:
        raw_list.extend(str(item or "").strip() for item in ids_attr)
    if single_attr and str(single_attr).strip():
        for part in str(single_attr).replace(";", ",").split(","):
            raw_list.append(part.strip())

    deduped: list[str] = []
    seen: set[str] = set()
    for cid in raw_list:
        if cid and cid not in seen:
            seen.add(cid)
            deduped.append(cid)
    return deduped


def _consolidate_expiration_dates(dates: list[str]) -> str:
    valid = []
    seen: set[str] = set()
    for d in dates:
        clean = str(d or "").strip()
        if not clean or clean in ("Não informada", "Indisponível"):
            continue
        if clean not in seen:
            seen.add(clean)
            valid.append(clean)

    if not valid:
        return "Não informada"
    valid.sort(key=_parse_br_date)
    if len(valid) == 1:
        return valid[0]
    if len(valid) == 2:
        return f"{valid[0]} / {valid[1]}"
    return f"{valid[0]} (+{len(valid) - 1})"


def merge_bitdefender_audits(
    company_ids: list[str],
    results: list[dict[str, Any]],
    partial_error: str | None = None,
) -> dict[str, Any]:
    """Consolida e deduplica endpoints, bloqueios e licenças de múltiplas entidades GravityZone."""
    merged_endpoints: dict[str, dict[str, Any]] = {}
    seen_name_to_key: dict[str, str] = {}

    for res in results:
        for ep in res.get("endpoints") or []:
            if not isinstance(ep, dict):
                continue
            ep_id = str(ep.get("endpoint_id") or "-").strip()
            ep_name = str(ep.get("name") or "Endpoint").strip()
            norm_name = _normalize_ep_key(ep_name)

            dedup_key = (
                f"id:{ep_id}"
                if (ep_id and ep_id != "-")
                else f"nm:{norm_name or ep_name.lower()}"
            )
            if norm_name and norm_name in seen_name_to_key:
                dedup_key = seen_name_to_key[norm_name]

            if dedup_key not in merged_endpoints:
                merged_endpoints[dedup_key] = dict(ep)
                if norm_name:
                    seen_name_to_key[norm_name] = dedup_key
            else:
                existing = merged_endpoints[dedup_key]
                existing["blocked_count"] = max(
                    int(existing.get("blocked_count") or 0),
                    int(ep.get("blocked_count") or 0),
                )
                existing["is_protected"] = bool(existing.get("is_protected", True)) and bool(
                    ep.get("is_protected", True)
                )
                if not existing["is_protected"]:
                    existing["status"] = "Verificar"
                    existing["remediation_status"] = ep.get(
                        "remediation_status", "Ação Pendente"
                    )
                if (not existing.get("ip") or existing.get("ip") == "-") and ep.get("ip") != "-":
                    existing["ip"] = ep.get("ip")

    endpoint_rows = sorted(
        merged_endpoints.values(),
        key=lambda item: str(item.get("name") or "").lower(),
    )

    deduped_events: list[dict[str, Any]] = []
    seen_events: set[tuple[str, str, str, str, str]] = set()
    for res in results:
        for ev in res.get("threat_events") or []:
            if not isinstance(ev, dict):
                continue
            sig = (
                str(ev.get("endpoint") or "").strip().lower(),
                str(ev.get("threat") or "").strip().lower(),
                str(ev.get("target") or "").strip().lower(),
                str(ev.get("date") or "").strip(),
                str(ev.get("action") or "").strip().lower(),
            )
            if sig not in seen_events:
                seen_events.add(sig)
                deduped_events.append(dict(ev))

    deduped_events.sort(
        key=lambda ev: (
            _parse_br_date(str(ev.get("date") or ""))
            if _parse_br_date(str(ev.get("date") or "")) != datetime.max
            else datetime.min
        ),
        reverse=True,
    )

    total_endpoints = len(endpoint_rows)
    clean_endpoints = sum(1 for ep in endpoint_rows if bool(ep.get("is_protected", True)))
    endpoints_with_issues = max(0, total_endpoints - clean_endpoints)

    raw_managed_sum = sum(int(r.get("managed_endpoints") or 0) for r in results)
    managed_endpoints = (
        min(total_endpoints, raw_managed_sum) if raw_managed_sum > 0 else total_endpoints
    )

    quarantine_count = len(deduped_events)
    sum_blocked_from_results = sum(int(r.get("total_blocked_events") or 0) for r in results)
    sum_blocked_from_eps = sum(int(ep.get("blocked_count") or 0) for ep in endpoint_rows)
    total_blocked_events = (
        quarantine_count
        if deduped_events
        else max(sum_blocked_from_results, sum_blocked_from_eps)
    )

    health_percent = (
        round((clean_endpoints / total_endpoints) * 100, 1)
        if total_endpoints > 0
        else 100.0
    )

    seat_pairs = [
        (int(r.get("total_seats") or 0), int(r.get("used_seats") or 0))
        for r in results
    ]
    non_zero_pairs = [p for p in seat_pairs if p[0] > 0]

    # Detecta se todas as sub-entidades retornaram o mesmo pool global MSP compartilhado
    is_shared_msp_pool = (
        len(results) > 1
        and len(non_zero_pairs) == len(results)
        and len(set(non_zero_pairs)) == 1
        and non_zero_pairs[0][0] > max(total_endpoints * 2, 10)
    )

    if is_shared_msp_pool:
        total_seats = non_zero_pairs[0][0]
        used_seats = managed_endpoints or non_zero_pairs[0][1]
    else:
        sum_total_seats = sum(p[0] for p in seat_pairs)
        sum_used_seats = sum(p[1] for p in seat_pairs)
        used_seats = sum_used_seats if sum_used_seats > 0 else managed_endpoints
        total_seats = sum_total_seats if sum_total_seats > 0 else max(total_endpoints, used_seats)

    expiration_date = _consolidate_expiration_dates(
        [str(r.get("expiration_date") or "") for r in results]
    )

    product_names = []
    for r in results:
        pname = str(r.get("product_name") or "").strip()
        if pname and pname not in product_names:
            product_names.append(pname)
    product_name = product_names[0] if product_names else "GravityZone Business Security"

    return {
        "total_endpoints": total_endpoints,
        "managed_endpoints": managed_endpoints,
        "clean_endpoints": clean_endpoints,
        "endpoints_with_issues": endpoints_with_issues,
        "quarantine_items": quarantine_count,
        "total_blocked_events": total_blocked_events,
        "security_health_percent": health_percent,
        "total_seats": total_seats,
        "used_seats": used_seats,
        "expiration_date": expiration_date,
        "product_name": product_name,
        "endpoints": endpoint_rows,
        "threat_events": deduped_events,
        "company_ids": list(company_ids),
        "company_count": len(company_ids),
        "error": partial_error,
    }


async def collect_multi_company_security_audit(
    bd_service: BitdefenderService,
    company_ids: list[str],
    reference_month: str | None = None,
    timeout_seconds: float = 45.0,
) -> tuple[dict[str, Any] | None, list[str]]:
    """Coleta em paralelo 1 ou N entidades Bitdefender com isolamento de falhas por entidade."""
    cleaned_ids = [str(cid).strip() for cid in (company_ids or []) if str(cid).strip()]
    if not cleaned_ids:
        return None, []

    if not bd_service.api_key:
        return None, []

    async def _collect_single(cid: str) -> tuple[str, dict[str, Any] | None, str | None]:
        label = f"Bitdefender ({cid[:8]})" if len(cleaned_ids) > 1 else "Bitdefender"
        try:
            res = await asyncio.wait_for(
                bd_service.collect_security_audit(cid, reference_month),
                timeout=timeout_seconds,
            )
            if not res:
                return cid, None, None
            if res.get("error"):
                logger.warning("Falha reportada pelo Bitdefender para company_id=%s: %s", cid, res["error"])
                return cid, None, f"{label}: indisponível temporariamente. Tente novamente."
            return cid, res, None
        except asyncio.TimeoutError:
            logger.warning("Timeout na coleta de %s", label)
            return cid, None, f"{label}: tempo limite excedido ({int(timeout_seconds)}s)."
        except Exception:
            logger.exception("Falha inesperada na coleta de %s", label)
            return cid, None, f"{label}: indisponível temporariamente. Tente novamente."

    outcomes = await asyncio.gather(*[_collect_single(cid) for cid in cleaned_ids])

    valid_results: list[dict[str, Any]] = []
    warnings: list[str] = []
    for _, res_dict, err_msg in outcomes:
        if res_dict is not None:
            valid_results.append(res_dict)
        if err_msg:
            warnings.append(err_msg)

    if valid_results:
        partial_err = "; ".join(warnings) if warnings else None
        merged = merge_bitdefender_audits(cleaned_ids, valid_results, partial_error=partial_err)
        return merged, warnings

    if warnings:
        return {
            "total_endpoints": 0,
            "managed_endpoints": 0,
            "clean_endpoints": 0,
            "endpoints_with_issues": 0,
            "quarantine_items": 0,
            "total_blocked_events": 0,
            "security_health_percent": 0.0,
            "total_seats": 0,
            "used_seats": 0,
            "expiration_date": "Indisponível",
            "product_name": "GravityZone",
            "endpoints": [],
            "threat_events": [],
            "company_ids": cleaned_ids,
            "company_count": len(cleaned_ids),
            "error": "; ".join(warnings),
        }, warnings

    return None, []