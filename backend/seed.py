import json
import os
from datetime import datetime, timedelta, timezone

import cv2
import numpy as np

from ai_engine import analyze_civic_image
from database import UPLOAD_DIR, get_connection, init_db
from gis_engine import determine_ward_zone, map_authority


def _draw_asphalt_base(w=720, h=480, seed=42):
    rng = np.random.default_rng(seed)
    base = np.full((h, w, 3), (82, 84, 88), dtype=np.uint8)
    noise = rng.integers(-18, 19, size=(h, w, 3), dtype=np.int16)
    img = np.clip(base.astype(np.int16) + noise, 0, 255).astype(np.uint8)
    # Subtle lane lines
    cv2.line(img, (0, int(h * 0.16)), (w, int(h * 0.14)), (210, 210, 200), 5)
    cv2.line(img, (0, int(h * 0.88)), (w, int(h * 0.86)), (185, 170, 75), 4)
    return img


def generate_sample_images() -> dict:
    """Generate realistic sample civic-issue & repair-proof images via OpenCV."""
    samples_dir = os.path.join(UPLOAD_DIR, "samples")
    proofs_dir = os.path.join(UPLOAD_DIR, "proofs")
    os.makedirs(samples_dir, exist_ok=True)
    os.makedirs(proofs_dir, exist_ok=True)

    paths = {}

    # 1. Severe Pothole
    p1 = os.path.join(samples_dir, "sample_pothole_critical.jpg")
    if not os.path.exists(p1):
        img = _draw_asphalt_base(seed=101)
        cv2.ellipse(img, (370, 255), (145, 92), 12, 0, 360, (44, 42, 40), -1)
        cv2.ellipse(img, (378, 265), (112, 66), 12, 0, 360, (24, 24, 26), -1)
        cv2.ellipse(img, (365, 255), (148, 95), 12, 0, 360, (130, 125, 118), 4)
        # Cracks radiating out
        for pts in [
            [(225, 240), (160, 210), (115, 225)],
            [(510, 270), (585, 295), (645, 280)],
            [(360, 165), (340, 115), (355, 80)],
        ]:
            cv2.polylines(img, [np.array(pts)], False, (28, 28, 30), 3)
        cv2.imwrite(p1, img)
    paths["pothole_critical"] = p1

    # 2. Medium Pothole
    p2 = os.path.join(samples_dir, "sample_pothole_medium.jpg")
    if not os.path.exists(p2):
        img = _draw_asphalt_base(seed=202)
        cv2.ellipse(img, (340, 260), (78, 48), -8, 0, 360, (40, 40, 44), -1)
        cv2.ellipse(img, (344, 264), (54, 30), -8, 0, 360, (22, 23, 25), -1)
        cv2.imwrite(p2, img)
    paths["pothole_medium"] = p2

    # 3. Road Crack
    p3 = os.path.join(samples_dir, "sample_road_crack.jpg")
    if not os.path.exists(p3):
        img = _draw_asphalt_base(seed=303)
        crack1 = np.array([[90, 290], [180, 255], [275, 275], [380, 220], [490, 245], [610, 195]])
        crack2 = np.array([[275, 275], [310, 345], [375, 390]])
        crack3 = np.array([[380, 220], [410, 150], [460, 115]])
        cv2.polylines(img, [crack1], False, (24, 24, 26), 5)
        cv2.polylines(img, [crack2], False, (28, 28, 30), 4)
        cv2.polylines(img, [crack3], False, (28, 28, 30), 3)
        cv2.imwrite(p3, img)
    paths["road_crack"] = p3

    # 4. Water Leakage
    p4 = os.path.join(samples_dir, "sample_water_leak.jpg")
    if not os.path.exists(p4):
        img = _draw_asphalt_base(seed=404)
        # Water puddle with blue/cyan reflection
        cv2.ellipse(img, (365, 280), (195, 95), 5, 0, 360, (165, 115, 45), -1)
        cv2.ellipse(img, (350, 272), (145, 65), 5, 0, 360, (195, 145, 65), -1)
        cv2.ellipse(img, (320, 260), (65, 22), 5, 0, 360, (235, 205, 155), -1)
        # Broken pipe edge
        cv2.rectangle(img, (120, 220), (190, 255), (140, 145, 150), -1)
        cv2.circle(img, (190, 238), 16, (215, 175, 95), -1)
        cv2.imwrite(p4, img)
    paths["water_leakage"] = p4

    # 5. Garbage Accumulation
    p5 = os.path.join(samples_dir, "sample_garbage.jpg")
    if not os.path.exists(p5):
        img = _draw_asphalt_base(seed=505)
        # Curb & garbage bags with vibrant colors
        cv2.rectangle(img, (0, 350), (720, 480), (115, 112, 108), -1)
        bags = [
            ((250, 290), (65, 50), (35, 35, 40)),
            ((340, 280), (72, 55), (45, 145, 225)),
            ((430, 300), (60, 45), (50, 165, 65)),
            ((305, 235), (58, 44), (35, 185, 235)),
            ((395, 248), (52, 40), (45, 65, 205)),
        ]
        for center, axes, color in bags:
            cv2.ellipse(img, center, axes, 0, 0, 360, color, -1)
            cv2.ellipse(img, center, axes, 0, 0, 360, (25, 25, 25), 2)
        cv2.imwrite(p5, img)
    paths["garbage"] = p5

    # 6. Streetlight Outage
    p6 = os.path.join(samples_dir, "sample_streetlight.jpg")
    if not os.path.exists(p6):
        img = np.full((480, 720, 3), (20, 24, 34), dtype=np.uint8)
        cv2.rectangle(img, (0, 340), (720, 480), (32, 35, 44), -1)
        # Pole
        cv2.rectangle(img, (345, 90), (362, 370), (75, 82, 92), -1)
        cv2.rectangle(img, (355, 90), (435, 104), (75, 82, 92), -1)
        # Dead lamp fixture
        cv2.ellipse(img, (430, 112), (24, 12), 0, 0, 360, (55, 58, 64), -1)
        cv2.putText(img, "LAMP OFF", (385, 152), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (140, 145, 160), 1)
        cv2.imwrite(p6, img)
    paths["streetlight"] = p6

    # 7. Repaired Asphalt Proof
    proof_road = os.path.join(proofs_dir, "proof_repaired_road.jpg")
    if not os.path.exists(proof_road):
        img = _draw_asphalt_base(seed=707)
        # Fresh dark asphalt patch neatly sealed
        cv2.rectangle(img, (210, 165), (510, 335), (56, 58, 62), -1)
        cv2.rectangle(img, (210, 165), (510, 335), (38, 40, 44), 3)
        cv2.putText(img, "REPAIR COMPLETED - FRESH ASPHALT SEAL", (155, 420), cv2.FONT_HERSHEY_SIMPLEX, 0.62, (110, 235, 140), 2)
        cv2.imwrite(proof_road, img)
    paths["proof_road"] = proof_road

    # 8. Repaired Sanitation Proof
    proof_clean = os.path.join(proofs_dir, "proof_cleaned_site.jpg")
    if not os.path.exists(proof_clean):
        img = _draw_asphalt_base(seed=808)
        cv2.rectangle(img, (0, 350), (720, 480), (132, 130, 126), -1)
        cv2.putText(img, "SITE CLEARED & SANITIZED", (210, 420), cv2.FONT_HERSHEY_SIMPLEX, 0.72, (110, 235, 140), 2)
        cv2.imwrite(proof_clean, img)
    paths["proof_clean"] = proof_clean

    return paths


def seed_initial_data() -> None:
    init_db()
    sample_paths = generate_sample_images()
    conn = get_connection()
    count = conn.execute("SELECT COUNT(*) FROM complaints").fetchone()[0]
    if count > 0:
        conn.close()
        return

    now = datetime.now(timezone.utc)
    seed_records = [
        {
            "id": "CIVIC-2026-00118",
            "title": "Deep Pothole Crater at DB Mall Junction",
            "description": "Large crater right before pedestrian crossing causing sudden braking and two-wheeler skids.",
            "category": "pothole",
            "sample_key": "pothole_critical",
            "lat": 23.2335,
            "lng": 77.4342,
            "address": "DB City Mall Road, MP Nagar Zone 1, Bhopal",
            "status": "IN PROGRESS",
            "citizen_name": "Vishakha Ojha",
            "upvotes": 14,
            "hours_ago": 18,
            "repair_proof": None,
            "repair_notes": None,
        },
        {
            "id": "CIVIC-2026-00119",
            "title": "Main Water Pipe Burst Near New Market",
            "description": "Continuous clean water gushing out onto carriage lane; road flooding.",
            "category": "water_leakage",
            "sample_key": "water_leakage",
            "lat": 23.2389,
            "lng": 77.4015,
            "address": "TT Nagar Main Rd, New Market, Bhopal",
            "status": "ASSIGNED",
            "citizen_name": "Utsav Mishra",
            "upvotes": 9,
            "hours_ago": 11,
            "repair_proof": None,
            "repair_notes": None,
        },
        {
            "id": "CIVIC-2026-00120",
            "title": "Severe Pothole Cluster at Habibganj / MP Nagar Link",
            "description": "Multiple deep potholes inside the eastbound lane near Zone 1 crossing.",
            "category": "pothole",
            "sample_key": "pothole_critical",
            "lat": 23.2320,
            "lng": 77.4352,
            "address": "MP Nagar Zone 1 Link Rd, Near DB Mall, Bhopal",
            "status": "RECEIVED",
            "citizen_name": "Krishiv Sarva",
            "upvotes": 21,
            "hours_ago": 4,
            "repair_proof": None,
            "repair_notes": None,
        },
        {
            "id": "CIVIC-2026-00121",
            "title": "Garbage Overflow Behind Board Office Square",
            "description": "Uncollected waste spilling onto service road creating foul odor.",
            "category": "garbage",
            "sample_key": "garbage",
            "lat": 23.2312,
            "lng": 77.4310,
            "address": "Board Office Square Service Lane, Bhopal",
            "status": "CITIZEN VERIFIED",
            "citizen_name": "Kalindi Deshmukh",
            "upvotes": 7,
            "hours_ago": 52,
            "repair_proof": "/uploads/proofs/proof_cleaned_site.jpg",
            "repair_notes": "Site cleared, waste transported to transfer station and disinfected.",
            "citizen_feedback": "Verified in person — area is completely clean now.",
            "citizen_rating": 5,
        },
        {
            "id": "CIVIC-2026-00122",
            "title": "Longitudinal Asphalt Crack at Arera Colony E-4",
            "description": "Surface fracture widening after recent rains.",
            "category": "road_crack",
            "sample_key": "road_crack",
            "lat": 23.2145,
            "lng": 77.4292,
            "address": "10 No. Market Link Road, Arera Colony, Bhopal",
            "status": "RESOLVED",
            "citizen_name": "Kushagra Tewari",
            "upvotes": 5,
            "hours_ago": 30,
            "repair_proof": "/uploads/proofs/proof_repaired_road.jpg",
            "repair_notes": "Bitumen crack-sealing and cold-mix resurfacing completed. Pending citizen verification.",
        },
        {
            "id": "CIVIC-2026-00123",
            "title": "Streetlight Outage on VIP Lakefront Stretch",
            "description": "Three consecutive poles dark near Upper Lake curve.",
            "category": "streetlight",
            "sample_key": "streetlight",
            "lat": 23.2582,
            "lng": 77.3985,
            "address": "VIP Road, Upper Lakefront, Bhopal",
            "status": "IN PROGRESS",
            "citizen_name": "Ayush Singh",
            "upvotes": 11,
            "hours_ago": 15,
            "repair_proof": None,
            "repair_notes": None,
        },
        {
            "id": "CIVIC-2026-00124",
            "title": "Sunken Pothole Near Kolar Guest House",
            "description": "Medium-depth road depression slowing down morning bus traffic.",
            "category": "pothole",
            "sample_key": "pothole_medium",
            "lat": 23.1825,
            "lng": 77.4184,
            "address": "Kolar Main Road, Near Sarvdharm Sector, Bhopal",
            "status": "CITIZEN VERIFIED",
            "citizen_name": "Ananya Verma",
            "upvotes": 6,
            "hours_ago": 65,
            "repair_proof": "/uploads/proofs/proof_repaired_road.jpg",
            "repair_notes": "Compacted base aggregate and hot-mix asphalt patch applied.",
            "citizen_feedback": "Smooth road surface restored. Thank you PWD team!",
            "citizen_rating": 5,
        },
    ]

    cur = conn.cursor()
    for rec in seed_records:
        src_path = sample_paths[rec["sample_key"]]
        photo_url = f"/uploads/samples/{os.path.basename(src_path)}"
        ai = analyze_civic_image(src_path, user_hint=rec["category"])
        ward_zone = determine_ward_zone(rec["lat"], rec["lng"])
        auth = map_authority(rec["category"], ai["severity"], ward_zone)
        created_at = (now - timedelta(hours=rec["hours_ago"])).isoformat()
        updated_at = (now - timedelta(hours=max(1, rec["hours_ago"] - 3))).isoformat()

        cur.execute(
            """
            INSERT INTO complaints (
                id, title, description, category, ai_detected_category, ai_confidence,
                severity, severity_score, ai_analysis_json, latitude, longitude,
                address, ward_zone, department_id, department_name, assigned_crew,
                status, photo_url, annotated_photo_url, repair_proof_url, repair_notes,
                citizen_name, citizen_feedback, citizen_rating, upvotes,
                sla_deadline, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                rec["id"],
                rec["title"],
                rec["description"],
                rec["category"],
                ai["detected_category"],
                ai["confidence"],
                ai["severity"],
                ai["severity_score"],
                json.dumps(ai),
                rec["lat"],
                rec["lng"],
                rec["address"],
                ward_zone,
                auth["department_id"],
                auth["department_name"],
                auth["assigned_crew"],
                rec["status"],
                photo_url,
                ai["annotated_photo_url"],
                rec.get("repair_proof"),
                rec.get("repair_notes"),
                rec["citizen_name"],
                rec.get("citizen_feedback"),
                rec.get("citizen_rating"),
                rec["upvotes"],
                auth["sla_deadline"],
                created_at,
                updated_at,
            ),
        )

        # Build realistic audit trail up to current status
        steps = [
            ("RECEIVED", "Citizen", rec["citizen_name"], f"Submitted photo + GPS coordinates ({rec['lat']:.4f}, {rec['lng']:.4f})."),
            ("AI + GIS ROUTED", "AI & GIS Engine", "InfraVision Core", f"Detected {ai['category_label']} ({int(ai['confidence']*100)}% conf, {ai['severity'].upper()}). Routed to {auth['department_name']}."),
        ]
        if rec["status"] in ("ASSIGNED", "IN PROGRESS", "RESOLVED", "CITIZEN VERIFIED"):
            steps.append(("ASSIGNED", "Authority", auth["head_officer"], f"Assigned to {auth['assigned_crew']}."))
        if rec["status"] in ("IN PROGRESS", "RESOLVED", "CITIZEN VERIFIED"):
            steps.append(("IN PROGRESS", "Field Crew", auth["assigned_crew"], "Crew arrived on site and commenced repair work."))
        if rec["status"] in ("RESOLVED", "CITIZEN VERIFIED"):
            steps.append(("RESOLVED", "Field Crew", auth["assigned_crew"], rec.get("repair_notes") or "Repair completed with closure photo proof."))
        if rec["status"] == "CITIZEN VERIFIED":
            steps.append(("CITIZEN VERIFIED", "Citizen", rec["citizen_name"], rec.get("citizen_feedback") or "Citizen verified repair and closed complaint."))

        for idx, (st, role, actor, note) in enumerate(steps):
            step_time = (now - timedelta(hours=max(0, rec["hours_ago"] - idx * 2))).isoformat()
            cur.execute(
                """
                INSERT INTO audit_trail (complaint_id, step_status, actor_role, actor_name, notes, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (rec["id"], st, role, actor, note, step_time),
            )

    cur.execute("INSERT OR REPLACE INTO complaint_seq (year, last_num) VALUES (2026, 124)")
    conn.commit()
    conn.close()
