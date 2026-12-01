import os
import sqlite3
from datetime import datetime, timezone

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "infravision.db")
UPLOAD_DIR = os.path.join(BASE_DIR, "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(os.path.join(UPLOAD_DIR, "samples"), exist_ok=True)
os.makedirs(os.path.join(UPLOAD_DIR, "annotated"), exist_ok=True)
os.makedirs(os.path.join(UPLOAD_DIR, "proofs"), exist_ok=True)


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def init_db() -> None:
    conn = get_connection()
    cur = conn.cursor()

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS departments (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            short_code TEXT NOT NULL,
            categories TEXT NOT NULL,
            head_officer TEXT NOT NULL,
            contact_email TEXT NOT NULL,
            sla_critical_hours INTEGER DEFAULT 12,
            sla_high_hours INTEGER DEFAULT 24,
            sla_medium_hours INTEGER DEFAULT 48,
            sla_low_hours INTEGER DEFAULT 72
        )
        """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS complaints (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            description TEXT,
            category TEXT NOT NULL,
            ai_detected_category TEXT NOT NULL,
            ai_confidence REAL NOT NULL,
            severity TEXT NOT NULL,
            severity_score INTEGER NOT NULL,
            ai_analysis_json TEXT NOT NULL,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            address TEXT NOT NULL,
            ward_zone TEXT NOT NULL,
            department_id TEXT,
            department_name TEXT NOT NULL,
            assigned_crew TEXT,
            status TEXT NOT NULL DEFAULT 'RECEIVED',
            photo_url TEXT NOT NULL,
            annotated_photo_url TEXT,
            repair_proof_url TEXT,
            repair_notes TEXT,
            citizen_name TEXT DEFAULT 'Citizen Reporter',
            citizen_phone TEXT,
            citizen_feedback TEXT,
            citizen_rating INTEGER,
            upvotes INTEGER DEFAULT 1,
            duplicate_of TEXT,
            sla_deadline TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (department_id) REFERENCES departments(id)
        )
        """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS audit_trail (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            complaint_id TEXT NOT NULL,
            step_status TEXT NOT NULL,
            actor_role TEXT NOT NULL,
            actor_name TEXT NOT NULL,
            notes TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE
        )
        """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS complaint_seq (
            year INTEGER PRIMARY KEY,
            last_num INTEGER NOT NULL
        )
        """
    )

    # Seed departments if empty
    existing_depts = cur.execute("SELECT COUNT(*) FROM departments").fetchone()[0]
    if existing_depts == 0:
        departments = [
            (
                "DEPT-PWD",
                "Public Works Department (PWD) - Roads & Bridges",
                "PWD-ROADS",
                "pothole,road_crack,sidewalk",
                "Er. Rajesh Verma",
                "roads.pwd@infravision.gov",
                12,
                24,
                48,
                72,
            ),
            (
                "DEPT-WATER",
                "Municipal Water & Sewerage Board",
                "WATER-SEW",
                "water_leakage,drainage",
                "Er. Meera Nair",
                "waterboard@infravision.gov",
                8,
                18,
                36,
                60,
            ),
            (
                "DEPT-SWM",
                "Solid Waste & Sanitation Department",
                "SWM-CLEAN",
                "garbage",
                "Dr. Ananya Sharma",
                "sanitation@infravision.gov",
                12,
                24,
                36,
                48,
            ),
            (
                "DEPT-ELEC",
                "City Electrical & Streetlight Wing",
                "ELEC-GRID",
                "streetlight",
                "Er. Vikram Rathore",
                "electrical@infravision.gov",
                10,
                24,
                48,
                72,
            ),
        ]
        cur.executemany(
            """
            INSERT INTO departments (
                id, name, short_code, categories, head_officer, contact_email,
                sla_critical_hours, sla_high_hours, sla_medium_hours, sla_low_hours
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            departments,
        )

    seq_row = cur.execute("SELECT last_num FROM complaint_seq WHERE year = 2026").fetchone()
    if not seq_row:
        cur.execute("INSERT INTO complaint_seq (year, last_num) VALUES (2026, 124)")

    conn.commit()
    conn.close()


def next_complaint_id(conn: sqlite3.Connection) -> str:
    year = 2026
    cur = conn.cursor()
    row = cur.execute("SELECT last_num FROM complaint_seq WHERE year = ?", (year,)).fetchone()
    next_num = (row["last_num"] + 1) if row else 125
    cur.execute(
        "INSERT OR REPLACE INTO complaint_seq (year, last_num) VALUES (?, ?)",
        (year, next_num),
    )
    return f"CIVIC-{year}-{next_num:05d}"
