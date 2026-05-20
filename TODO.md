# TODO.md — transparent proxy forwarding

- [x] Write PLAN.md and TODO.md
- [ ] Update loadScenario to return `Scenario | null` (null = transparent)
- [ ] Add `transparentForward` function using built-in `https` module
- [ ] Update /v1/models handler: forward when transparent
- [ ] Update /v1/messages handler: forward when transparent, else mock
- [ ] Add catch-all route for transparent mode
- [ ] git checkout -b feat/transparent-proxy
- [ ] git add -A && git diff --staged (verify)
- [ ] git commit
- [ ] git push && gh pr create
- [ ] gh pr merge --squash --auto
