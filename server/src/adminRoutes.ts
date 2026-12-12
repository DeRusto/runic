import { createEndpoint, createMiddleware, matchMaker } from "@colyseus/core";
import {
  isValidPassword,
  MAX_CHAT_LENGTH,
  PASSWORD_RULE,
  SERVER_LINE,
  WORLD_ROOM,
} from "@runic/shared";
import { eq } from "drizzle-orm";
import { accountForToken, cutOff, resetPassword, restore } from "./accounts.ts";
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

/** The account with this username in any case, or undefined. */
function accountRowNamed(username: string) {
  return db
    .select({ username: accounts.username, isAdmin: accounts.isAdmin })
    .from(accounts)
    .where(eq(accounts.usernameLower, username.toLowerCase()))
    .get();
}

// Only the CLI acts on an admin, so a stolen admin token can't lock out the rest.
const ADMIN_REFUSAL = {
  message: "Admins can only be changed from the server's command line",
};

/** The named account's own username, refusing an unknown account or an admin. */
function nonAdminNamed(
  username: string,
  refuse: (status: 403 | 404, body: { message: string }) => Error,
) {
  const account = accountRowNamed(username);
  if (!account) throw refuse(404, { message: `No account named ${username}` });
  if (account.isAdmin) throw refuse(403, ADMIN_REFUSAL);
  return account.username;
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
    if (accountRowNamed(username)?.isAdmin) throw ctx.error(403, ADMIN_REFUSAL);
    const room = await worldRoom();
    if (!room) throw ctx.error(503, { message: "The world is not running" });
    const kicked = room.kick(username);
    if (!kicked) throw ctx.error(404, { message: `${username} isn't online` });
    logAdminCommand(ctx.context.admin.username, "kick", kicked);
    return { kicked };
  },
);

const allAccounts = createEndpoint(
  "/api/admin/accounts",
  {
    method: "GET",
    use: [requireAdmin],
    query: z.object({ search: z.string().optional() }),
  },
  async (ctx) => {
    const search = (ctx.query?.search ?? "").toLowerCase();
    const online = new Set(
      (await worldRoom())?.onlineForAdmin().map(({ username }) => username),
    );
    // Filtered here, not with LIKE, where an underscore in a username would be a wildcard.
    return db
      .select({
        username: accounts.username,
        usernameLower: accounts.usernameLower,
        cutOff: accounts.cutOff,
        admin: accounts.isAdmin,
      })
      .from(accounts)
      .orderBy(accounts.usernameLower)
      .all()
      .filter(({ usernameLower }) => usernameLower.includes(search))
      .map(({ username, cutOff, admin }) => ({
        username,
        online: online.has(username),
        cutOff,
        admin,
      }));
  },
);

const cutOffAccount = createEndpoint(
  "/api/admin/cut-off",
  {
    method: "POST",
    use: [requireAdmin],
    body: z.object({ username: z.string() }),
  },
  async (ctx) => {
    const username = nonAdminNamed(ctx.body.username, ctx.error);
    cutOff(username);
    // Cut-off is checked only when joining, so an online player is removed here.
    (await worldRoom())?.kick(username);
    logAdminCommand(ctx.context.admin.username, "cut-off", username);
    return { cutOff: username };
  },
);

const restoreAccount = createEndpoint(
  "/api/admin/restore",
  {
    method: "POST",
    use: [requireAdmin],
    body: z.object({ username: z.string() }),
  },
  async (ctx) => {
    const username = nonAdminNamed(ctx.body.username, ctx.error);
    restore(username);
    logAdminCommand(ctx.context.admin.username, "restore", username);
    return { restored: username };
  },
);

const resetAccountPassword = createEndpoint(
  "/api/admin/reset-password",
  {
    method: "POST",
    use: [requireAdmin],
    body: z.object({ username: z.string(), password: z.string() }),
  },
  async (ctx) => {
    const username = nonAdminNamed(ctx.body.username, ctx.error);
    if (!isValidPassword(ctx.body.password))
      throw ctx.error(400, { message: PASSWORD_RULE });
    await resetPassword(username, ctx.body.password);
    // The password itself is never logged.
    logAdminCommand(ctx.context.admin.username, "reset-password", username);
    return { reset: username };
  },
);

const broadcast = createEndpoint(
  "/api/admin/broadcast",
  {
    method: "POST",
    use: [requireAdmin],
    body: z.object({ message: z.string() }),
  },
  async (ctx) => {
    const message = ctx.body.message.trim();
    // Player chat's limit, so a broadcast fits the chat box like any line.
    if (!message || message.length > MAX_CHAT_LENGTH)
      throw ctx.error(400, {
        message: `A broadcast is 1 to ${MAX_CHAT_LENGTH} characters`,
      });
    const room = await worldRoom();
    if (!room) throw ctx.error(503, { message: "The world is not running" });
    room.broadcast(SERVER_LINE, `Server: ${message}`);
    logAdminCommand(ctx.context.admin.username, "broadcast", message);
    return { sent: message };
  },
);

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

/** Every `/api/admin/*` endpoint; each one lists `requireAdmin` in `use`. */
export const adminEndpoints = {
  online,
  kick,
  allAccounts,
  cutOffAccount,
  restoreAccount,
  resetAccountPassword,
  broadcast,
  status,
  saveNow,
};
