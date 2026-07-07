#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
FRONTEND_DIR="$SCRIPT_DIR/frontend"
BACKEND_DIR="$SCRIPT_DIR/backend"

cleanup() {
    echo ""
    echo "Shutting down..."
    jobs -p | xargs -r kill 2>/dev/null || true
    wait 2>/dev/null || true
    echo "Stopped."
}
trap cleanup EXIT INT TERM

if [ ! -d "$BACKEND_DIR/.venv" ]; then
    echo "[setup] Creating Python venv..."
    python3 -m venv "$BACKEND_DIR/.venv"
fi

source "$BACKEND_DIR/.venv/bin/activate"
pip install -e "$BACKEND_DIR[dev]" -q
crawl4ai-setup 2>/dev/null || true

if [ ! -d "$FRONTEND_DIR/node_modules" ]; then
    echo "[setup] Installing frontend dependencies..."
    npm --prefix "$FRONTEND_DIR" install --silent
fi

if [ ! -f "$BACKEND_DIR/.env" ]; then
    echo "ERROR: backend/.env missing — copy backend/.env.example and fill in the values." >&2
    exit 1
fi
if [ ! -f "$FRONTEND_DIR/.env" ]; then
    echo "ERROR: frontend/.env missing — copy frontend/.env.example and fill in the values." >&2
    exit 1
fi

echo ""
echo "Starting all services (Ctrl+C to stop)..."
echo ""

# Backend API (auto-reloads on Python changes via --reload)
uvicorn signal_desk.main:app --reload --host 127.0.0.1 --port 8000 &
API_PID=$!

# Backend worker (auto-restarts on Python changes via watchfiles)
watchfiles --filter python "python -m signal_desk.worker" "$BACKEND_DIR/src" &
WORKER_PID=$!

# Frontend dev server (HMR via Vite)
npm --prefix "$FRONTEND_DIR" run dev &
VITE_PID=$!

echo ""
echo "  API:      http://127.0.0.1:8000"
echo "  Frontend: http://127.0.0.1:5173"
echo "  Worker:   watching $BACKEND_DIR/src"
echo ""
echo "All three services auto-reload on changes."
echo ""

wait
