import { createEndpoint, createMiddleware, matchMaker } from "@colyseus/core";
import { WORLD_ROOM } from "@runic/shared";
import { eq } from "drizzle-orm";
import { accountForToken } from "./accounts.ts";
import { db } from "./db.ts";
import { accounts } from "./schema.ts";
import type { WorldRoom } from "./WorldRoom.ts";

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
    return room.onlineForAdmin();
  },
);

/** Every `/api/admin/*` endpoint; each one lists `requireAdmin` in `use`. */
export const adminEndpoints = { online };
