import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CloseCode, matchMaker } from "@colyseus/core";
import { Client, type Room } from "@colyseus/sdk";
import {
  CHAT,
  INVENTORY_SLOTS,
  MAX_CHAT_LENGTH,
  noDuelOptions,
  PRIVATE_LINE,
  SERVER_LINE,
  WORLD_ROOM,
} from "@runic/shared";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { accountNamed, setAdmin } from "./accounts.ts";
import { logAdminCommand } from "./adminRoutes.ts";
import { db } from "./db.ts";
import { duels, trades } from "./schema.ts";
import { readSave } from "./saves.ts";
import { startServer } from "./server.ts";
import { freePort, testToken } from "./testToken.ts";
import type { WorldRoom } from "./WorldRoom.ts";

const PORT = await freePort();
const dir = mkdtempSync(join(tmpdir(), "runic-admin-"));
let server: Awaited<ReturnType<typeof startServer>>;

beforeAll(async () => {
  vi.stubEnv("DATABASE_PATH", join(dir, "test.db"));
  server = await startServer(PORT);
});
afterAll(async () => {
  await server.gracefullyShutdown(false);
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

const online = (token?: string) =>
  fetch(`http://localhost:${PORT}/api/admin/online`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

/** A token for a new account that the admin CLI has granted admin. */
async function adminToken(username: string) {
  const token = await testToken(PORT, username);
  setAdmin(username, true);
  return token;
}

test("the online list refuses a missing or bad token", async () => {
  expect((await online()).status).toBe(401);
  expect((await online("garbage")).status).toBe(401);
});

test("the online list refuses an account that is not an admin", async () => {
  expect((await online(await testToken(PORT, "Plain"))).status).toBe(403);
});

test("an admin sees every online player", async () => {
  const token = await adminToken("Boss");
  const client = new Client(`http://localhost:${PORT}`);
  client.auth.token = await testToken(PORT, "Walker");
  const room = await client.join(WORLD_ROOM);

  const res = await online(token);
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual([
    { username: "Walker", dropped: false, admin: false },
  ]);
  await room.leave();
});

test("the Bearer scheme is read in any case and with extra spaces", async () => {
  const token = await adminToken("Spacey");
  const res = await fetch(`http://localhost:${PORT}/api/admin/online`, {
    headers: { authorization: `bearer   ${token}  ` },
  });
  expect(res.status).toBe(200);
});

test("revoking admin refuses the next request from the same token", async () => {
  const token = await adminToken("Former");
  expect((await online(token)).status).toBe(200);
  setAdmin("Former", false);
  expect((await online(token)).status).toBe(403);
});

test("an admin command writes one log line naming the admin, command and target", () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  logAdminCommand("Boss", "kick", "Walker");
  expect(log).toHaveBeenCalledOnce();
  expect(log.mock.calls[0]![0]).toMatch(
    /^\[admin\] \d{4}-\d\d-\d\dT[\d:.]+Z Boss kick Walker$/,
  );
  log.mockRestore();
});

/** Runs one admin command as the admin holding `token`. */
const command = (token: string, name: string, body: unknown) =>
  fetch(`http://localhost:${PORT}/api/admin/${name}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
const kick = (token: string, body: unknown) => command(token, "kick", body);

/** A logged-in player, waited for until the room has their character. */
async function joinAs(username: string, token?: string) {
  const client = new Client(`http://localhost:${PORT}`);
  client.auth.token = token ?? (await testToken(PORT, username));
  const room = await client.join(WORLD_ROOM);
  await vi.waitFor(() =>
    expect((room.state as any).players?.get(room.sessionId)).toBeDefined(),
  );
  return room;
}

const worldOf = (room: Room) =>
  matchMaker.getLocalRoomById(room.roomId) as WorldRoom;

test("the online list marks which players are admins", async () => {
  const token = await adminToken("Marker");
  const room = await joinAs("Marker", token);
  expect(await (await online(token)).json()).toEqual([
    { username: "Marker", dropped: false, admin: true },
  ]);
  await room.leave();
});

test("a kick saves the player and logs them out, so they don't rejoin, and is logged", async () => {
  const token = await adminToken("Kicker");
  const room = await joinAs("Kicked");
  const closed = new Promise<number>((resolve) => room.onLeave(resolve));
  const log = vi.spyOn(console, "log").mockImplementation(() => {});

  expect((await kick(token, { username: "kicked" })).status).toBe(200);
  expect(await closed).toBe(CloseCode.CONSENTED);
  // The client hears the close before the server's onLeave has saved.
  await vi.waitFor(() =>
    expect(readSave(accountNamed("Kicked")!.id)).toBeDefined(),
  );
  expect(await (await online(token)).json()).toEqual([]);
  expect(log.mock.calls.map(([line]) => line)).toContainEqual(
    expect.stringMatching(/ Kicker kick Kicked$/),
  );
  log.mockRestore();
});

test("a kick reaches a dropped player whom a combat lock holds", async () => {
  const token = await adminToken("Kicker2");
  const room = await joinAs("Held");
  const world = worldOf(room);
  world.sim.lock(room.sessionId);
  // The connection dies with no close handshake, as when the network goes.
  (world.clients.getById(room.sessionId)!.ref as any).terminate();
  await vi.waitFor(async () =>
    expect(await (await online(token)).json()).toEqual([
      { username: "Held", dropped: true, admin: false },
    ]),
  );

  expect((await kick(token, { username: "Held" })).status).toBe(200);
  await vi.waitFor(async () =>
    expect(await (await online(token)).json()).toEqual([]),
  );
});

test("an admin can't be kicked from the dashboard, the caller included", async () => {
  const token = await adminToken("Guard");
  const room = await joinAs("Guard", token);
  expect((await kick(token, { username: "Guard" })).status).toBe(403);
  expect(await (await online(token)).json()).toHaveLength(1);
  await room.leave();
});

test("kicking a player who isn't online, or with no username, is refused", async () => {
  const token = await adminToken("Kicker3");
  expect((await kick(token, { username: "Nobody" })).status).toBe(404);
  expect((await kick(token, {})).status).toBe(400);
});

test("kicking needs an admin", async () => {
  const token = await testToken(PORT, "NotBoss");
  expect((await kick(token, { username: "NotBoss" })).status).toBe(403);
});

const accountsMatching = async (token: string, search: string) =>
  (
    await fetch(
      `http://localhost:${PORT}/api/admin/accounts?search=${encodeURIComponent(search)}`,
      { headers: { authorization: `Bearer ${token}` } },
    )
  ).json();

const login = (username: string, password = "test-password") =>
  fetch(`http://localhost:${PORT}/api/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password }),
  });

/** Every log line written while `run` runs. */
async function logLinesOf(run: () => Promise<unknown>) {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  try {
    await run();
    return log.mock.calls.map(([line]) => String(line));
  } finally {
    log.mockRestore();
  }
}

test("all accounts lists every account matching the search, ignoring case, with its status", async () => {
  const token = await adminToken("ListBoss");
  await testToken(PORT, "List_Off");
  const room = await joinAs("List_On");
  expect(await accountsMatching(token, "LIST_")).toEqual([
    {
      username: "List_Off",
      online: false,
      cutOff: false,
      admin: false,
      lastOnlineAt: null,
    },
    {
      username: "List_On",
      online: true,
      cutOff: false,
      admin: false,
      lastOnlineAt: expect.any(String),
    },
  ]);
  expect(await accountsMatching(token, "listboss")).toEqual([
    {
      username: "ListBoss",
      online: false,
      cutOff: false,
      admin: true,
      lastOnlineAt: null,
    },
  ]);
  await room.leave();
});

test("all accounts needs an admin", async () => {
  const token = await testToken(PORT, "Snoop");
  const res = await fetch(`http://localhost:${PORT}/api/admin/accounts`, {
    headers: { authorization: `Bearer ${token}` },
  });
  expect(res.status).toBe(403);
});

test("cutting off an offline account bars its login, and restoring lets it back, each logged", async () => {
  const token = await adminToken("CutBoss");
  await testToken(PORT, "Sleeper");
  const lines = await logLinesOf(async () => {
    expect(
      (await command(token, "cut-off", { username: "sleeper" })).status,
    ).toBe(200);
    expect((await login("Sleeper")).status).toBe(403);
    expect(await accountsMatching(token, "sleeper")).toEqual([
      {
        username: "Sleeper",
        online: false,
        cutOff: true,
        admin: false,
        lastOnlineAt: null,
      },
    ]);
    expect(
      (await command(token, "restore", { username: "Sleeper" })).status,
    ).toBe(200);
    expect((await login("Sleeper")).status).toBe(200);
  });
  expect(lines).toContainEqual(
    expect.stringMatching(/ CutBoss cut-off Sleeper$/),
  );
  expect(lines).toContainEqual(
    expect.stringMatching(/ CutBoss restore Sleeper$/),
  );
});

test("cutting off an online player removes them at once", async () => {
  const token = await adminToken("CutBoss2");
  const room = await joinAs("Roamer");
  const closed = new Promise<number>((resolve) => room.onLeave(resolve));
  expect((await command(token, "cut-off", { username: "Roamer" })).status).toBe(
    200,
  );
  expect(await closed).toBe(CloseCode.CONSENTED);
  expect((await login("Roamer")).status).toBe(403);
});

test("resetting a password takes a new one within the rule and never logs it", async () => {
  const token = await adminToken("PassBoss");
  await testToken(PORT, "Forgetful");
  expect(
    (
      await command(token, "reset-password", {
        username: "Forgetful",
        password: "short",
      })
    ).status,
  ).toBe(400);
  const lines = await logLinesOf(async () =>
    expect(
      (
        await command(token, "reset-password", {
          username: "Forgetful",
          password: "brand-new-pass",
        })
      ).status,
    ).toBe(200),
  );
  expect((await login("Forgetful")).status).toBe(401);
  expect((await login("Forgetful", "brand-new-pass")).status).toBe(200);
  expect(lines).toEqual([
    expect.stringMatching(/ PassBoss reset-password Forgetful$/),
  ]);
});

test("cut off, restore and reset password are refused on an admin and on an unknown account", async () => {
  const token = await adminToken("Shield");
  await adminToken("Shielded");
  for (const name of ["cut-off", "restore", "reset-password"]) {
    const body = { password: "another-password" };
    expect(
      (await command(token, name, { ...body, username: "Shielded" })).status,
    ).toBe(403);
    expect(
      (await command(token, name, { ...body, username: "Shield" })).status,
    ).toBe(403);
    expect(
      (await command(token, name, { ...body, username: "Nobody" })).status,
    ).toBe(404);
  }
});

test("a broadcast reaches every online player as a server line, trimmed, and is logged", async () => {
  const token = await adminToken("Herald");
  const rooms = [await joinAs("Hearer1"), await joinAs("Hearer2")];
  const heard = rooms.map(
    (room) =>
      new Promise<string>((resolve) => room.onMessage(SERVER_LINE, resolve)),
  );
  const lines = await logLinesOf(async () =>
    expect(
      (await command(token, "broadcast", { message: "  back in five  " }))
        .status,
    ).toBe(200),
  );
  expect(await Promise.all(heard)).toEqual([
    "Server: back in five",
    "Server: back in five",
  ]);
  expect(lines).toEqual([
    expect.stringMatching(/ Herald broadcast back in five$/),
  ]);
  for (const room of rooms) await room.leave();
});

test("a broadcast that is empty or longer than player chat allows is refused", async () => {
  const token = await adminToken("Herald2");
  expect((await command(token, "broadcast", { message: "   " })).status).toBe(
    400,
  );
  expect(
    (
      await command(token, "broadcast", {
        message: "x".repeat(MAX_CHAT_LENGTH + 1),
      })
    ).status,
  ).toBe(400);
  expect((await command(token, "broadcast", {})).status).toBe(400);
});

test("broadcasting needs an admin", async () => {
  const token = await testToken(PORT, "Shouter");
  expect((await command(token, "broadcast", { message: "hi" })).status).toBe(
    403,
  );
});

const statusOf = async (token: string) =>
  (
    await fetch(`http://localhost:${PORT}/api/admin/status`, {
      headers: { authorization: `Bearer ${token}` },
    })
  ).json();

test("the status gives the uptime in seconds and the tick count, both growing", async () => {
  const token = await adminToken("Watcher");
  const before = await statusOf(token);
  await vi.waitFor(async () =>
    expect((await statusOf(token)).tick).toBeGreaterThan(before.tick),
  );
  const after = await statusOf(token);
  expect(after.uptimeSeconds).toBeGreaterThan(before.uptimeSeconds);
});

test("save now saves every online player, reports how many, sets the last save and is logged", async () => {
  const token = await adminToken("Saver");
  const room = await joinAs("Savee");
  const lines = await logLinesOf(async () => {
    const res = await command(token, "save", {});
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ saved: 1 });
  });
  expect(readSave(accountNamed("Savee")!.id)).toBeDefined();
  const { lastSaveAt } = await statusOf(token);
  expect(Date.now() - lastSaveAt).toBeLessThan(5000);
  expect(lines).toEqual([
    expect.stringMatching(/ Saver save everyone \(1 saved\)$/),
  ]);
  await room.leave();
});

test("the status and save now need an admin", async () => {
  const token = await testToken(PORT, "Nosy");
  const status = await fetch(`http://localhost:${PORT}/api/admin/status`, {
    headers: { authorization: `Bearer ${token}` },
  });
  expect(status.status).toBe(403);
  expect((await command(token, "save", {})).status).toBe(403);
});

test("restarting needs an admin", async () => {
  const token = await testToken(PORT, "Restarter0");
  expect((await command(token, "restart", {})).status).toBe(403);
});

/** Every server line and private line `room` hears from now on. */
function heardBy(room: Room) {
  const lines: string[] = [];
  room.onMessage(SERVER_LINE, (line: string) => lines.push(line));
  room.onMessage(PRIVATE_LINE, (line: string) => lines.push(line));
  return lines;
}

test("a private message reaches the named player alone as a server line, past their ignore list, and is logged", async () => {
  const token = await adminToken("Whisperer");
  const target = await joinAs("Listener");
  const bystander = await joinAs("Overhearer");
  const targetLines = heardBy(target);
  const bystanderLines = heardBy(bystander);
  target.send(CHAT, "/ignore Whisperer");
  await vi.waitFor(() => expect(targetLines).toHaveLength(1));

  const lines = await logLinesOf(async () =>
    expect(
      (
        await command(token, "message", {
          username: "listener",
          message: "  hello  ",
        })
      ).status,
    ).toBe(200),
  );
  await vi.waitFor(() =>
    expect(targetLines.at(-1)).toBe("Admin Whisperer: hello"),
  );
  // The bystander's own marker arriving shows nothing else reached them first.
  bystander.send(CHAT, "/r anything");
  await vi.waitFor(() => expect(bystanderLines).toHaveLength(1));
  expect(bystanderLines).toEqual(["You have nobody to reply to."]);
  expect(lines).toEqual([
    expect.stringMatching(/ Whisperer message Listener$/),
  ]);
  for (const room of [target, bystander]) await room.leave();
});

test("a private message leaves nobody to reply to", async () => {
  const token = await adminToken("Whisperer2");
  const target = await joinAs("Replier");
  const lines = heardBy(target);
  await command(token, "message", { username: "Replier", message: "hi" });
  await vi.waitFor(() => expect(lines).toHaveLength(1));
  target.send(CHAT, "/r thanks");
  await vi.waitFor(() =>
    expect(lines.at(-1)).toBe("You have nobody to reply to."),
  );
  await target.leave();
});

test("a private message to an offline or unknown player, or empty or too long, is refused", async () => {
  const token = await adminToken("Whisperer3");
  await testToken(PORT, "Absent");
  const send = (username: string, message: string) =>
    command(token, "message", { username, message }).then((res) => res.status);
  expect(await send("Absent", "hi")).toBe(404);
  expect(await send("Nobody", "hi")).toBe(404);
  const room = await joinAs("Present");
  expect(await send("Present", "   ")).toBe(400);
  expect(await send("Present", "x".repeat(MAX_CHAT_LENGTH + 1))).toBe(400);
  await room.leave();
});

test("sending a private message needs an admin", async () => {
  const token = await testToken(PORT, "Messenger");
  expect(
    (await command(token, "message", { username: "Messenger", message: "hi" }))
      .status,
  ).toBe(403);
});

const inspect = async (token: string, username: string) => {
  const res = await fetch(
    `http://localhost:${PORT}/api/admin/inspect?username=${encodeURIComponent(username)}`,
    { headers: { authorization: `Bearer ${token}` } },
  );
  return { status: res.status, body: await res.json() };
};

test("inspecting an online player reads their live state", async () => {
  const token = await adminToken("Inspector");
  const room = await joinAs("Inspected");
  const synced = (room.state as any).players.get(room.sessionId);
  const { status, body } = await inspect(token, "inspected");
  expect(status).toBe(200);
  expect(body.live).toBe(true);
  expect(body.player).toMatchObject({ x: synced.x, y: synced.y });
  expect(body.player.skills).toHaveProperty("Attack");
  expect(body.player.gear).toHaveProperty("weapon");
  expect(body.player.inventory).toHaveLength(INVENTORY_SLOTS);
  expect(body.recentTrades).toEqual([]);
  expect(body.recentDuels).toEqual([]);
  await room.leave();
});

test("inspecting an offline player reads their last save, in the same shape", async () => {
  const token = await adminToken("Inspector2");
  const room = await joinAs("Sleeper2");
  const live = (await inspect(token, "Sleeper2")).body.player;
  await room.leave();
  await vi.waitFor(async () =>
    expect((await inspect(token, "Sleeper2")).body.live).toBe(false),
  );
  expect((await inspect(token, "Sleeper2")).body.player).toEqual(live);
});

test("inspection shows the newest twenty completed trades from the player's side", async () => {
  const token = await adminToken("TradeAdmin");
  const room = await joinAs("Trader");
  const trader = accountNamed("Trader")!.id;
  await testToken(PORT, "Partner");
  const partner = accountNamed("Partner")!.id;
  const inspector = accountNamed("TradeAdmin")!.id;
  const offer = [{ item: "coins", count: 15 }];
  const otherOffer = [{ item: "birchLog", count: 2 }];
  const older = new Date("2026-12-15T12:00:00.000Z");
  const newer = new Date("2026-12-16T12:00:00.000Z");
  db.insert(trades)
    .values([
      {
        accountId: trader,
        otherAccountId: partner,
        tradedAt: older,
        offer: [],
        otherOffer: [],
      },
      ...Array.from({ length: 18 }, () => ({
        accountId: trader,
        otherAccountId: partner,
        tradedAt: older,
        offer,
        otherOffer,
      })),
      {
        accountId: partner,
        otherAccountId: trader,
        tradedAt: newer,
        offer,
        otherOffer,
      },
      {
        accountId: trader,
        otherAccountId: partner,
        tradedAt: older,
        offer,
        otherOffer: [],
      },
      {
        accountId: inspector,
        otherAccountId: partner,
        tradedAt: newer,
        offer,
        otherOffer,
      },
    ])
    .run();

  const { status, body } = await inspect(token, "Trader");
  expect(status).toBe(200);
  expect(body.recentTrades).toEqual([
    {
      tradedAt: newer.toISOString(),
      partner: "Partner",
      gave: otherOffer,
      received: offer,
    },
    {
      tradedAt: older.toISOString(),
      partner: "Partner",
      gave: offer,
      received: [],
    },
    ...Array.from({ length: 18 }, () => ({
      tradedAt: older.toISOString(),
      partner: "Partner",
      gave: offer,
      received: otherOffer,
    })),
  ]);
  await room.leave();
  await vi.waitFor(async () =>
    expect((await inspect(token, "Trader")).body.live).toBe(false),
  );
  expect((await inspect(token, "Trader")).body.recentTrades).toEqual(
    body.recentTrades,
  );
});

test("inspection shows the newest twenty duels from the player's side", async () => {
  const token = await adminToken("DuelAdmin");
  const room = await joinAs("Duellist");
  const duellist = accountNamed("Duellist")!.id;
  await testToken(PORT, "Rival");
  const rival = accountNamed("Rival")!.id;
  const stake = [{ item: "coins", count: 50 }];
  const opponentStake = [{ item: "birchLog", count: 2 }];
  const options = { ...noDuelOptions(), noFood: true };
  const older = new Date("2026-12-15T12:00:00.000Z");
  const newer = new Date("2026-12-16T12:00:00.000Z");
  const newest = new Date("2026-12-17T12:00:00.000Z");
  db.insert(duels)
    .values([
      ...Array.from({ length: 19 }, () => ({
        endedAt: older,
        accountId: duellist,
        opponentAccountId: rival,
        stake,
        opponentStake,
        options,
        result: "win" as const,
        winnerAccountId: duellist,
      })),
      {
        endedAt: newer,
        accountId: rival,
        opponentAccountId: duellist,
        stake: opponentStake,
        opponentStake: stake,
        options,
        result: "forfeit" as const,
        winnerAccountId: duellist,
      },
      {
        endedAt: newest,
        accountId: duellist,
        opponentAccountId: rival,
        stake,
        opponentStake,
        options,
        result: "draw" as const,
        winnerAccountId: null,
      },
    ])
    .run();

  const { status, body } = await inspect(token, "Duellist");
  expect(status).toBe(200);
  expect(body.recentDuels).toHaveLength(20);
  expect(body.recentDuels[0]).toEqual({
    endedAt: newest.toISOString(),
    opponent: "Rival",
    stake,
    opponentStake,
    options,
    result: "draw",
    winner: null,
  });
  expect(body.recentDuels[1]).toEqual({
    endedAt: newer.toISOString(),
    opponent: "Rival",
    stake,
    opponentStake,
    options,
    result: "forfeit",
    winner: "Duellist",
  });
  expect(body.recentDuels[2]).toMatchObject({
    endedAt: older.toISOString(),
    result: "win",
    winner: "Duellist",
  });
  await room.leave();
});

test("an account that never played has no player to inspect, and an unknown one is refused", async () => {
  const token = await adminToken("Inspector3");
  await testToken(PORT, "Newcomer");
  expect(await inspect(token, "Newcomer")).toEqual({
    status: 200,
    body: { live: false, player: null, recentTrades: [], recentDuels: [] },
  });
  expect((await inspect(token, "Nobody")).status).toBe(404);
});

test("inspecting needs an admin", async () => {
  const token = await testToken(PORT, "Peeker");
  expect((await inspect(token, "Peeker")).status).toBe(403);
});

// Last, since it leaves a countdown running; the server's own shutdown in afterAll cancels it.
test("a restart starts the countdown in every player's chat, refuses a second, and is logged", async () => {
  const token = await adminToken("Restarter");
  const room = await joinAs("Bystander");
  const heard = new Promise<string>((resolve) =>
    room.onMessage(SERVER_LINE, resolve),
  );
  const lines = await logLinesOf(async () =>
    expect((await command(token, "restart", {})).status).toBe(200),
  );
  expect(await heard).toBe("Server: Server restarting in 30 seconds");
  expect(lines).toEqual([
    expect.stringMatching(/ Restarter restart same build$/),
  ]);
  expect((await command(token, "restart", {})).status).toBe(409);
  await room.leave();
});
