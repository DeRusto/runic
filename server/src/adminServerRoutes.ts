import { createEndpoint } from "@colyseus/core";
import { SERVER_LINE } from "@runic/shared";
import { logAdminCommand, requireAdmin, worldRoom } from "./adminRoutes.ts";
import { RESTART_WARNING_SECONDS, type Restart } from "./restart.ts";

const status = createEndpoint(
  "/api/admin/status",
  { method: "GET", use: [requireAdmin] },
  async (ctx) => {
    const room = await worldRoom();
    if (!room) throw ctx.error(503, { message: "The world is not running" });
    return {
      uptimeSeconds: process.uptime(),
      tick: room.sim.state.tick,
      /** Milliseconds since the epoch, or null before the first save. */
      lastSaveAt: room.lastSaveAt?.getTime() ?? null,
    };
  },
);

const saveNow = createEndpoint(
  "/api/admin/save",
  { method: "POST", use: [requireAdmin] },
  async (ctx) => {
    const room = await worldRoom();
    if (!room) throw ctx.error(503, { message: "The world is not running" });
    const saved = room.saveEveryone();
    logAdminCommand(
      ctx.context.admin.username,
      "save",
      `everyone (${saved} saved)`,
    );
    return { saved };
  },
);

/** The Server tab's `/api/admin/*` endpoints; each one lists `requireAdmin` in `use`. */
export function adminServerEndpoints(restart: Restart) {
  const restartServer = createEndpoint(
    "/api/admin/restart",
    { method: "POST", use: [requireAdmin] },
    async (ctx) => {
      const room = await worldRoom();
      if (!room) throw ctx.error(503, { message: "The world is not running" });
      // The combat lock doesn't hold a restart: the shutdown saves everyone and drops them.
      const started = restart.start((line) =>
        room.broadcast(SERVER_LINE, `Server: ${line}`),
      );
      if (!started)
        throw ctx.error(409, { message: "A restart is already counting down" });
      logAdminCommand(ctx.context.admin.username, "restart", "same build");
      return { restartingInSeconds: RESTART_WARNING_SECONDS };
    },
  );
  return { status, saveNow, restartServer };
}
