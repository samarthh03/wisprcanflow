#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ ! -d .venv ]]; then python3 -m venv .venv; fi
.venv/bin/python -m pip install -r backend/requirements.txt
npm ci --prefix frontend --no-audit --no-fund
npm run build --prefix frontend
if [[ -f .env ]]; then set -a; source .env; set +a; fi
exec .venv/bin/python -m uvicorn backend.app:app --host 127.0.0.1 --port 8000
