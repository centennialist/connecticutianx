#!/usr/bin/env python3
"""Fetch Connecticut DOT (CTroads) live traffic alerts and highway camera catalog.

Generates static fallback JSON snapshots matching the exact schema returned by
netlify/functions/ctroads.js so local previews and offline fallbacks stay seamless.
Uses 100% Python 3 standard library — zero external packages, zero API keys.
"""

from __future__ import annotations

import gzip
import json
import re
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

try:
    from zoneinfo import ZoneInfo

    EASTERN_TZ = ZoneInfo("America/New_York")
except Exception:
    EASTERN_TZ = timezone(timedelta(hours=-5))

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
TRAFFIC_OUT = DATA_DIR / "traffic-fallback.json"
CAMERAS_OUT = DATA_DIR / "cameras-fallback.json"

sys.path.insert(0, str(ROOT_DIR / "scripts"))
from fetch_ct_news import CT_TOWN_TO_COUNTY  # noqa: E402

CTROADS_BASE = "https://ctroads.org"
USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

ICON_LAYERS = ("Incidents", "Construction", "Congestion", "Closures")
PRIMARY_CORRIDORS = ("I-95", "I-84", "Route 15", "I-91", "Route 8", "I-395")

SORTED_TOWNS = sorted(CT_TOWN_TO_COUNTY.keys(), key=len, reverse=True)
TOWN_LOWER_MAP = {t.lower(): t for t in SORTED_TOWNS}

CORRIDOR_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("I-95", re.compile(r"\bI[\s-]?95\b")),
    ("I-84", re.compile(r"\bI[\s-]?84\b")),
    ("I-91", re.compile(r"\bI[\s-]?91\b")),
    ("I-395", re.compile(r"\bI[\s-]?395\b")),
    ("I-691", re.compile(r"\bI[\s-]?691\b")),
    ("I-291", re.compile(r"\bI[\s-]?291\b")),
    ("Route 15", re.compile(r"\b(?:RT|RTE|ROUTE)[\s-]?15\b|\bMERRITT\b|\bWILBUR\s+CROSS\b")),
    ("Route 8", re.compile(r"\b(?:RT|RTE|ROUTE)[\s-]?8\b")),
    ("Route 2", re.compile(r"\b(?:RT|RTE|ROUTE)[\s-]?2\b")),
    ("Route 9", re.compile(r"\b(?:RT|RTE|ROUTE)[\s-]?9\b")),
    ("Route 25", re.compile(r"\b(?:RT|RTE|ROUTE)[\s-]?25\b")),
]

WKT_POINT_RE = re.compile(r"POINT\s*\(\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\)", re.I)
DESC_TOWN_PREFIX_RE = re.compile(r"^([A-Z][A-Z\s.'-]{2,28})\s*[-–—]\s+")


def is_valid_ct_coord(lat: float, lng: float) -> bool:
    return 40.5 <= lat <= 42.5 and -74.2 <= lng <= -71.5


def format_eastern_display(dt: datetime) -> str:
    local = dt.astimezone(EASTERN_TZ)
    tz_name = local.strftime("%Z") or "EST"
    return local.strftime("%b %-d · %-I:%M %p ").upper() + tz_name


def parse_wkt_point(wkt: str | None) -> tuple[float, float] | None:
    if not wkt:
        return None
    m = WKT_POINT_RE.search(wkt)
    if not m:
        return None
    # WKT order is POINT (lng lat)
    lng = float(m.group(1))
    lat = float(m.group(2))
    if not is_valid_ct_coord(lat, lng):
        return None
    return round(lat, 6), round(lng, 6)


def normalize_corridor(raw_roadway: str, fallback_text: str = "") -> str:
    primary = (raw_roadway or "").upper()
    if primary:
        for name, pat in CORRIDOR_PATTERNS:
            if pat.search(primary):
                return name
    haystack = f"{primary} {(fallback_text or '').upper()}"
    for name, pat in CORRIDOR_PATTERNS:
        if pat.search(haystack):
            return name
    return "Other"


def infer_town_and_county(raw_city: str, location_text: str, description_text: str) -> tuple[str, str]:
    city_clean = (raw_city or "").strip()
    if city_clean:
        matched = TOWN_LOWER_MAP.get(city_clean.lower())
        if matched:
            return matched, CT_TOWN_TO_COUNTY[matched]

    desc = description_text or ""
    m = DESC_TOWN_PREFIX_RE.match(desc)
    if m:
        matched = TOWN_LOWER_MAP.get(m.group(1).strip().lower())
        if matched:
            return matched, CT_TOWN_TO_COUNTY[matched]

    combined = f"{location_text or ''} {desc}"
    for town in SORTED_TOWNS:
        if re.search(rf"\b{re.escape(town)}\b", combined, re.I):
            return town, CT_TOWN_TO_COUNTY[town]

    return city_clean or "Connecticut", "Statewide / Highway"


def classify_traffic_event(row: dict[str, Any]) -> tuple[str, str, int]:
    layer = str(row.get("layerName") or "").strip()
    ev_type = str(row.get("type") or "").strip()
    sub_type = str(row.get("eventSubType") or "").strip()
    desc = str(row.get("description") or "").strip()
    raw_sev = str(row.get("severity") or "").lower()
    combined = f"{ev_type} {sub_type} {desc}"

    if (
        row.get("isFullClosure") is True
        or layer.lower() == "closures"
        or re.search(r"closure|road\s+closed|highway\s+closed|all\s+lanes\s+closed", combined, re.I)
    ):
        return "CLOSURE", "critical", 1

    if layer.lower() == "incidents" or re.search(
        r"accident|crash|collision|incident|disabled|vehicle\s+fire|fire|spill|hazard|police\s+activity|debris|wrong[- ]way|rollover|multi[- ]vehicle",
        f"{ev_type} {desc}",
        re.I,
    ):
        is_crit = (
            row.get("majorEvent") is True
            or raw_sev in ("major", "high", "critical")
            or bool(
                re.search(
                    r"closed|blocked|overturned|rollover|fatal|serious|multi[- ]vehicle|fire|spill",
                    desc,
                    re.I,
                )
            )
        )
        return "INCIDENT", ("critical" if is_crit else "major"), (1 if is_crit else 2)

    if layer.lower() == "construction" or re.search(
        r"roadwork|road\s+work|construction|maintenance|milling|paving|bridge\s+work", combined, re.I
    ):
        return "ROADWORK", "moderate", 3

    return "DELAY", "minor", 4


def fetch_json(url: str, timeout: int = 15) -> Any:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/json, text/plain, */*",
            "Accept-Encoding": "gzip",
            "X-Requested-With": "XMLHttpRequest",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read()
        if resp.headers.get("Content-Encoding") == "gzip":
            raw = gzip.decompress(raw)
        return json.loads(raw.decode("utf-8"))


def build_query_url(endpoint_path: str, start: int, length: int = 100) -> str:
    query = json.dumps(
        {
            "columns": [{"data": None, "name": ""}, {"name": "roadway", "s": True}],
            "order": [{"column": 1, "dir": "asc"}],
            "start": start,
            "length": length,
            "search": {"value": ""},
        },
        separators=(",", ":"),
    )
    return f"{CTROADS_BASE}{endpoint_path}?query={urllib.parse.quote(query)}&lang=en-US"


def fetch_paginated_list(endpoint_path: str, max_pages: int = 6) -> list[dict[str, Any]]:
    page_size = 100
    first = fetch_json(build_query_url(endpoint_path, 0, page_size))
    total = int(first.get("recordsTotal") or 0)
    rows: list[dict[str, Any]] = list(first.get("data") or [])
    start = page_size
    pages = 1
    while len(rows) < total and pages < max_pages:
        page = fetch_json(build_query_url(endpoint_path, start, page_size))
        batch = list(page.get("data") or [])
        if not batch:
            break
        rows.extend(batch)
        start += page_size
        pages += 1
    return rows


def fetch_event_coords() -> dict[str, tuple[float, float]]:
    coords: dict[str, tuple[float, float]] = {}
    for layer in ICON_LAYERS:
        try:
            data = fetch_json(f"{CTROADS_BASE}/map/mapIcons/{layer}", timeout=12)
            for item in data.get("item2") or []:
                item_id = str(item.get("itemId") or "").strip()
                loc = item.get("location")
                if not item_id or not isinstance(loc, list) or len(loc) < 2:
                    continue
                # mapIcons order is [lat, lng]
                lat, lng = float(loc[0]), float(loc[1])
                if is_valid_ct_coord(lat, lng):
                    coords[item_id] = (round(lat, 6), round(lng, 6))
        except Exception as exc:
            print(f"Warning: mapIcons/{layer} failed: {exc}", file=sys.stderr)
    return coords


def build_summary(events: list[dict[str, Any]]) -> dict[str, Any]:
    by_corridor: dict[str, dict[str, int]] = {c: {"total": 0, "severe": 0} for c in PRIMARY_CORRIDORS}
    closures = incidents = roadwork = delays = 0

    for ev in events:
        cat = ev["category"]
        if cat == "CLOSURE":
            closures += 1
        elif cat == "INCIDENT":
            incidents += 1
        elif cat == "ROADWORK":
            roadwork += 1
        else:
            delays += 1

        corr = ev["corridor"]
        if corr not in by_corridor:
            by_corridor[corr] = {"total": 0, "severe": 0}
        by_corridor[corr]["total"] += 1
        if ev["severityRank"] <= 2:
            by_corridor[corr]["severe"] += 1

    return {
        "total": len(events),
        "closures": closures,
        "incidents": incidents,
        "roadwork": roadwork,
        "delays": delays,
        "byCorridor": by_corridor,
    }


def fetch_traffic() -> list[dict[str, Any]]:
    raw_rows = fetch_paginated_list("/List/GetData/Traffic", max_pages=5)
    coords_map = fetch_event_coords()

    seen: set[str] = set()
    events: list[dict[str, Any]] = []
    for row in raw_rows:
        ev_id = str(row.get("id") or row.get("DT_RowId") or "").strip()
        if not ev_id or ev_id in seen:
            continue
        seen.add(ev_id)

        raw_roadway = str(row.get("roadwayName") or row.get("roadway") or "").strip()
        description = str(row.get("description") or "").strip()
        location_desc = str(row.get("locationDescription") or "").strip()
        direction = str(row.get("direction") or "").strip()
        corridor = normalize_corridor(raw_roadway, f"{location_desc} {description}")
        town, county = infer_town_and_county("", location_desc, description)
        category, severity, severity_rank = classify_traffic_event(row)
        coord = coords_map.get(ev_id)

        label_type = str(row.get("type") or row.get("layerName") or category).strip()
        parts = [
            town if town != "Connecticut" else "",
            raw_roadway or (corridor if corridor != "Other" else ""),
            direction,
        ]
        headline = f"{label_type}: {' '.join(p for p in parts if p)}" if any(parts) else f"{label_type} Alert"

        events.append(
            {
                "id": ev_id,
                "category": category,
                "severity": severity,
                "severityRank": severity_rank,
                "type": label_type,
                "layerName": str(row.get("layerName") or "").strip(),
                "subType": str(row.get("eventSubType") or "").strip(),
                "corridor": corridor,
                "rawRoadway": raw_roadway,
                "direction": direction,
                "town": town,
                "county": county,
                "headline": headline,
                "description": description,
                "locationDescription": location_desc,
                "laneDescription": str(row.get("laneDescription") or "").strip(),
                "detourDescription": str(row.get("detourDescription") or "").strip(),
                "isFullClosure": bool(row.get("isFullClosure")),
                "estimatedDuration": str(row.get("estimatedDuration") or "").strip(),
                "startDate": str(row.get("startDate") or "").strip(),
                "lastUpdated": str(row.get("lastUpdated") or row.get("startDate") or "").strip(),
                "lat": coord[0] if coord else None,
                "lng": coord[1] if coord else None,
                "source": str(row.get("source") or "ConnDOT").strip(),
                "ctroadsUrl": f"{CTROADS_BASE}/list/events/traffic",
            }
        )

    events.sort(key=lambda e: (e["severityRank"], e["corridor"], e["town"]))
    return events


def fetch_cameras() -> list[dict[str, Any]]:
    raw_rows = fetch_paginated_list("/List/GetData/Cameras", max_pages=6)
    seen: set[str] = set()
    cameras: list[dict[str, Any]] = []

    for row in raw_rows:
        cam_id = str(row.get("id") or row.get("DT_RowId") or "").strip()
        if not cam_id or cam_id in seen:
            continue
        wkt = ((row.get("latLng") or {}).get("geography") or {}).get("wellKnownText")
        coord = parse_wkt_point(wkt)
        if not coord:
            continue
        seen.add(cam_id)

        images = row.get("images") or []
        img = images[0] if images else {}
        raw_roadway = str(row.get("roadway") or "").strip()
        location = str(row.get("location") or "").strip()
        direction = str(row.get("direction") or "").strip()
        corridor = normalize_corridor(raw_roadway, location)
        town, county = infer_town_and_county(str(row.get("city") or ""), location, raw_roadway)

        image_path = str(img.get("imageUrl") or f"/map/Cctv/{cam_id}").strip()
        image_url = image_path if image_path.startswith("http") else f"{CTROADS_BASE}{image_path}"
        display_name = location or f"{corridor} {direction} {town}".strip()

        cameras.append(
            {
                "id": cam_id,
                "corridor": corridor,
                "rawRoadway": raw_roadway,
                "direction": direction,
                "name": display_name,
                "viewDescription": str(img.get("description") or "").strip(),
                "town": town,
                "county": county,
                "lat": coord[0],
                "lng": coord[1],
                "sortOrder": int(row.get("sortOrder") or 0),
                "imageUrl": image_url,
                "refreshRateMs": int(img.get("refreshRateMs") or 15000),
                "disabled": bool(img.get("disabled") or img.get("blocked")),
                "source": str(row.get("source") or "ConnDOT").strip(),
                "ctroadsUrl": f"{CTROADS_BASE}/cctv",
            }
        )

    cameras.sort(key=lambda c: (c["corridor"], c["sortOrder"], c["name"]))
    return cameras


def main() -> int:
    now_utc = datetime.now(timezone.utc)
    updated_at = now_utc.isoformat()
    updated_display = format_eastern_display(now_utc)

    DATA_DIR.mkdir(parents=True, exist_ok=True)

    events = fetch_traffic()
    traffic_payload = {
        "updatedAt": updated_at,
        "updatedDisplay": updated_display,
        "source": "ctroads-snapshot",
        "summary": build_summary(events),
        "events": events,
    }
    TRAFFIC_OUT.write_text(json.dumps(traffic_payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    cameras = fetch_cameras()
    cameras_payload = {
        "updatedAt": updated_at,
        "updatedDisplay": updated_display,
        "source": "ctroads-snapshot",
        "cameraCount": len(cameras),
        "cameras": cameras,
    }
    CAMERAS_OUT.write_text(json.dumps(cameras_payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    with_coords = sum(1 for e in events if e["lat"] is not None and e["lng"] is not None)
    print(f"Wrote {TRAFFIC_OUT}: {len(events)} events ({with_coords} with coords)")
    print(f"Wrote {CAMERAS_OUT}: {len(cameras)} cameras")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
