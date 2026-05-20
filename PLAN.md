# PLAN.md — nexus-clojure-proxy (testing jail)

## Task Restatement
Build a TypeScript/Node proxy server that intercepts Anthropic API calls made by the nexus-clojure harness. The proxy reads scripted scenario responses and returns them in sequence, while logging every request/response to a captures directory. This lets us test harness behavior without real API tokens.

## Approaches Considered

### A) Express + ts-node (chosen)
- Express for HTTP server, ts-node for TypeScript execution without pre-compile
- Simple, fast to set up, no build step needed for `run-jail.sh`
- Trade-off: ts-node is slower to start than compiled JS

### B) Compiled TypeScript (tsc + node)
- Pre-compile to JS, then run with node
- Faster startup, safer for production
- Trade-off: requires build step in run-jail.sh, more complex

### C) Pure JavaScript (no TypeScript)
- Simplest possible setup
- Trade-off: loses type safety, task explicitly calls for TypeScript

**Chosen: Approach A** — ts-node matches the spec exactly and avoids a build step in the shell script.

## Files to Touch
- `package.json` — dependencies (express, typescript, ts-node, @types/*)
- `tsconfig.json` — TypeScript config
- `src/proxy.ts` — main proxy server
- `scenarios/echo.json` — echo mode scenario
- `scenarios/self-modify.json` — self-modification scenario
- `scenarios/probe.json` — tool probe scenario
- `run-jail.sh` — launch script
- `JAIL.md` — documentation
- `captures/` — directory (gitignored, created at runtime)
- `.gitignore` — ignore captures/ and node_modules/

## Risks and Unknowns
- nexus-clojure may use streaming (`stream: true`) — proxy needs to handle both streaming and non-streaming
- Harness may send tool_use content blocks — proxy should pass through echo mode correctly
- `captures/` directory must be created at runtime (not committed)
- The `run-jail.sh` clone step requires git and clj to be installed on the host
