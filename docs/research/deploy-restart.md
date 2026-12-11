# How the live server is deployed and restarted

Research for [#405](https://github.com/DeRusto/runic/issues/405), part of the admin dashboard map [#403](https://github.com/DeRusto/runic/issues/403). Checked against the repo at `caa5b24`, `@colyseus/core` 0.18.26 in `node_modules`, and Coolify's `main` branch at `cbec843` (2026-12-07).

## Short answer

The live server is one Coolify app on the owner's RackNerd VPS, built from the repo's `Dockerfile` and deployed by hand. A `SIGTERM`, or a call to `server.gracefullyShutdown()`, already saves every player, closes the database and exits the process. Coolify runs app containers with `restart: unless-stopped`, so a process that exits on its own gets started again by Docker. A "graceful restart" button can therefore be one call to `server.gracefullyShutdown(true)`. Two things only the owner can confirm: that the live app still uses Coolify's default restart policy, and that the restart restarts the container rather than redeploying it.

## How it is deployed

- **Host.** One Coolify app, one container, on the existing RackNerd VPS in Los Angeles, serving `runicrpg.com` through Coolify's proxy ([spec §9](../spec/first-playable-slice.md#9-hosting); resolution comment on [#15](https://github.com/DeRusto/runic/issues/15)). The repo holds no Coolify config, so this comes from the spec and the ticket, not from a file the host reads.
- **Image.** `Dockerfile` builds the client with `vite build`, writes the build stamp to `client/dist/version.txt`, sets `DATABASE_PATH=/data/runic.db`, and runs `CMD ["node", "--import", "tsx", "server/src/main.ts"]` in exec form so `SIGTERM` reaches Node ([`Dockerfile`](../../Dockerfile)). The README says to keep `/data` on a volume.
- **Deploys.** Manual: the owner clicks Deploy in Coolify. `.github/workflows/release.yml` publishes a GHCR image and a GitHub Release on a `v*` tag and its header says it "never deploys". `ci.yml` builds the image and polls `/version.txt` as its start check. Spec §9 says the image is built on the server, so the GHCR image may be unused by the live app.
- **Old container first.** Spec §9 asks for Coolify's consistent container name so the old container stops before the new one starts. Coolify's deploy job confirms that this setting turns off its rolling update (`ApplicationDeploymentJob.php`, `rolling_update()`: "Consistent container name feature enabled, rolling update is not supported."). Spec §15 lists this as unchecked until the first deploy.
- **Stop grace.** Coolify's default is 30 s (`DEFAULT_STOP_GRACE_PERIOD_SECONDS = 30` in `bootstrap/helpers/constants.php`), used when a deploy stops the old container (`graceful_shutdown_container`). The compose file only carries `stop_grace_period` when the app sets one, so a plain `docker stop` or a host reboot outside a deploy falls back to Docker's own default.
- **Restart policy.** Coolify writes `'restart' => RESTART_MODE` into every application's generated compose file, and `RESTART_MODE = 'unless-stopped'` (`ApplicationDeploymentJob.php`, `bootstrap/helpers/constants.php`). Under `unless-stopped`, Docker restarts a container whenever it exits, whatever the exit code, unless someone stopped it by hand.
- **Health.** No HTTP health endpoint exists. The only probe is `GET /version.txt`, a static file, used by CI and by the client's reconnect loop. Spec §9 says "No monitoring or alerts".

## What a shutdown does today

1. `@colyseus/core`'s `Server` constructor registers a handler on `SIGINT`, `SIGTERM`, `SIGUSR2` and `uncaughtException` that calls `gracefullyShutdown(true, err)` (`build/utils/Utils.mjs`, `registerGracefulShutdown`; `build/Server.mjs` line 51). `startServer` does not opt out.
2. `gracefullyShutdown` runs `matchMaker.gracefullyShutdown()`, which locks each room and calls `room.onBeforeShutdown()`. The default disconnects every client with `CloseCode.SERVER_SHUTDOWN` and rejects pending reconnections (`build/Room.mjs`, `disconnect`).
3. In `WorldRoom`, `onDrop` returns early for `SERVER_SHUTDOWN`, so no seat is held, and `onLeave` runs `saveAndRemove` for each client. Players already dropped and held by a combat lock leave through the rejected reconnection and are saved the same way (`server/src/WorldRoom.ts`, `onDrop`, `onLeave`, `saveAndRemove`).
4. After the rooms are gone, `onShutdown` closes the database (`server/src/server.ts`: `server.onShutdown(() => database.shutdown())`).
5. With `exit = true`, the `finally` block calls `process.exit(0)`, or `1` if an error started the shutdown.

`server/src/saving.test.ts` covers this path: "a clean shutdown saves everyone, and a restart brings them back". The tests call `gracefullyShutdown(false)`, so the exit itself is untested.

On the client, any leave other than a log out or a take-over shows "Reconnecting…" and runs `rejoin` (`client/src/main.ts`, `client/src/reconnect.ts`). `rejoin` polls `/version.txt` every second, joins again once the server answers, and reloads the page if the build stamp changed. A restart of the same image keeps the same stamp, so players rejoin without a reload.

## Can the server restart itself?

Yes, given the defaults above. `server.gracefullyShutdown(true)` saves everyone, closes SQLite and exits with code 0, and Docker's `unless-stopped` policy starts the container again from the same image and volume. It needs no new code in the shutdown path, only a way to reach the `Server` instance from wherever the admin action lives. `startServer` already returns it.

Limits and risks:

- **It is a restart, not a deploy.** The container comes back on the same image. Shipping new code still needs Deploy in Coolify.
- **It depends on the restart policy.** If the live app overrides it to `no`, or to `on-failure`, an exit with code 0 leaves the game down until someone acts. The owner should confirm the policy before the button ships.
- **Exit code 0.** Docker logs the restart, but Coolify may show the app as exited for a moment. It is not a crash, and nothing alerts on it.
- **Boot errors loop.** If the new process fails at start (for example a bad migration), `unless-stopped` restarts it with Docker's growing delay. `openDatabase` copies the database before pending migrations, which limits the damage.
- **No warning to players.** Spec §9 accepts that a deploy drops players for a few seconds with no in-game notice. A restart button would behave the same unless it broadcasts a notice and waits first.

## What the dashboard terms map to

| Dashboard term | Today's code | Gap |
| --- | --- | --- |
| Save now | `WorldRoom.saveEveryone()`, already run every `SAVE_INTERVAL_TICKS` (100 ticks, 30 s) from the tick loop | Private; needs a public method or message on the room. Writes are synchronous `node:sqlite` calls, so calling it between ticks is safe. |
| Graceful restart | `server.gracefullyShutdown(true)`, the same path `SIGTERM` takes, then Docker's `unless-stopped` | Needs the `Server` instance reachable from the admin action, and the owner's confirmation of the restart policy. |
| Uptime | Nothing stored. `process.uptime()` gives the process's age, which a restart resets. | Add a read of `process.uptime()`, or a start timestamp, to the admin endpoint. |
| Tick health | `WorldRoom.onCreate` drives `tickStepper` from `setTimestep(…, TICK_DRIVER_MS)`. `tickStepper` runs at most one tick per frame and keeps at most one tick of backlog, so a stall silently drops ticks (`server/src/tickStepper.ts`; [ADR 0001](../adr/0001-300ms-server-tick.md)). `sim.state.tick` counts ticks run. | No timing is recorded. Expected ticks are `uptime / 300 ms`; comparing that with `state.tick`, or timing each step, would show drops and slow ticks. |

## What the owner must tell us

The repo shows the intended setup but not the live one. Before the restart button ships:

1. Is the live app still the Coolify Dockerfile app from spec §9, with the consistent container name turned on?
2. Is its restart policy Coolify's default `unless-stopped`, or has it been overridden?
3. What stop grace period is set, if any?
4. Is any Coolify healthcheck turned on, and what does it probe? None is configured in the repo.
5. Which Coolify version runs on the VPS? The findings above come from Coolify's current `main`.
