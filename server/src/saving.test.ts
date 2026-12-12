import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CloseCode, matchMaker } from "@colyseus/core";
import { Client, type Room } from "@colyseus/sdk";
import {
  ABILITY_BAR_INTENT,
  APPEARANCE_INTENT,
  EQUIP_INTENT,
  EVENTS,
  LOGOUT_INTENT,
  PIN_INTENT,
  STANCE_INTENT,
  QUEST_DONE,
  respawnTile,
  SAVE_INTERVAL_TICKS,
  TAKE_OFF_INTENT,
  TAKEN_OVER_CLOSE_CODE,
  TICK_MS,
  VISIT_INTENT,
  CHOOSE_INTENT,
  WALK_INTENT,
  WORLD_ROOM,
} from "@runic/shared";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { readSave } from "./saves.ts";
import { startServer } from "./server.ts";
import { freePort, testToken } from "./testToken.ts";
import type { WorldRoom } from "./WorldRoom.ts";
import { loadWorldRegion } from "./worldRegion.ts";

const PORT = await freePort();
const respawn = respawnTile(loadWorldRegion().tiles);
const folder = mkdtempSync(join(tmpdir(), "runic-saving-"));
let server: Awaited<ReturnType<typeof startServer>>;

beforeAll(async () => {
  vi.stubEnv("DATABASE_PATH", join(folder, "test.db"));
  server = await startServer(PORT);
});
afterAll(async () => {
  await server.gracefullyShutdown(false);
  vi.unstubAllEnvs();
  rmSync(folder, { recursive: true, force: true });
});

async function clientFor(name: string) {
  const client = new Client(`http://localhost:${PORT}`);
  client.auth.token = await testToken(PORT, name);
  return client;
}

async function joined(client: Client) {
  const room = await client.join(WORLD_ROOM);
  await vi.waitFor(() => expect(tileOf(room)).toBeDefined());
  return room;
}

function tileOf(room: Room) {
  const player = (room.state as any).players?.get(room.sessionId);
  return player && { x: player.x, y: player.y };
}

/** Walks one tile east of the respawn tile and waits for the server to say so. */
async function stepEast(room: Room) {
  const to = { x: respawn.x + 1, y: respawn.y };
  room.send(WALK_INTENT, to);
  await vi.waitFor(() => expect(tileOf(room)).toEqual(to), {
    timeout: TICK_MS * 6,
    interval: 20,
  });
  return to;
}

test("logging out leaves the game, and logging back in returns to the saved tile", async () => {
  const client = await clientFor("LogsOut");
  const room = await joined(client);
  const to = await stepEast(room);

  const closed = new Promise((resolve) => room.onLeave(resolve));
  room.send(LOGOUT_INTENT);
  expect(await closed).toBe(CloseCode.CONSENTED);

  expect(tileOf(await joined(client))).toEqual(to);
});

test("a second login saves and kicks the old connection, and takes over", async () => {
  const client = await clientFor("Twice");
  const old = await joined(client);
  const to = await stepEast(old);

  const kicked = new Promise((resolve) => old.onLeave(resolve));
  const fresh = await joined(client);
  expect(await kicked).toBe(TAKEN_OVER_CLOSE_CODE);

  expect(tileOf(fresh)).toEqual(to);
  await vi.waitFor(() =>
    expect((fresh.state as any).players.has(old.sessionId)).toBe(false),
  );
});

test("everyone online is saved every 100 ticks", async () => {
  const room = await joined(await clientFor("Saved"));
  const to = await stepEast(room);
  const world = matchMaker.getLocalRoomById(room.roomId) as WorldRoom;
  const { id } = world.clients.getById(room.sessionId)!.auth;
  expect(readSave(id)).toBeUndefined();

  world.sim.state.tick = SAVE_INTERVAL_TICKS - 1;
  await vi.waitFor(() => expect(readSave(id)).toMatchObject(to), {
    timeout: TICK_MS * 3,
    interval: 20,
  });
});

test("a clean shutdown saves everyone, and a restart brings them back", async () => {
  const client = await clientFor("Restart");
  const room = await joined(client);
  const to = await stepEast(room);
  const world = matchMaker.getLocalRoomById(room.roomId) as WorldRoom;
  const player = world.sim.state.players.get(room.sessionId)!;
  player.skills.herblawXp = 300;
  player.inventory[0] = "berry";
  player.inventoryCounts[0] = 13;

  await server.gracefullyShutdown(false);
  server = await startServer(PORT);

  const back = await joined(client);
  expect(tileOf(back)).toEqual(to);
  const saved = (back.state as any).players.get(back.sessionId);
  expect(saved.skills.herblawXp).toBe(300);
  expect(saved.inventory[0]).toBe("berry");
  expect(saved.inventoryCounts[0]).toBe(13);
  expect(saved.inventoryCounts[1]).toBe(0);
});

test("pins survive logging out, follow the player to another device, and new skills sync", async () => {
  const client = await clientFor("Pinner");
  const room = await joined(client);
  const synced = (r: Room) => (r.state as any).players.get(r.sessionId);
  expect(synced(room).skills.miningXp).toBe(0);
  expect(synced(room).skills.smithingXp).toBe(0);
  expect(synced(room).skills.blockingXp).toBe(0);
  expect(synced(room).skills.masteryXp).toBe(0);
  room.send(PIN_INTENT, { skill: "Attack", pinned: false });
  room.send(PIN_INTENT, { skill: "Blocking", pinned: true });
  const pinned = ["Strength", "Defense", "Herblaw", "Hitpoints", "Mining"];
  await vi.waitFor(
    () =>
      expect([...synced(room).pinnedSkills]).toEqual([...pinned, "Blocking"]),
    { timeout: TICK_MS * 3, interval: 20 },
  );

  const closed = new Promise((resolve) => room.onLeave(resolve));
  room.send(LOGOUT_INTENT);
  await closed;

  // A fresh client, as another device would be, with only the account in common.
  const device = new Client(`http://localhost:${PORT}`);
  device.auth.token = client.auth.token!;
  const back = await joined(device);
  expect([...synced(back).pinnedSkills]).toEqual([...pinned, "Blocking"]);
});
test("a stance chosen in the room is synced, and survives logging out", async () => {
  const client = await clientFor("Stancer");
  const room = await joined(client);
  const synced = (r: Room) => (r.state as any).players.get(r.sessionId);
  expect(synced(room).stance).toBe("balanced");
  room.send(STANCE_INTENT, "precise");
  await vi.waitFor(() => expect(synced(room).stance).toBe("precise"), {
    timeout: TICK_MS * 3,
    interval: 20,
  });

  const closed = new Promise((resolve) => room.onLeave(resolve));
  room.send(LOGOUT_INTENT);
  await closed;

  const back = await joined(client);
  expect(synced(back).stance).toBe("precise");
});

test("each style's stance, chosen in the room, is synced and survives logging out (#280)", async () => {
  const client = await clientFor("Bowyer");
  const room = await joined(client);
  const synced = (r: Room) => (r.state as any).players.get(r.sessionId);
  expect(synced(room).rangedStance).toBe("steady");
  room.send(STANCE_INTENT, "longrange");
  room.send(STANCE_INTENT, "forceful");
  await vi.waitFor(
    () =>
      expect(synced(room)).toMatchObject({
        rangedStance: "longrange",
        stance: "forceful",
      }),
    { timeout: TICK_MS * 3, interval: 20 },
  );

  const closed = new Promise((resolve) => room.onLeave(resolve));
  room.send(LOGOUT_INTENT);
  await closed;

  const back = await joined(client);
  expect(synced(back)).toMatchObject({
    rangedStance: "longrange",
    stance: "forceful",
  });
});

test("a color and skin tone chosen in the room are synced, and survive logging out", async () => {
  const client = await clientFor("Dyer");
  const room = await joined(client);
  const synced = (r: Room) => (r.state as any).players.get(r.sessionId);
  expect(synced(room)).toMatchObject({
    knightColor: "crimson",
    skinTone: "fair",
  });
  room.send(APPEARANCE_INTENT, "violet");
  room.send(APPEARANCE_INTENT, "olive");
  await vi.waitFor(
    () =>
      expect(synced(room)).toMatchObject({
        knightColor: "violet",
        skinTone: "olive",
      }),
    { timeout: TICK_MS * 3, interval: 20 },
  );

  const closed = new Promise((resolve) => room.onLeave(resolve));
  room.send(LOGOUT_INTENT);
  await closed;

  const back = await joined(client);
  expect(synced(back)).toMatchObject({
    knightColor: "violet",
    skinTone: "olive",
  });
});

test("a sword equipped over the network is synced, and worn again after logging back in", async () => {
  const client = await clientFor("Swordsman");
  const room = await joined(client);
  const world = matchMaker.getLocalRoomById(room.roomId) as WorldRoom;
  const me = world.sim.state.players.get(room.sessionId)!;
  me.inventory[0] = "copperSword";
  me.inventoryCounts[0] = 1;
  const synced = (r: Room) => (r.state as any).players.get(r.sessionId);

  room.send(EQUIP_INTENT, 0);
  await vi.waitFor(
    () => expect(synced(room).equipment.weapon).toBe("copperSword"),
    {
      timeout: TICK_MS * 3,
      interval: 20,
    },
  );
  expect(synced(room).inventory[0]).toBe("");

  const closed = new Promise((resolve) => room.onLeave(resolve));
  room.send(LOGOUT_INTENT);
  await closed;

  const back = await joined(client);
  expect(synced(back).equipment.weapon).toBe("copperSword");

  back.send(TAKE_OFF_INTENT, "weapon");
  await vi.waitFor(
    () => expect(synced(back).inventory[0]).toBe("copperSword"),
    {
      timeout: TICK_MS * 3,
      interval: 20,
    },
  );
  expect(synced(back).equipment.weapon).toBe("");
});

test("the Blacksmith's tools, asked for in conversation, reach the client with a told line, and survive logging out", async () => {
  const { tiles } = loadWorldRegion();
  const y = tiles.findIndex((row) =>
    row.some((tile) => tile.villager === "odo"),
  );
  const x = tiles[y]!.findIndex((tile) => tile.villager === "odo");
  const client = await clientFor("Toolman");
  const room = await joined(client);
  const world = matchMaker.getLocalRoomById(room.roomId) as WorldRoom;
  // Already beside the Blacksmith, so the test doesn't wait out the walk.
  Object.assign(world.sim.state.players.get(room.sessionId)!, { x: x - 1, y });
  const lines: unknown[] = [];
  let talking = false;
  room.onMessage(EVENTS, (events: { type: string }[]) => {
    lines.push(...events.filter(({ type }) => type === "told"));
    talking ||= events.some(({ type }) => type === "talk");
  });
  const synced = (r: Room) => (r.state as any).players.get(r.sessionId);
  const BOTH = ["pickaxe", "hammer"];

  room.send(VISIT_INTENT, { villager: "odo" });
  await vi.waitFor(() => expect(talking).toBe(true), {
    timeout: TICK_MS * 4,
    interval: 20,
  });
  expect([...synced(room).tools]).toEqual([]);
  // "Have you got any tools?"
  room.send(CHOOSE_INTENT, 2);
  await vi.waitFor(() => expect([...synced(room).tools]).toEqual(BOTH), {
    timeout: TICK_MS * 4,
    interval: 20,
  });
  await vi.waitFor(() =>
    expect(lines).toEqual([
      {
        type: "told",
        player: room.sessionId,
        line: "Odo gives you a pickaxe and a hammer.",
      },
    ]),
  );

  const closed = new Promise((resolve) => room.onLeave(resolve));
  room.send(LOGOUT_INTENT);
  await closed;

  const back = await joined(client);
  expect([...synced(back).tools]).toEqual(BOTH);
});

test("quest progress and points survive logging out, and a fresh account has none", async () => {
  const fresh = await joined(await clientFor("Unquested"));
  expect([...(fresh.state as any).players.get(fresh.sessionId).quests]).toEqual(
    [],
  );
  const client = await clientFor("Quester");
  const room = await joined(client);
  const world = matchMaker.getLocalRoomById(room.roomId) as WorldRoom;
  const me = world.sim.state.players.get(room.sessionId)!;
  me.quests.push("odoCopper");
  me.questStages.push(QUEST_DONE);
  me.questPoints = 1;
  const synced = (r: Room) => (r.state as any).players.get(r.sessionId);

  const closed = new Promise((resolve) => room.onLeave(resolve));
  room.send(LOGOUT_INTENT);
  await closed;

  const back = await joined(client);
  expect([...synced(back).quests]).toEqual(["odoCopper"]);
  expect([...synced(back).questStages]).toEqual([QUEST_DONE]);
  expect(synced(back).questPoints).toBe(1);
});

test("stack counts survive logging out, and clients see them change", async () => {
  const client = await clientFor("Stacker");
  const room = await joined(client);
  const world = matchMaker.getLocalRoomById(room.roomId) as WorldRoom;
  const player = world.sim.state.players.get(room.sessionId)!;
  player.inventory[2] = "herb";
  player.inventoryCounts[2] = 5;
  const synced = (r: Room) => (r.state as any).players.get(r.sessionId);
  await vi.waitFor(() => expect(synced(room).inventoryCounts[2]).toBe(5), {
    timeout: TICK_MS * 3,
    interval: 20,
  });

  const closed = new Promise((resolve) => room.onLeave(resolve));
  room.send(LOGOUT_INTENT);
  await closed;

  const back = await joined(client);
  expect(synced(back).inventory[2]).toBe("herb");
  expect(synced(back).inventoryCounts[2]).toBe(5);
});

test("only valid ability bar edits sync and the saved bar returns on another device", async () => {
  const client = await clientFor("Shortcuts");
  const room = await joined(client);
  const slots = (r: Room) => [
    ...r.state.players.get(r.sessionId).shortcuts.abilitySlots,
  ];
  expect(slots(room)).toEqual(Array(10).fill(""));

  room.send(ABILITY_BAR_INTENT, { slot: 0, entry: "airDart" });
  room.send(ABILITY_BAR_INTENT, { slot: 1, entry: "berry" });
  room.send(ABILITY_BAR_INTENT, { slot: 1, entry: "unknown" });
  room.send(ABILITY_BAR_INTENT, { slot: 0, from: 1 });
  room.send(ABILITY_BAR_INTENT, { slot: 2, entry: "mightPotion" });
  room.send(ABILITY_BAR_INTENT, { slot: 2 });
  const expected = ["berry", "airDart", ...Array(8).fill("")];
  await vi.waitFor(() => expect(slots(room)).toEqual(expected));

  const closed = new Promise((resolve) => room.onLeave(resolve));
  room.send(LOGOUT_INTENT);
  await closed;

  const device = new Client(`http://localhost:${PORT}`);
  device.auth.token = client.auth.token!;
  const back = await joined(device);
  expect(slots(back)).toEqual(expected);
});
