#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 1 ]]; then echo "Usage: $0 ubuntu@EC2_HOST [SSH_KEY]" >&2; exit 2; fi
TARGET="$1"
SSH_ARGS=()
if [[ $# -ge 2 ]]; then SSH_ARGS=(-i "$2"); fi
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

command -v npm >/dev/null || { echo "npm is required to build the frontend" >&2; exit 1; }
command -v rsync >/dev/null || { echo "rsync is required" >&2; exit 1; }
(cd "$ROOT" && npm ci && npm run build)

ssh "${SSH_ARGS[@]}" "$TARGET" 'sudo test -f /etc/agrishare/agrishare.env || { echo "Create /etc/agrishare/agrishare.env first" >&2; exit 1; }; sudo install -d -o agrishare -g agrishare /opt/agrishare/frontend/dist /opt/agrishare/backend'
rsync -az --delete -e "ssh ${SSH_ARGS[*]}" --exclude node_modules --exclude .git --exclude .env --exclude backend/data "$ROOT/" "$TARGET:/opt/agrishare/"
ssh "${SSH_ARGS[@]}" "$TARGET" 'sudo chown -R agrishare:agrishare /opt/agrishare && cd /opt/agrishare/backend && /opt/agrishare/venv/bin/pip install -r requirements.txt && sudo systemctl restart agrishare-api && sudo systemctl reload nginx && python scripts/healthcheck.py http://127.0.0.1:8000/health'
