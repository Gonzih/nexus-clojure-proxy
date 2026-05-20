# PLAN.md — transparent proxy forwarding

## Task Restatement
Add transparent forwarding mode to `src/proxy.ts`. When `SCENARIO=transparent` OR when no matching scenario file exists, the proxy forwards real requests to `https://api.anthropic.com` verbatim (preserving auth headers), streams or collects the response, returns it to the caller, and logs captures exactly like mock mode does.

## Approaches Considered

### A) Built-in `https` module (chosen)
- Zero new dependencies; `https.request()` handles streaming natively
- Slightly more verbose than node-fetch but avoids npm deps
- Trade-off: callback-style API, slightly more code

### B) `node-fetch` or `undici`
- Cleaner async/await API
- Adds a new npm dependency; task says "prefer built-in https"

### C) `http-proxy-middleware`
- Full-featured, minimal code
- Overkill for a jail proxy; adds dependencies

**Chosen: Approach A** — built-in `https`, no new deps.

## Implementation Plan

1. Import `https` from Node built-ins.
2. Change `loadScenario` return type to `Scenario | null`:
   - Returns `null` when `SCENARIO=transparent` or scenario file not found (instead of echo fallback).
3. Derive `isTransparent = scenario === null` at startup.
4. Add `transparentForward(req, res, urlPath)`:
   - Captures request to disk (with `mode: 'transparent'`).
   - Builds upstream `https.request` to `api.anthropic.com` forwarding `authorization`, `anthropic-version`, `anthropic-beta`, `x-api-key`, `content-type`.
   - Streaming path: pipes chunks to client via `res.write`, buffers for capture, then `res.end()` + writes capture after `end`.
   - Non-streaming path: collects chunks, parses JSON if possible, writes capture, calls `res.json(parsed)`.
   - Error handler: 502 + capture with error message.
5. Update `/v1/models`: if transparent, call `transparentForward`; else return mock list.
6. Update `/v1/messages`: if transparent, call `transparentForward`; else existing scenario logic.
7. Add `app.all('*', ...)` catch-all: if transparent, call `transparentForward`; else 404.
8. Update SIGTERM/SIGINT summary to use correct scenario name (transparent or mock).

## Files to Touch
- `src/proxy.ts` — main change

## Risks and Unknowns
- Streaming: must buffer for capture while piping to client simultaneously.
- No new deps needed; built-in `https` covers all cases.
- `express.json()` already parsed body as object — re-serialise with `JSON.stringify` before forwarding.
- GET requests have no body — `transparentForward` must skip body write for GET.
