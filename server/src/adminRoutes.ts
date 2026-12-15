import { createEndpoint, createMiddleware, matchMaker } from "@colyseus/core";
import {
  isValidPassword,
  MAX_CHAT_LENGTH,
  PASSWORD_RULE,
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
export const requireAdmin = createMiddleware(async (ctx) => {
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
export async function worldRoom() {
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
        lastOnlineAt: accounts.lastOnlineAt,
      })
      .from(accounts)
      .orderBy(accounts.usernameLower)
      .all()
      .filter(({ usernameLower }) => usernameLower.includes(search))
      .map(({ username, cutOff, admin, lastOnlineAt }) => ({
        username,
        online: online.has(username),
        cutOff,
        admin,
        lastOnlineAt: lastOnlineAt?.toISOString() ?? null,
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

/** `message` trimmed, refusing one that is empty or longer than player chat allows. */
function chatMessage(
  message: string,
  refuse: (status: 400, body: { message: string }) => Error,
) {
  const text = message.trim();
  // Player chat's limit, so an admin's line fits the chat box like any other.
  if (!text || text.length > MAX_CHAT_LENGTH)
    throw refuse(400, {
      message: `A message is 1 to ${MAX_CHAT_LENGTH} characters`,
    });
  return text;
}

const broadcast = createEndpoint(
  "/api/admin/broadcast",
  {
    method: "POST",
    use: [requireAdmin],
    body: z.object({ message: z.string() }),
  },
  async (ctx) => {
    const message = chatMessage(ctx.body.message, ctx.error);
    const room = await worldRoom();
    if (!room) throw ctx.error(503, { message: "The world is not running" });
    room.sendServerLine(`Server: ${message}`);
    logAdminCommand(ctx.context.admin.username, "broadcast", message);
    return { sent: message };
  },
);

const privateMessage = createEndpoint(
  "/api/admin/message",
  {
    method: "POST",
    use: [requireAdmin],
    body: z.object({ username: z.string(), message: z.string() }),
  },
  async (ctx) => {
    const message = chatMessage(ctx.body.message, ctx.error);
    const account = accountRowNamed(ctx.body.username);
    if (!account)
      throw ctx.error(404, {
        message: `No account named ${ctx.body.username}`,
      });
    const room = await worldRoom();
    if (!room) throw ctx.error(503, { message: "The world is not running" });
    const admin = ctx.context.admin.username;
    if (!room.sendServerLine(`Admin ${admin}: ${message}`, account.username))
      throw ctx.error(404, { message: `${account.username} isn't online` });
    // The target only: what an admin says in private stays out of the log.
    logAdminCommand(admin, "message", account.username);
    return { sent: account.username };
  },
);

/** The `/api/admin/*` endpoints for players and accounts; each one lists `requireAdmin` in `use`. */
export const adminEndpoints = {
  online,
  kick,
  allAccounts,
  cutOffAccount,
  restoreAccount,
  resetAccountPassword,
  broadcast,
  privateMessage,
};
