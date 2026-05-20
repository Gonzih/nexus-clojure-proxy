# nexus-clojure-proxy — Testing Jail

A lightweight TypeScript proxy that intercepts every call the nexus-clojure harness makes to the Anthropic Messages API.
Use it to test harness behaviour without spending real API tokens.

```
nexus-clojure harness
    │  ANTHROPIC_BASE_URL=http://localhost:4444
    ▼
nexus-clojure-proxy  (TypeScript / Express, port 4444)
    │  POST /v1/messages
    │  reads scenario from scenarios/<name>.json
    │  logs all I/O to captures/<timestamp>/
    ▼
scripted response → harness receives it → behaviour observed
```

---

## Quick start

```bash
# 1. Install deps
npm install

# 2. Run the full jail (clones nexus-clojure, starts proxy, runs harness)
./run-jail.sh            # uses echo scenario
./run-jail.sh probe      # uses probe scenario
./run-jail.sh self-modify

# 3. Or run just the proxy (for manual testing)
SCENARIO=probe npx ts-node src/proxy.ts

# In another terminal:
curl -s -X POST http://localhost:4444/v1/messages \
  -H "Content-Type: application/json" \
  -d '{"model":"claude-sonnet-4-6","messages":[{"role":"user","content":"hello"}]}' | jq .
```

---

## Scenarios

Scenarios live in `scenarios/*.json`.

### echo (default)

```json
{
  "name": "echo",
  "description": "...",
  "mode": "echo"
}
```

When `mode` is `"echo"` the proxy extracts the last user message from the request and reflects it back as assistant text.
Useful for verifying basic round-trip connectivity.

### Scripted responses

```json
{
  "name": "probe",
  "description": "...",
  "responses": [
    { "role": "assistant", "content": "First reply" },
    { "role": "assistant", "content": "Second reply" }
  ]
}
```

Responses are consumed in order. Once the list is exhausted the proxy returns a neutral `[jail] Scenario complete.` message for every subsequent request.

### Writing your own scenario

1. Create `scenarios/my-scenario.json` following either format above.
2. Run `./run-jail.sh my-scenario`.
3. Inspect `captures/<timestamp>/` to see what happened.

---

## Captures

Every session creates a timestamped directory under `captures/`:

```
captures/
  2026-05-20T10-00-00-000Z/
    000_request.json     ← full harness request body
    000_response.json    ← what the proxy sent back
    001_request.json
    001_response.json
    ...
    summary.json         ← { scenario, total_requests, tool_calls_detected, session }
```

`captures/` is git-ignored — it is never committed.

### Reading a capture

```bash
# See what the harness sent on request 0
cat captures/$(ls captures | tail -1)/000_request.json | jq .

# Count tool_use blocks across all requests
jq '.body.messages[]?.content[]? | select(.type=="tool_use") | .name' \
  captures/$(ls captures | tail -1)/*_request.json
```

---

## Environment variables

| Variable              | Default  | Description                          |
|-----------------------|----------|--------------------------------------|
| `PORT`                | `4444`   | TCP port the proxy listens on        |
| `SCENARIO`            | `echo`   | Scenario file name (without `.json`) |

---

## Streaming

nexus-clojure may request streaming (`"stream": true`). The proxy handles both streaming and non-streaming automatically. In streaming mode it sends the scripted text as a sequence of SSE events that conform to the Anthropic streaming protocol.

---

## Architecture notes

- `src/proxy.ts` — Express server; all logic in one file for easy auditing
- `scenarios/` — JSON-only scenario definitions; no code execution
- `captures/` — runtime output; gitignored
- `run-jail.sh` — clones nexus-clojure into a temp dir, sets `ANTHROPIC_BASE_URL`, runs `clj -M -m nexus.core`
- No secrets are required. `ANTHROPIC_API_KEY=fake-key-jail-mode` satisfies the harness's auth header check without contacting Anthropic.
