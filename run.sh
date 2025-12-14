#!/usr/bin/env bash
set -Eeuo pipefail

# Resolve project directory (supports spaces in path)
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

echo "[run.sh] Using project directory: $SCRIPT_DIR"

# Ensure uv is installed
if ! command -v uv >/dev/null 2>&1; then
  echo "[run.sh] uv not found. Installing uv..."
  curl -LsSf https://astral.sh/uv/install.sh | sh
  # Common install location for uv
  export PATH="$HOME/.local/bin:$PATH"
  if ! command -v uv >/dev/null 2>&1; then
    echo "[run.sh] Failed to install uv. Ensure $HOME/.local/bin is on your PATH." >&2
    exit 1
  fi
fi

# Create a local virtual environment if it doesn't exist
if [ ! -d "$SCRIPT_DIR/.venv" ]; then
  echo "[run.sh] Creating virtual environment with uv..."
  uv venv "$SCRIPT_DIR/.venv"
fi

VENV_BIN="$SCRIPT_DIR/.venv/bin"

echo "[run.sh] Installing dependencies with uv..."
# Core runtime deps for the Streamlit app and projections
uv pip install -q --python "$VENV_BIN/python" \
  streamlit \
  pandas \
  streamlit-aggrid \
  requests \
  beautifulsoup4 \
  psycopg2-binary \
  lxml

# Optional: southpaw (used only for fetching player pool). Ignore failure if unavailable.
if ! uv pip install -q --python "$VENV_BIN/python" southpaw >/dev/null 2>&1; then
  echo "[run.sh] Optional package 'southpaw' not installed; fetch feature will be disabled until installed."
fi

echo "[run.sh] Python environment ready. Running projections (if desired) and starting UI."

# Ensure database is available (Docker Postgres if no DATABASE_URL)
if [ -z "${DATABASE_URL:-}" ]; then
  if command -v docker >/dev/null 2>&1; then
    echo "[run.sh] No DATABASE_URL set. Booting local Postgres via Docker..."
    DB_CONTAINER_NAME="fanduel-postgres"
    DB_PORT=5433
    if ! docker ps -a --format '{{.Names}}' | grep -q "^${DB_CONTAINER_NAME}$"; then
      docker run -d --name "$DB_CONTAINER_NAME" -e POSTGRES_USER=fanduel -e POSTGRES_PASSWORD=fanduel -e POSTGRES_DB=fanduel -p ${DB_PORT}:5432 postgres:16 >/dev/null
    else
      docker start "$DB_CONTAINER_NAME" >/dev/null
    fi
    echo "[run.sh] Waiting for Postgres to be ready..."
    for i in {1..30}; do
      if docker exec "$DB_CONTAINER_NAME" pg_isready -U fanduel >/dev/null 2>&1; then
        break
      fi
      sleep 1
    done
    export DATABASE_URL="postgres://fanduel:fanduel@localhost:${DB_PORT}/fanduel"
    # Write Next.js env so API routes see it
    if [ -d "$SCRIPT_DIR/ui" ]; then
      ENV_FILE="$SCRIPT_DIR/ui/.env.local"
      if ! grep -q "^DATABASE_URL=" "$ENV_FILE" 2>/dev/null; then
        echo "DATABASE_URL=$DATABASE_URL" >> "$ENV_FILE"
        echo "[run.sh] Wrote DATABASE_URL to ui/.env.local"
      fi
    fi
  else
    echo "[run.sh] docker not found; proceeding without database. Refresh API will warm caches only."
  fi
fi

# Initialize database schema and load player stats (current and last season)
if [ -n "${DATABASE_URL:-}" ]; then
  echo "[run.sh] Applying database schema..."
  # Use psql via docker if container is used, else system psql
  if command -v docker >/dev/null 2>&1 && docker ps -a --format '{{.Names}}' | grep -q "^fanduel-postgres$"; then
    docker cp "$SCRIPT_DIR/db/schema.sql" fanduel-postgres:/schema.sql >/dev/null 2>&1 || true
    docker exec -u postgres fanduel-postgres psql -d fanduel -f /schema.sql >/dev/null 2>&1 || true
  else
    if command -v psql >/dev/null 2>&1; then
      psql "$DATABASE_URL" -f "$SCRIPT_DIR/db/schema.sql" >/dev/null 2>&1 || true
    else
      echo "[run.sh] psql not found; skipping schema apply."
    fi
  fi

  echo "[run.sh] Fetching player stats (Google News handled in UI; stats via nflverse placeholders)..."
  "$VENV_BIN/python" "$SCRIPT_DIR/scripts/etl_stats.py" || echo "[run.sh] Stats ETL failed; proceeding without stats."

  echo "[run.sh] Fetching matchup data from FanDuel..."
  "$VENV_BIN/python" "$SCRIPT_DIR/scripts/fetch_matchups.py" || echo "[run.sh] Matchups fetch failed; proceeding without matchup data."
fi

# If projections exist, skip. Otherwise run them once.
if [ ! -f "$SCRIPT_DIR/qb.json" ] || [ ! -f "$SCRIPT_DIR/rb.json" ] || [ ! -f "$SCRIPT_DIR/wr.json" ] || [ ! -f "$SCRIPT_DIR/te.json" ] || [ ! -f "$SCRIPT_DIR/dst.json" ]; then
  echo "[run.sh] Running projections script to populate JSON files..."
  "$VENV_BIN/python" "$SCRIPT_DIR/projections.py" || echo "[run.sh] Projections failed; UI will still start."
fi

# Install UI deps and start Next.js dev server
if [ -f "$SCRIPT_DIR/ui/package.json" ]; then
  echo "[run.sh] Installing UI dependencies with uv (via Node not supported) -> using corepack npm."
  if ! command -v corepack >/dev/null 2>&1; then
    echo "[run.sh] corepack not found; installing via Node (requires Node 18+)." >&2
  fi
  (cd "$SCRIPT_DIR/ui" && corepack enable >/dev/null 2>&1 || true && npm install --silent)
  echo "[run.sh] Starting Next.js dev server..."
  exec npm --prefix "$SCRIPT_DIR/ui" run dev
else
  echo "[run.sh] UI not found; falling back to Streamlit."
  exec "$VENV_BIN/python" -m streamlit run "$SCRIPT_DIR/app.py"
fi
