$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting INFRAVISION FastAPI Backend on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
Start-Process -FilePath "$root\backend\.venv\Scripts\python.exe" -ArgumentList "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8000" -WorkingDirectory "$root\backend"

Write-Host "Starting INFRAVISION React Frontend on http://localhost:5173 ..." -ForegroundColor Green
Set-Location "$root\frontend"
npm run dev
