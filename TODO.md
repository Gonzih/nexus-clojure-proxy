# TODO.md — nexus-clojure-proxy

- [ ] Create package.json with ts-node, express, typescript, @types/* deps
- [ ] Create tsconfig.json
- [ ] Create .gitignore
- [ ] Implement src/proxy.ts — Express server with /v1/messages endpoint
- [ ] Create scenarios/echo.json
- [ ] Create scenarios/self-modify.json
- [ ] Create scenarios/probe.json
- [ ] Create run-jail.sh launch script
- [ ] Create JAIL.md documentation
- [ ] Run npm install and verify no audit issues
- [ ] Smoke test: start proxy, send a test request with curl
- [ ] git checkout -b feat/jail-proxy
- [ ] git add -A && git diff --staged (verify)
- [ ] git commit
- [ ] git push && gh pr create
- [ ] gh pr merge --squash --auto
