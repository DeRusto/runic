# How the Admin Page Authenticates

Research for #404 (map #403). The question: how can an `/admin` page and its API authenticate an admin with the JWT that `server/src/accounts.ts` already issues (ADR 0002), reach the running `WorldRoom` to list and kick players, and check an admin flag? Sources are the installed `node_modules` (`@colyseus/core` 0.18.26, `@colyseus/better-call` 1.3.3, `@colyseus/sdk`) and this repo at `caa5b24`.

## Short Answer

Add the admin endpoints to the same `createRouter` call as `register` and `login`, under `/api/admin/...`. Each endpoint takes the game token from an `Authorization: Bearer` header, runs it through `accountForToken`, then reads a new `isAdmin` column on `accounts`. The handler finds the world room with `matchMaker.query({ name: WORLD_ROOM })` and `matchMaker.getLocalRoomById(roomId)`, and calls a new public `WorldRoom` method that lists `onlinePlayers()` or kicks with `client.leave(CloseCode.CONSENTED)`. The `/admin` page itself is a static page in the client build, so it is served by the existing `express.static` fallback and can read the token the game already keeps in `localStorage`.

## Adding Routes

`server.ts` sets `server.router = accountRoutes`, and `accounts.ts` builds that with `createRouter({ register, login })`. Core's `createRouter` (`@colyseus/core/src/router/index.ts`) wraps better-call's router, disables the OpenAPI reference page, and turns malformed JSON bodies into a 400. At `listen()`, `Server.bindRoutes()` (`src/Server.ts`, around line 330) extends the user router with the default `/matchmake/:method/:roomName` endpoint and binds it to the HTTP server. `bindRouterToTransport` adds `/__healthcheck` and, when no root route exists, a `GET /` that returns the Colyseus version.

Request order matters. When the server has an `express` option, as ours does, `bindRouterToTransport` replaces Express's request listener with one that calls `router.findRoute(method, path)` first and hands the request to Express only on a miss. So any path the router does not claim, such as `GET /admin/`, falls through to `express.static(client/dist)`, as the comment in `server.ts` already says.

New endpoints therefore go into the object passed to `createRouter`, for example `createRouter({ register, login, ...adminRoutes })`, or through `router.extend(...)` as core itself does. Putting them under `/api/admin/` has a practical benefit: `client/vite.config.ts` already proxies `/api` to the game server in development, so no proxy change is needed.

## Checking the Token and an Admin Flag

better-call endpoints accept a `use: Middleware[]` option (`better-call/dist/context.d.mts`, line 72). Whatever a middleware returns is merged into the handler's `ctx.context`, typed through `InferUse` (`endpoint.d.mts`, line 353). Both endpoint and middleware contexts expose `getHeader(key)`. An admin middleware can thus be:

1. Read `ctx.getHeader("authorization")` and strip `Bearer `.
2. Call `accountForToken(token)`, which already rejects bad, expired, version-bumped and cut-off tokens (`accounts.ts`).
3. Load the account row and check `isAdmin`; throw `ctx.error(403)` if false.
4. Return `{ admin: account }` for the handler.

The `accounts` table (`server/src/schema.ts`) has no admin column today. Adding `isAdmin: integer("is_admin", { mode: "boolean" }).notNull().default(false)` follows the pattern of `cutOff`, needs a Drizzle migration, and keeps every existing row non-admin. Granting it fits the existing CLI in `server/src/admin.ts` (`npm run admin`), for instance a `make-admin <username>` command next to `reset-password` and `cut-off`. Reading the flag from the database on every request, rather than putting it in the JWT, means revoking it takes effect at once, which matches how `cutOff` and `tokenVersion` are checked today.

Use a header, not a cookie. Core sends CORS headers on every request, and `controller.getCorsHeaders` reflects the request's `Origin` together with `Access-Control-Allow-Credentials: true` (`src/matchmaker/controller.ts`, lines 13 to 44). A cookie-based session would therefore be sent, and its response readable, from any site. A bearer token in `localStorage` is only attached by code running on our own origin. The game client already stores the token there (`client/src/login.ts`), and since `/admin` is served from the same origin, the admin page can reuse it without a separate login.

Core also ships a `basicAuth` middleware in `router/index.ts`. It would work with a DB-backed `validate`, but it sends the password on every request and ignores the existing JWT, so it is the weaker fit here.

## Reaching the WorldRoom

The room is created once in `startServer` with `matchMaker.createRoom(WORLD_ROOM, {})`. From an HTTP handler there are three ways to reach it:

- `matchMaker.query({ name: WORLD_ROOM })` returns the room cache entries, each with a `roomId` (`src/MatchMaker.ts`, line 328). `matchMaker.getLocalRoomById(roomId)` then returns the live `Room` instance in this process (line 782). This needs no new module state.
- `matchMaker.remoteRoomCall(roomId, method, args)` (line 407) calls a method on the room. For a room in the same process it calls the method directly, after cloning `args` through JSON; for another process it goes over IPC. We run one process, so this adds nothing over `getLocalRoomById`.
- A module-level reference set in `WorldRoom.onCreate`. This works but is new global state that tests must reset.

The first is the smallest. Handlers should return 503 if the room is not found, since a request can arrive between `listen()` and `createRoom`.

## Listing and Kicking Players

`WorldRoom.onlinePlayers()` is already public and is "the one definition of online": connected clients plus dropped clients holding a reconnection seat, filtered to those with a player in the simulation. Each `client.auth` is the `{ id, username }` that `accountForToken` returned.

For kicking, `client.leave(CloseCode.CONSENTED)` is the path the room already uses for logouts in its tick loop. Core's `_onLeave` (`src/Room.ts`, line 2402) routes a `CONSENTED` close to `onLeave`, not `onDrop`, so `WorldRoom.onLeave` saves the player, removes them and tells friends they logged out. The close code also matters on the client: `client/src/main.ts` treats `CONSENTED` as a logout (forget the token, reload to the login screen), `TAKEN_OVER_CLOSE_CODE` as a take-over notice, and anything else as a drop it tries to rejoin from. A kick with any other code would bring the player straight back.

Two gaps need a new `WorldRoom` method rather than a bare `client.leave` from the handler:

- A dropped client sits in the private `dropped` map, not in `this.clients`, so `leave` does not reach it. The kick must call that entry's `seat.reject()`, as the tick loop does.
- `cutOff` is only checked in `onAuth`, at join. A kicked player can log in again at once, and cutting off an online player does not remove them. A "kick and cut off" action needs both steps.

Core's `Room.kickClient(sessionId, code)` (line 1661) exists but is marked `@internal`, "operator-only", and also only walks `this.clients`.

## Limits Found

- Routes are fixed at `listen()`: `bindRoutes` extends and binds the router once, so admin endpoints must be in the router before then.
- There is no router-wide auth hook; each admin endpoint must list the middleware in `use`. Grouping them in one `adminRoutes` object makes that hard to miss.
- CORS is permissive by default (reflected origin with credentials), which rules out cookie auth unless `matchMaker.controller.getCorsHeaders` is overridden.
- The tokens last 30 days (`issueToken`), and the admin page shares the game's token, so an admin's stolen game token is an admin token. `resetPassword` bumping `tokenVersion` is the existing way to revoke it.
- `@colyseus/admin` and `@colyseus/monitor` are referenced in core's comments (`dualModeEndpoints`) but are not installed.
