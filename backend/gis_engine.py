import math
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

import httpx

from database import get_connection

# Default Bhopal / Central Civic Hub Reference Zones (works globally via dynamic fallback)
CITY_ZONES = [
    {"name": "Zone A - Central Civic Core (MP Nagar)", "lat": 23.2332, "lng": 77.4343},
    {"name": "Zone B - Lakeview & Old City Heritage", "lat": 23.2599, "lng": 77.4026},
    {"name": "Zone C - Arera & University Corridor", "lat": 23.2156, "lng": 77.4305},
    {"name": "Zone D - Kolar & South Residential Belt", "lat": 23.1793, "lng": 77.4198},
    {"name": "Zone E - BHEL & Industrial Sector", "lat": 23.2385, "lng": 77.4754},
]

CATEGORY_TO_DEPT = {
    "pothole": "DEPT-PWD",
    "road_crack": "DEPT-PWD",
    "sidewalk": "DEPT-PWD",
    "water_leakage": "DEPT-WATER",
    "drainage": "DEPT-WATER",
    "garbage": "DEPT-SWM",
    "streetlight": "DEPT-ELEC",
}

DEFAULT_CREWS = {
    "DEPT-PWD": "Rapid Road Patching Unit #4",
    "DEPT-WATER": "Emergency Pipeline Response Team #2",
    "DEPT-SWM": "Mobile Sanitation Squad #7",
    "DEPT-ELEC": "Night Grid & Lighting Crew #3",
}


def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def determine_ward_zone(lat: float, lng: float) -> str:
    nearest = min(CITY_ZONES, key=lambda z: haversine_meters(lat, lng, z["lat"], z["lng"]))
    dist_km = haversine_meters(lat, lng, nearest["lat"], nearest["lng"]) / 1000.0
    if dist_km <= 25.0:
        return nearest["name"]
    # Dynamic quadrant ward for coordinates anywhere else in the world
    ns = "North" if lat >= 0 else "South"
    ew = "East" if lng >= 0 else "West"
    grid_id = abs(int((lat * 100) % 12)) + 1
    return f"Ward {grid_id:02d} - {ns}-{ew} Municipal Sector"


async def reverse_geocode_osm(lat: float, lng: float) -> str:
    """Resolve GPS coordinates to human-readable street address using OpenStreetMap Nominatim."""
    url = "https://nominatim.openstreetmap.org/reverse"
    params = {"format": "jsonv2", "lat": f"{lat:.6f}", "lon": f"{lng:.6f}", "zoom": 17}
    headers = {"User-Agent": "InfraVision-CivicTech-Prototype/1.0"}
    try:
        timeout = httpx.Timeout(2.0, connect=1.2)
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.get(url, params=params, headers=headers)
            if resp.status_code == 200:
                data = resp.json()
                display = data.get("display_name")
                if display:
                    parts = [p.strip() for p in display.split(",")]
                    return ", ".join(parts[:4])
    except Exception:
        pass

    zone = determine_ward_zone(lat, lng)
    return f"Near {zone} ({lat:.4f}°N, {lng:.4f}°E)"


def map_authority(category: str, severity: str, ward_zone: str) -> Dict[str, Any]:
    dept_id = CATEGORY_TO_DEPT.get(category, "DEPT-PWD")
    conn = get_connection()
    row = conn.execute("SELECT * FROM departments WHERE id = ?", (dept_id,)).fetchone()
    conn.close()

    if not row:
        return {
            "department_id": "DEPT-PWD",
            "department_name": "Public Works Department (PWD) - Roads & Bridges",
            "short_code": "PWD-ROADS",
            "head_officer": "Er. Rajesh Verma",
            "assigned_crew": DEFAULT_CREWS["DEPT-PWD"],
            "sla_hours": 24,
            "sla_deadline": (datetime.now(timezone.utc) + timedelta(hours=24)).isoformat(),
            "routing_reason": f"Matched category '{category}' in {ward_zone}",
        }

    sla_map = {
        "critical": row["sla_critical_hours"],
        "high": row["sla_high_hours"],
        "medium": row["sla_medium_hours"],
        "low": row["sla_low_hours"],
    }
    sla_hours = sla_map.get(severity, 24)
    sla_deadline = (datetime.now(timezone.utc) + timedelta(hours=sla_hours)).isoformat()

    return {
        "department_id": row["id"],
        "department_name": row["name"],
        "short_code": row["short_code"],
        "head_officer": row["head_officer"],
        "contact_email": row["contact_email"],
        "assigned_crew": DEFAULT_CREWS.get(row["id"], "Municipal Field Unit #1"),
        "sla_hours": sla_hours,
        "sla_deadline": sla_deadline,
        "routing_reason": f"GIS mapped {ward_zone} + '{category}' → {row['short_code']} ({sla_hours}h SLA)",
    }


def find_duplicate_complaints(
    lat: float,
    lng: float,
    category: str,
    radius_meters: float = 65.0,
) -> List[Dict[str, Any]]:
    conn = get_connection()
    rows = conn.execute(
        """
        SELECT id, title, category, severity, status, latitude, longitude, address, upvotes, created_at
        FROM complaints
        WHERE category = ? AND status != 'CITIZEN VERIFIED'
        """,
        (category,),
    ).fetchall()
    conn.close()

    matches = []
    for r in rows:
        dist = haversine_meters(lat, lng, r["latitude"], r["longitude"])
        if dist <= radius_meters:
            item = dict(r)
            item["distance_meters"] = round(dist, 1)
            matches.append(item)

    matches.sort(key=lambda x: x["distance_meters"])
    return matches


def compute_hotspots(radius_meters: float = 450.0) -> List[Dict[str, Any]]:
    """Identify spatial clusters of open/critical civic issues for authority prioritization."""
    conn = get_connection()
    rows = conn.execute(
        """
        SELECT id, category, severity, severity_score, status, latitude, longitude, ward_zone, address
        FROM complaints
        WHERE status != 'CITIZEN VERIFIED'
        """
    ).fetchall()
    conn.close()

    points = [dict(r) for r in rows]
    visited = set()
    hotspots = []

    for i, p in enumerate(points):
        if p["id"] in visited:
            continue
        cluster = [p]
        visited.add(p["id"])
        for j, q in enumerate(points):
            if q["id"] in visited:
                continue
            if haversine_meters(p["latitude"], p["longitude"], q["latitude"], q["longitude"]) <= radius_meters:
                cluster.append(q)
                visited.add(q["id"])

        avg_lat = sum(c["latitude"] for c in cluster) / len(cluster)
        avg_lng = sum(c["longitude"] for c in cluster) / len(cluster)
        avg_sev = sum(c["severity_score"] for c in cluster) / len(cluster)
        critical_cnt = sum(1 for c in cluster if c["severity"] in ("critical", "high"))
        if len(cluster) >= 2 or critical_cnt >= 1:
            hotspots.append(
                {
                    "cluster_id": f"HS-{len(hotspots) + 1:02d}",
                    "center_lat": round(avg_lat, 6),
                    "center_lng": round(avg_lng, 6),
                    "ward_zone": cluster[0]["ward_zone"],
                    "issue_count": len(cluster),
                    "critical_count": critical_cnt,
                    "avg_severity_score": round(avg_sev, 1),
                    "complaint_ids": [c["id"] for c in cluster],
                    "dominant_category": max(
                        set(c["category"] for c in cluster),
                        key=lambda cat: sum(1 for c in cluster if c["category"] == cat),
                    ),
                }
            )

    hotspots.sort(key=lambda h: (h["issue_count"], h["avg_severity_score"]), reverse=True)
    return hotspots
