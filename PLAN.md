# Plan: Add Jest Tests to nexus-clojure-proxy

## Task Restatement
Add Jest unit and integration tests covering scenario loading, response building, streaming, and full HTTP integration. Tests must not start the real Express listener.

## Key Findings from Code Review

1. `proxy.ts` has module-level mutable state (`responseIndex`, `toolCallsDetected`, `seqCounter`) that needs to be reset between unit tests.
2. `app.listen()` is called unconditionally at module load — must be guarded behind `require.main === module` for supertest to work.
3. Functions `loadScenario`, `buildResponse`, `countToolCalls`, `makeAnthropicResponse`, `extractLastUserText` are not exported — need to export them for unit tests.
4. `scenarios/echo.json` exists (mode: echo) — can serve as the test scenario.
5. `seqCounter` and `sessionDir` are set at module load time — OK for tests, captures go in timestamped dir.

## Approach

Minimally modify `proxy.ts` to:
- Export `app` and the pure functions needed for unit tests
- Export `resetState()` to reset mutable counters between tests
- Guard `app.listen()` behind `require.main === module`

Then write two test files:
- `src/scenario.test.ts` — unit tests (no HTTP)
- `src/proxy.test.ts` — integration tests via supertest

## Files to Touch
- `package.json` — add jest/ts-jest/supertest deps, fix test script
- `src/proxy.ts` — export app, functions, resetState; guard listen
- `jest.config.js` — new file
- `src/scenario.test.ts` — new file
- `src/proxy.test.ts` — new file

## Risks
- Module-level initialization (console.log, scenario loading) runs on every import — acceptable noise
- `buildResponse` increments `toolCallsDetected` — must call `resetState()` in `beforeEach` for scripted/exhausted tests
- Capture cleanup: proxy.test.ts creates captures during tests — clean up in `afterAll`
