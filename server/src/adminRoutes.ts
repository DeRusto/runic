import { createEndpoint, createMiddleware, matchMaker } from "@colyseus/core";
import { WORLD_ROOM } from "@runic/shared";
import { eq } from "drizzle-orm";
import { accountForToken } from "./accounts.ts";
import { db } from "./db.ts";
import { accounts } from "./schema.ts";
import type { WorldRoom } from "./WorldRoom.ts";
import { z } from "zod";

/** One server log line per admin command, which Coolify's log view keeps. */
export function logAdminCommand(
  admin: string,
  command: string,
  target: string,
) {
  console.log(
    `[admin] ${new Date().toISOString()} ${admin} ${command} ${target}`,
  );
}

/**
 * The admin behind a Bearer token. Not a cookie: Colyseus's CORS echoes any origin with
 * credentials. The flag is read on every request, so a revoke applies at once.
 */
const requireAdmin = createMiddleware(async (ctx) => {
  const token = ctx
    .getHeader("authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();
  const account = token ? await accountForToken(token) : null;
  if (!account) throw ctx.error(401, { message: "Log in to the game first" });
  const row = db
    .select({ isAdmin: accounts.isAdmin })
    .from(accounts)
    .where(eq(accounts.id, account.id))
    .get();
  if (!row?.isAdmin) throw ctx.error(403, { message: "Not an admin" });
  return { admin: account };
});

/** The live world room, or undefined between listen() and createRoom. */
async function worldRoom() {
  const [cached] = await matchMaker.query({ name: WORLD_ROOM });
  return cached
    ? (matchMaker.getLocalRoomById(cached.roomId) as WorldRoom | undefined)
    : undefined;
}

const online = createEndpoint(
  "/api/admin/online",
  { method: "GET", use: [requireAdmin] },
  async (ctx) => {
    const room = await worldRoom();
    if (!room) throw ctx.error(503, { message: "The world is not running" });
    const admins = new Set(
      db
        .select({ username: accounts.username })
        .from(accounts)
        .where(eq(accounts.isAdmin, true))
        .all()
        .map(({ username }) => username),
    );
    return room
      .onlineForAdmin()
      .map((player) => ({ ...player, admin: admins.has(player.username) }));
  },
);

/** Whether the account with this username in any case is an admin; undefined if there is none. */
function isAdminNamed(username: string) {
  return db
    .select({ isAdmin: accounts.isAdmin })
    .from(accounts)
    .where(eq(accounts.usernameLower, username.toLowerCase()))
    .get()?.isAdmin;
}

const kick = createEndpoint(
  "/api/admin/kick",
  {
    method: "POST",
    use: [requireAdmin],
    body: z.object({ username: z.string() }),
  },
  async (ctx) => {
    const { username } = ctx.body;
    // Only the CLI acts on an admin, so a stolen admin token can't lock out the rest.
    if (isAdminNamed(username))
      throw ctx.error(403, { message: "Admins can't be kicked from here" });
    const room = await worldRoom();
    if (!room) throw ctx.error(503, { message: "The world is not running" });
    const kicked = room.kick(username);
    if (!kicked) throw ctx.error(404, { message: `${username} isn't online` });
    logAdminCommand(ctx.context.admin.username, "kick", kicked);
    return { kicked };
  },
);

/** Every `/api/admin/*` endpoint; each one lists `requireAdmin` in `use`. */
export const adminEndpoints = { online, kick };
