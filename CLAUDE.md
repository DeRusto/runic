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

### Colyseus schema limit

Colyseus allows at most 64 synced fields per schema. Keep the `Player` schema in `server/src/worldState.ts` well under that: before adding a synced field to `Player`, check whether it belongs in a child schema, in unsynced server-only state, or in an event.

### Writing style

Only the agent-style rule names load at startup. Before writing prose (docs, ADRs, glossary entries, PR bodies, issues, commit messages), read the relevant rules in `.agent-style/RULES.md`.

<!-- BEGIN agent-style v0.9.0 -->

@.agent-style/claude-code.md
<!-- END agent-style -->
