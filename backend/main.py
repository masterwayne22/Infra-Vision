import json
import os
import shutil
import uuid
from typing import Optional

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from ai_engine import CATEGORY_LABELS, analyze_civic_image
from database import UPLOAD_DIR, get_connection, init_db, next_complaint_id, utc_now_iso
from gis_engine import (
    compute_hotspots,
    determine_ward_zone,
    find_duplicate_complaints,
    map_authority,
    reverse_geocode_osm,
)
from seed import generate_sample_images, seed_initial_data

app = FastAPI(
    title="INFRAVISION API",
    description="Smart Civic Infrastructure Reporting and Monitoring Platform (AI + GIS)",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")


@app.on_event("startup")
def startup_event():
    init_db()
    seed_initial_data()


class StatusUpdateBody(BaseModel):
    status: str
    assigned_crew: Optional[str] = None
    actor_name: Optional[str] = "Municipal Control Officer"
    notes: Optional[str] = ""


class VerifyBody(BaseModel):
    verified: bool
    citizen_name: Optional[str] = "Citizen Reporter"
    feedback: Optional[str] = ""
    rating: Optional[int] = 5


def _serialize_complaint(row, include_audit: bool = False, conn=None) -> dict:
    item = dict(row)
    try:
        item["ai_analysis"] = json.loads(item.get("ai_analysis_json") or "{}")
    except Exception:
        item["ai_analysis"] = {}
    item.pop("ai_analysis_json", None)

    # Map pin color strictly matching Slide 10:
    # Green = Resolved and verified issues
    # Red = High-priority / critical open issues
    # Orange = Reported or in-progress issues
    if item["status"] in ("RESOLVED", "CITIZEN VERIFIED"):
        item["map_color"] = "green"
    elif item["severity"] in ("critical", "high"):
        item["map_color"] = "red"
    else:
        item["map_color"] = "orange"

    if include_audit and conn is not None:
        audit_rows = conn.execute(
            "SELECT * FROM audit_trail WHERE complaint_id = ? ORDER BY id ASC",
            (item["id"],),
        ).fetchall()
        item["audit_trail"] = [dict(a) for a in audit_rows]

    return item


@app.get("/api/health")
def health_check():
    return {
        "status": "online",
        "platform": "INFRAVISION",
        "tagline": "Report it once, route it correctly, track it till resolved.",
    }


@app.get("/api/samples")
def list_samples():
    generate_sample_images()
    return [
        {
            "key": "pothole_critical",
            "label": "Severe Road Pothole",
            "category": "pothole",
            "image_url": "/uploads/samples/sample_pothole_critical.jpg",
            "default_title": "Deep Pothole Damaging Road Lane",
            "lat": 23.2348,
            "lng": 77.4362,
        },
        {
            "key": "road_crack",
            "label": "Asphalt Pavement Crack",
            "category": "road_crack",
            "image_url": "/uploads/samples/sample_road_crack.jpg",
            "default_title": "Branching Asphalt Crack Spreading Across Road",
            "lat": 23.2180,
            "lng": 77.4325,
        },
        {
            "key": "water_leakage",
            "label": "Water Main Leakage",
            "category": "water_leakage",
            "image_url": "/uploads/samples/sample_water_leak.jpg",
            "default_title": "Burst Pipeline Flooding Carriageway",
            "lat": 23.2412,
            "lng": 77.4055,
        },
        {
            "key": "garbage",
            "label": "Garbage Accumulation",
            "category": "garbage",
            "image_url": "/uploads/samples/sample_garbage.jpg",
            "default_title": "Uncollected Garbage Pile Blocking Footpath",
            "lat": 23.2360,
            "lng": 77.4720,
        },
    ]


@app.post("/api/analyze-preview")
async def analyze_preview(
    file: Optional[UploadFile] = File(None),
    sample_key: Optional[str] = Form(None),
    category_hint: Optional[str] = Form(None),
    latitude: float = Form(23.2332),
    longitude: float = Form(77.4343),
):
    """Run live AI + GIS preview before complaint submission."""
    if file is not None:
        ext = os.path.splitext(file.filename or "photo.jpg")[1] or ".jpg"
        temp_name = f"preview_{uuid.uuid4().hex[:10]}{ext}"
        temp_path = os.path.join(UPLOAD_DIR, temp_name)
        with open(temp_path, "wb") as out:
            shutil.copyfileobj(file.file, out)
        photo_url = f"/uploads/{temp_name}"
        filename_hint = file.filename
    elif sample_key:
        samples = generate_sample_images()
        if sample_key not in samples:
            raise HTTPException(status_code=400, detail="Unknown sample_key")
        temp_path = samples[sample_key]
        photo_url = f"/uploads/samples/{os.path.basename(temp_path)}"
        filename_hint = sample_key
    else:
        raise HTTPException(status_code=400, detail="Either file or sample_key is required.")

    ai_result = analyze_civic_image(temp_path, user_hint=category_hint, filename_hint=filename_hint)
    ward_zone = determine_ward_zone(latitude, longitude)
    address = await reverse_geocode_osm(latitude, longitude)
    authority = map_authority(ai_result["detected_category"], ai_result["severity"], ward_zone)
    duplicates = find_duplicate_complaints(latitude, longitude, ai_result["detected_category"])

    return {
        "photo_url": photo_url,
        "ai": ai_result,
        "gis": {
            "latitude": latitude,
            "longitude": longitude,
            "address": address,
            "ward_zone": ward_zone,
        },
        "authority": authority,
        "nearby_duplicates": duplicates,
    }


@app.get("/api/gis/reverse")
async def gis_reverse(lat: float = Query(...), lng: float = Query(...), category: str = Query("pothole"), severity: str = Query("high")):
    ward_zone = determine_ward_zone(lat, lng)
    address = await reverse_geocode_osm(lat, lng)
    authority = map_authority(category, severity, ward_zone)
    duplicates = find_duplicate_complaints(lat, lng, category)
    return {
        "latitude": lat,
        "longitude": lng,
        "address": address,
        "ward_zone": ward_zone,
        "authority": authority,
        "nearby_duplicates": duplicates,
    }


@app.post("/api/complaints")
async def create_complaint(
    title: str = Form(...),
    description: str = Form(""),
    category_override: Optional[str] = Form(None),
    latitude: float = Form(...),
    longitude: float = Form(...),
    address_override: Optional[str] = Form(None),
    citizen_name: str = Form("Citizen Reporter"),
    citizen_phone: str = Form(""),
    sample_key: Optional[str] = Form(None),
    existing_photo_url: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None),
):
    if file is not None:
        ext = os.path.splitext(file.filename or "issue.jpg")[1] or ".jpg"
        saved_name = f"issue_{uuid.uuid4().hex[:12]}{ext}"
        saved_path = os.path.join(UPLOAD_DIR, saved_name)
        with open(saved_path, "wb") as out:
            shutil.copyfileobj(file.file, out)
        photo_url = f"/uploads/{saved_name}"
        filename_hint = file.filename
    elif existing_photo_url and existing_photo_url.startswith("/uploads/"):
        rel = existing_photo_url.replace("/uploads/", "", 1)
        saved_path = os.path.join(UPLOAD_DIR, rel)
        if not os.path.exists(saved_path):
            raise HTTPException(status_code=400, detail="Referenced photo not found.")
        photo_url = existing_photo_url
        filename_hint = existing_photo_url
    elif sample_key:
        samples = generate_sample_images()
        if sample_key not in samples:
            raise HTTPException(status_code=400, detail="Invalid sample_key.")
        saved_path = samples[sample_key]
        photo_url = f"/uploads/samples/{os.path.basename(saved_path)}"
        filename_hint = sample_key
    else:
        raise HTTPException(status_code=400, detail="Photo evidence is required.")

    ai_result = analyze_civic_image(saved_path, user_hint=category_override, filename_hint=filename_hint)
    final_category = category_override if category_override in CATEGORY_LABELS else ai_result["detected_category"]

    ward_zone = determine_ward_zone(latitude, longitude)
    address = address_override.strip() if address_override and address_override.strip() else await reverse_geocode_osm(latitude, longitude)
    authority = map_authority(final_category, ai_result["severity"], ward_zone)
    duplicates = find_duplicate_complaints(latitude, longitude, final_category)
    duplicate_of = duplicates[0]["id"] if duplicates else None

    conn = get_connection()
    complaint_id = next_complaint_id(conn)
    now = utc_now_iso()

    conn.execute(
        """
        INSERT INTO complaints (
            id, title, description, category, ai_detected_category, ai_confidence,
            severity, severity_score, ai_analysis_json, latitude, longitude,
            address, ward_zone, department_id, department_name, assigned_crew,
            status, photo_url, annotated_photo_url, citizen_name, citizen_phone,
            upvotes, duplicate_of, sla_deadline, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            complaint_id,
            title.strip(),
            description.strip(),
            final_category,
            ai_result["detected_category"],
            ai_result["confidence"],
            ai_result["severity"],
            ai_result["severity_score"],
            json.dumps(ai_result),
            latitude,
            longitude,
            address,
            ward_zone,
            authority["department_id"],
            authority["department_name"],
            authority["assigned_crew"],
            "RECEIVED",
            photo_url,
            ai_result["annotated_photo_url"],
            citizen_name.strip() or "Citizen Reporter",
            citizen_phone.strip(),
            1,
            duplicate_of,
            authority["sla_deadline"],
            now,
            now,
        ),
    )

    conn.execute(
        """
        INSERT INTO audit_trail (complaint_id, step_status, actor_role, actor_name, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            complaint_id,
            "RECEIVED",
            "Citizen",
            citizen_name.strip() or "Citizen Reporter",
            f"Submitted photo evidence and GPS ({latitude:.5f}, {longitude:.5f}) at {address}.",
            now,
        ),
    )

    dup_note = f" Note: Nearby existing ticket {duplicate_of} flagged for field crew consolidation." if duplicate_of else ""
    conn.execute(
        """
        INSERT INTO audit_trail (complaint_id, step_status, actor_role, actor_name, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            complaint_id,
            "AI + GIS ROUTED",
            "AI & GIS Engine",
            "InfraVision Core",
            f"AI classified as {ai_result['category_label']} ({int(ai_result['confidence'] * 100)}% conf, {ai_result['severity'].upper()}). "
            f"GIS routed to {authority['department_name']} ({ward_zone}).{dup_note}",
            now,
        ),
    )

    conn.commit()
    row = conn.execute("SELECT * FROM complaints WHERE id = ?", (complaint_id,)).fetchone()
    result = _serialize_complaint(row, include_audit=True, conn=conn)
    conn.close()
    return result


@app.get("/api/complaints")
def list_complaints(
    status: Optional[str] = Query(None),
    severity: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    department_id: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
):
    conn = get_connection()
    query = "SELECT * FROM complaints WHERE 1=1"
    params = []
    if status and status != "ALL":
        query += " AND status = ?"
        params.append(status)
    if severity and severity != "ALL":
        query += " AND severity = ?"
        params.append(severity)
    if category and category != "ALL":
        query += " AND category = ?"
        params.append(category)
    if department_id and department_id != "ALL":
        query += " AND department_id = ?"
        params.append(department_id)
    if search:
        query += " AND (id LIKE ? OR title LIKE ? OR address LIKE ? OR department_name LIKE ?)"
        like = f"%{search}%"
        params.extend([like, like, like, like])

    query += " ORDER BY created_at DESC"
    rows = conn.execute(query, params).fetchall()
    items = [_serialize_complaint(r, include_audit=True, conn=conn) for r in rows]
    conn.close()
    return items


@app.get("/api/complaints/{complaint_id}")
def get_complaint(complaint_id: str):
    conn = get_connection()
    row = conn.execute("SELECT * FROM complaints WHERE id = ?", (complaint_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail=f"Complaint {complaint_id} not found.")
    result = _serialize_complaint(row, include_audit=True, conn=conn)
    conn.close()
    return result


@app.post("/api/complaints/{complaint_id}/upvote")
def upvote_complaint(complaint_id: str):
    conn = get_connection()
    row = conn.execute("SELECT * FROM complaints WHERE id = ?", (complaint_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Complaint not found.")
    new_votes = (row["upvotes"] or 1) + 1
    conn.execute("UPDATE complaints SET upvotes = ?, updated_at = ? WHERE id = ?", (new_votes, utc_now_iso(), complaint_id))
    conn.commit()
    updated = conn.execute("SELECT * FROM complaints WHERE id = ?", (complaint_id,)).fetchone()
    res = _serialize_complaint(updated, include_audit=True, conn=conn)
    conn.close()
    return res


@app.patch("/api/complaints/{complaint_id}/status")
def update_complaint_status(complaint_id: str, body: StatusUpdateBody):
    allowed = ["RECEIVED", "ASSIGNED", "IN PROGRESS", "RESOLVED"]
    if body.status not in allowed:
        raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of {allowed}")

    conn = get_connection()
    row = conn.execute("SELECT * FROM complaints WHERE id = ?", (complaint_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Complaint not found.")

    now = utc_now_iso()
    crew = body.assigned_crew or row["assigned_crew"]
    conn.execute(
        "UPDATE complaints SET status = ?, assigned_crew = ?, updated_at = ? WHERE id = ?",
        (body.status, crew, now, complaint_id),
    )
    conn.execute(
        """
        INSERT INTO audit_trail (complaint_id, step_status, actor_role, actor_name, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            complaint_id,
            body.status,
            "Authority",
            body.actor_name or "Municipal Control Officer",
            body.notes or f"Status updated to {body.status} (Crew: {crew}).",
            now,
        ),
    )
    conn.commit()
    updated = conn.execute("SELECT * FROM complaints WHERE id = ?", (complaint_id,)).fetchone()
    res = _serialize_complaint(updated, include_audit=True, conn=conn)
    conn.close()
    return res


@app.post("/api/complaints/{complaint_id}/repair-proof")
async def upload_repair_proof(
    complaint_id: str,
    repair_notes: str = Form("Repair work completed and verified by field supervisor."),
    actor_name: str = Form("Field Engineering Unit"),
    use_sample_proof: bool = Form(False),
    file: Optional[UploadFile] = File(None),
):
    conn = get_connection()
    row = conn.execute("SELECT * FROM complaints WHERE id = ?", (complaint_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Complaint not found.")

    if file is not None:
        ext = os.path.splitext(file.filename or "proof.jpg")[1] or ".jpg"
        proof_name = f"proof_{complaint_id}_{uuid.uuid4().hex[:8]}{ext}"
        proof_path = os.path.join(UPLOAD_DIR, "proofs", proof_name)
        with open(proof_path, "wb") as out:
            shutil.copyfileobj(file.file, out)
        proof_url = f"/uploads/proofs/{proof_name}"
    elif use_sample_proof:
        samples = generate_sample_images()
        sample_key = "proof_clean" if row["category"] == "garbage" else "proof_road"
        proof_url = f"/uploads/proofs/{os.path.basename(samples[sample_key])}"
    else:
        conn.close()
        raise HTTPException(status_code=400, detail="Provide a repair proof image or select sample proof.")

    now = utc_now_iso()
    conn.execute(
        """
        UPDATE complaints
        SET status = 'RESOLVED', repair_proof_url = ?, repair_notes = ?, updated_at = ?
        WHERE id = ?
        """,
        (proof_url, repair_notes.strip(), now, complaint_id),
    )
    conn.execute(
        """
        INSERT INTO audit_trail (complaint_id, step_status, actor_role, actor_name, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            complaint_id,
            "RESOLVED",
            "Field Crew",
            actor_name.strip(),
            f"Uploaded repair closure proof: {repair_notes.strip()}",
            now,
        ),
    )
    conn.commit()
    updated = conn.execute("SELECT * FROM complaints WHERE id = ?", (complaint_id,)).fetchone()
    res = _serialize_complaint(updated, include_audit=True, conn=conn)
    conn.close()
    return res


@app.post("/api/complaints/{complaint_id}/verify")
def citizen_verify_resolution(complaint_id: str, body: VerifyBody):
    conn = get_connection()
    row = conn.execute("SELECT * FROM complaints WHERE id = ?", (complaint_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Complaint not found.")

    now = utc_now_iso()
    if body.verified:
        new_status = "CITIZEN VERIFIED"
        note = body.feedback.strip() or f"Citizen verified repair quality ({body.rating}/5 stars) and closed ticket."
        conn.execute(
            """
            UPDATE complaints
            SET status = ?, citizen_feedback = ?, citizen_rating = ?, updated_at = ?
            WHERE id = ?
            """,
            (new_status, note, body.rating, now, complaint_id),
        )
    else:
        new_status = "IN PROGRESS"
        note = f"Citizen disputed resolution & reopened ticket: {body.feedback.strip() or 'Issue not fully fixed on site.'}"
        conn.execute(
            """
            UPDATE complaints
            SET status = ?, citizen_feedback = ?, updated_at = ?
            WHERE id = ?
            """,
            (new_status, note, now, complaint_id),
        )

    conn.execute(
        """
        INSERT INTO audit_trail (complaint_id, step_status, actor_role, actor_name, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            complaint_id,
            new_status,
            "Citizen",
            body.citizen_name or row["citizen_name"] or "Citizen Reporter",
            note,
            now,
        ),
    )
    conn.commit()
    updated = conn.execute("SELECT * FROM complaints WHERE id = ?", (complaint_id,)).fetchone()
    res = _serialize_complaint(updated, include_audit=True, conn=conn)
    conn.close()
    return res


@app.get("/api/analytics")
def get_analytics():
    conn = get_connection()
    rows = [dict(r) for r in conn.execute("SELECT * FROM complaints").fetchall()]
    depts = [dict(d) for d in conn.execute("SELECT * FROM departments").fetchall()]
    conn.close()

    total = len(rows)
    by_status = {}
    by_category = {}
    by_severity = {}
    for r in rows:
        by_status[r["status"]] = by_status.get(r["status"], 0) + 1
        by_category[r["category"]] = by_category.get(r["category"], 0) + 1
        by_severity[r["severity"]] = by_severity.get(r["severity"], 0) + 1

    dept_stats = []
    for d in depts:
        d_rows = [r for r in rows if r["department_id"] == d["id"]]
        resolved = sum(1 for r in d_rows if r["status"] in ("RESOLVED", "CITIZEN VERIFIED"))
        verified = sum(1 for r in d_rows if r["status"] == "CITIZEN VERIFIED")
        dept_stats.append(
            {
                "id": d["id"],
                "name": d["name"],
                "short_code": d["short_code"],
                "head_officer": d["head_officer"],
                "total_assigned": len(d_rows),
                "open_count": len(d_rows) - resolved,
                "resolved_count": resolved,
                "verified_count": verified,
                "resolution_rate_pct": round((resolved / len(d_rows)) * 100, 1) if d_rows else 100.0,
            }
        )

    hotspots = compute_hotspots()
    return {
        "total_complaints": total,
        "critical_open": sum(1 for r in rows if r["severity"] in ("critical", "high") and r["status"] not in ("RESOLVED", "CITIZEN VERIFIED")),
        "in_progress_count": sum(1 for r in rows if r["status"] in ("RECEIVED", "ASSIGNED", "IN PROGRESS")),
        "resolved_or_verified": sum(1 for r in rows if r["status"] in ("RESOLVED", "CITIZEN VERIFIED")),
        "citizen_verified_count": by_status.get("CITIZEN VERIFIED", 0),
        "by_status": by_status,
        "by_category": by_category,
        "by_severity": by_severity,
        "departments": dept_stats,
        "hotspots": hotspots,
    }


@app.get("/api/departments")
def list_departments():
    conn = get_connection()
    rows = [dict(r) for r in conn.execute("SELECT * FROM departments").fetchall()]
    conn.close()
    return rows
