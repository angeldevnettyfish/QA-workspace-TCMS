@echo off
title Docpanel QA Manager Launcher
echo ====================================================
echo Starting Docpanel QA Manager (Backend + Frontend)...
echo ====================================================
echo.

set ROOT_DIR=%~dp0
if exist "%ROOT_DIR%QA-workspace-TCMS" (
    cd /d "%ROOT_DIR%QA-workspace-TCMS"
) else (
    cd /d "%ROOT_DIR%"
)

echo [1/2] Starting Backend API on http://127.0.0.1:8002 ...
start "Docpanel QA - Backend" cmd /k "cd backend && .venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8002"

echo [2/2] Starting Frontend Vite Server on http://localhost:8080 ...
start "Docpanel QA - Frontend" cmd /k "cd frontend && npm run dev"

echo.
echo ====================================================
echo Both services have been launched!
echo.
echo Application URL: http://localhost:8080
echo API Docs:        http://127.0.0.1:8002/docs
echo.
echo Default Credentials:
echo   Email:    admin@example.local
echo   Password: Admin12345678!
echo ====================================================
echo.
pause
