# INFRAVISION — Smart Civic Infrastructure Reporting & Monitoring Platform

> **“Report it once, route it correctly, track it till resolved.”**

**Domain:** CivicTech / Smart Cities / AI + GIS

## Features & Modules
- **Citizen App (`Report Issue`)**: Photo upload/camera capture + 1-click sample civic photos, live AI bounding-box defect detection & severity estimation, automatic GPS & OpenStreetMap reverse-geocoded address, automatic Authority Routing, duplicate complaint detection, and unique Complaint ID generation (`CIVIC-2026-XXXXX`).
- **AI Module (`backend/ai_engine.py`)**: OpenCV multi-feature structural analyzer (+ optional YOLOv8 weights hook) generating bounding boxes, confidence scores, defect surface area %, edge/fracture density, and severity ratings (`Critical`, `High`, `Medium`, `Low`).
- **GIS Module (`backend/gis_engine.py`)**: OpenStreetMap Nominatim reverse geocoding with ward/zone fallback, spatial authority mapping matrix, Haversine duplicate detection, and hotspot clustering.
- **Map & Monitoring View**: Interactive OpenStreetMap dashboard with **Red** (High/Critical), **Orange** (Reported/In-Progress), and **Green** (Resolved & Verified) pins + hotspot cluster overlays.
- **Authority Dashboard**: Department scorecard, work queue filters, crew dispatch (`RECEIVED → ASSIGNED → IN PROGRESS`), and repair closure proof upload (`RESOLVED`).
- **Track & Verify**: End-to-end 5-stage lifecycle tracker (`RECEIVED → ASSIGNED → IN PROGRESS → RESOLVED → CITIZEN VERIFIED`), before/AI/after proof comparison, citizen verification & rating or dispute/reopen, and immutable audit trail.

## Tech Stack
- **Frontend:** React, Vite, Tailwind CSS, Leaflet (OpenStreetMap)
- **Backend:** Python FastAPI, Uvicorn
- **AI / Computer Vision:** OpenCV, NumPy, Pillow (+ YOLOv8 Ultralytics hook)
- **Database:** SQLite (zero-config local prototype) + PostgreSQL/PostGIS schema (`backend/postgis_schema.sql`)

## Local Setup
### 1. Backend
```bash
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```

Or on Windows PowerShell, run `./start.ps1` from the project root and open `http://localhost:5173`.
