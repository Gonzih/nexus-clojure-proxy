#!/bin/bash
# run-jail.sh — Start the proxy then run the nexus-clojure harness pointed at it.
# Usage: ./run-jail.sh [scenario]
# Example: ./run-jail.sh probe

set -euo pipefail

SCENARIO=${1:-echo}
PORT=${PORT:-4444}
REPO_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "[jail] Scenario : $SCENARIO"
echo "[jail] Proxy    : http://localhost:$PORT"

# ── 1. Start proxy ──────────────────────────────────────────────────────────
cd "$REPO_DIR"
SCENARIO="$SCENARIO" PORT="$PORT" npx ts-node src/proxy.ts &
PROXY_PID=$!
echo "[jail] Proxy PID: $PROXY_PID"

# Wait for proxy to be ready
for i in $(seq 1 10); do
  if curl -sf "http://localhost:$PORT/health" >/dev/null 2>&1; then
    echo "[jail] Proxy is up."
    break
  fi
  echo "[jail] Waiting for proxy... ($i/10)"
  sleep 1
done

# ── 2. Clone + run nexus-clojure ─────────────────────────────────────────────
NEXUS_DIR="/tmp/nexus-clojure-jail-$$"
echo "[jail] Cloning nexus-clojure → $NEXUS_DIR"
rm -rf "$NEXUS_DIR"
git clone https://github.com/gonzih/nexus-clojure.git "$NEXUS_DIR"

cd "$NEXUS_DIR"
echo "[jail] Starting nexus-clojure harness..."
ANTHROPIC_BASE_URL="http://localhost:$PORT" \
ANTHROPIC_API_KEY="fake-key-jail-mode" \
  clj -M -m nexus.core || true

# ── 3. Cleanup ───────────────────────────────────────────────────────────────
echo "[jail] Harness exited. Stopping proxy (PID $PROXY_PID)..."
kill "$PROXY_PID" 2>/dev/null || true
wait "$PROXY_PID" 2>/dev/null || true

echo "[jail] Done. Captures in: $REPO_DIR/captures/"
ls -1 "$REPO_DIR/captures/" 2>/dev/null || echo "(no captures yet)"
