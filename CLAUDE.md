## Agent skills

### Issue tracker

Issues live in GitHub Issues for DeRusto/runic (via the `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Coding standards

Follow `docs/coding-standards.md` when writing or reviewing code.

### In-Game Test Saves

Use a disposable SQLite database for `DATABASE_PATH`. Before editing a test save, confirm logout and wait for the login screen. The server saves on logout and can overwrite edits made while the player is still in the room.

A hand-edited save keeps all `INVENTORY_SLOTS` entries in both inventory arrays: empty strings and zero counts fill the unused slots. The server reads `maps/region.tmj` once at start, so restart it after a map edit.

### Real Runs Beside Other Worktrees

`npm run dev` needs `DATABASE_PATH`, `JWT_SECRET` and `INVITE_CODE`; register at localhost:5173 with the invite code. Ports 2567 (`SERVER_PORT`) and 5173 are fixed, so check whether another worktree's server holds them first. If one does, start a second server from a script that calls `startServer(<port>)` in `server/src/server.ts`, and give Vite a config with its own port and a proxy to that server. Never commit a changed `SERVER_PORT`.

### Test Environment

Vitest runs in the `vmForks` pool, which reuses a worker process across test files. Set environment variables with `vi.stubEnv` and restore them with `vi.unstubAllEnvs`; never assign `process.env` directly, or the value leaks into other files.

### Colyseus schema limit

Colyseus allows at most 64 synced fields per schema. Keep the `Player` schema in `server/src/worldState.ts` well under that: before adding a synced field to `Player`, check whether it belongs in a child schema, in unsynced server-only state, or in an event.

### Writing style

Only the agent-style rule names load at startup. Before writing prose (docs, ADRs, glossary entries, PR bodies, issues, commit messages), read the relevant rules in `.agent-style/RULES.md`.

<!-- BEGIN agent-style v0.9.0 -->

@.agent-style/claude-code.md
<!-- END agent-style -->
