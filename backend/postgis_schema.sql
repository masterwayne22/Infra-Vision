-- INFRAVISION: Production PostgreSQL + PostGIS Spatial Schema Reference
-- Used when deploying with PostgreSQL + PostGIS (DATABASE_URL=postgresql://...)
-- Local prototype runs identically via SQLite + Haversine spatial queries in database.py

CREATE EXTENSION IF NOT EXISTS postgis;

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
);

CREATE TABLE IF NOT EXISTS complaints (
    id TEXT PRIMARY KEY, -- e.g., CIVIC-2026-00125
    title TEXT NOT NULL,
    description TEXT,
    category TEXT NOT NULL, -- pothole, road_crack, water_leakage, garbage, streetlight, drainage
    ai_detected_category TEXT NOT NULL,
    ai_confidence REAL NOT NULL,
    severity TEXT NOT NULL, -- critical, high, medium, low
    severity_score INTEGER NOT NULL, -- 0 to 100
    ai_analysis_json TEXT NOT NULL, -- bounding boxes, damaged area %, edge density
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    geom GEOGRAPHY(Point, 4326),
    address TEXT NOT NULL,
    ward_zone TEXT NOT NULL,
    department_id TEXT REFERENCES departments(id),
    department_name TEXT NOT NULL,
    assigned_crew TEXT,
    status TEXT NOT NULL DEFAULT 'RECEIVED', -- RECEIVED, ASSIGNED, IN PROGRESS, RESOLVED, CITIZEN VERIFIED
    photo_url TEXT NOT NULL,
    annotated_photo_url TEXT,
    repair_proof_url TEXT,
    repair_notes TEXT,
    citizen_name TEXT DEFAULT 'Anonymous Citizen',
    citizen_phone TEXT,
    citizen_feedback TEXT,
    citizen_rating INTEGER,
    upvotes INTEGER DEFAULT 1,
    duplicate_of TEXT,
    sla_deadline TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_complaints_geom ON complaints USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints (status);

-- Example PostGIS Duplicate Detection Query (within 60 meters):
-- SELECT id, title, status, ST_Distance(geom, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography) AS meters
-- FROM complaints
-- WHERE ST_DWithin(geom, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, 60)
--   AND category = :category
--   AND status != 'CITIZEN VERIFIED';

CREATE TABLE IF NOT EXISTS audit_trail (
    id SERIAL PRIMARY KEY,
    complaint_id TEXT REFERENCES complaints(id) ON DELETE CASCADE,
    step_status TEXT NOT NULL,
    actor_role TEXT NOT NULL, -- Citizen, AI Engine, GIS Router, Authority, Field Crew
    actor_name TEXT NOT NULL,
    notes TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
