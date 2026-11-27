# Run Docpanel QA Manager (Backend + Frontend)
$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path

$BaseDir = if (Test-Path "$ScriptDir\QA-workspace-TCMS") { "$ScriptDir\QA-workspace-TCMS" } else { $ScriptDir }
$BackendDir = "$BaseDir\backend"
$FrontendDir = "$BaseDir\frontend"
$PythonExe = "$BackendDir\.venv\Scripts\python.exe"

Write-Host "====================================================" -ForegroundColor Cyan
Write-Host " Starting Docpanel QA Manager..." -ForegroundColor Cyan
Write-Host "====================================================" -ForegroundColor Cyan

# Start Backend
Write-Host "[1/2] Starting Backend API on http://127.0.0.1:8002 ..." -ForegroundColor Yellow
$backendProc = Start-Process -FilePath $PythonExe -ArgumentList "-m uvicorn app.main:app --host 127.0.0.1 --port 8002" -WorkingDirectory $BackendDir -PassThru

# Start Frontend
Write-Host "[2/2] Starting Frontend Vite Server on http://localhost:8080 ..." -ForegroundColor Yellow
$frontendProc = Start-Process -FilePath "cmd.exe" -ArgumentList "/c npm run dev" -WorkingDirectory $FrontendDir -PassThru

Start-Sleep -Seconds 3

Write-Host ""
Write-Host "====================================================" -ForegroundColor Green
Write-Host " Both servers are running!" -ForegroundColor Green
Write-Host " Frontend URL : http://localhost:8080" -ForegroundColor Green
Write-Host " Backend Docs : http://127.0.0.1:8002/docs" -ForegroundColor Green
Write-Host ""
Write-Host " Default Admin Credentials:" -ForegroundColor White
Write-Host "   Email    : admin@example.local" -ForegroundColor White
Write-Host "   Password : Admin12345678!" -ForegroundColor White
Write-Host "====================================================" -ForegroundColor Green
