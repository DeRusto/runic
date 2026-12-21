import { Client } from "@colyseus/sdk";
import {
  ACCEPT_TRADE_INTENT,
  ATTACK_PLAYER_INTENT,
  MAX_XP,
  CHAT,
  EVENTS,
  FORFEIT_INTENT,
  INVENTORY_SLOTS,
  LOGOUT_INTENT,
  OFFER_TRADE_ITEM_INTENT,
  TOGGLE_DUEL_OPTION_INTENT,
  WORLD_ROOM,
  noDuelOptions,
  type WorldEvent,
} from "@runic/shared";
import { inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { accountNamed } from "./accounts.ts";
import { db } from "./db.ts";
import { newSave } from "./playerSave.ts";
import { readSave, writeDuelEnd, writeSave } from "./saves.ts";
import { duelStakes, duels } from "./schema.ts";
import { startServer } from "./server.ts";
import { freePort, testToken } from "./testToken.ts";
import { loadWorldRegion } from "./worldRegion.ts";

const port = await freePort();
let server: Awaited<ReturnType<typeof startServer>>;
const { tiles } = loadWorldRegion();
const gateY = tiles.findIndex((row) => row.some((tile) => tile.arenaGate));
const gate = { x: tiles[gateY]!.findIndex((tile) => tile.arenaGate), y: gateY };

beforeAll(async () => {
  server = await startServer(port);
});
afterAll(() => server.gracefullyShutdown(false));

async function enterWorld(client: Client) {
  const room = await client.join(WORLD_ROOM);
  const events: WorldEvent[] = [];
  room.onMessage(EVENTS, (batch: WorldEvent[]) => events.push(...batch));
  return { room, events };
}

async function joinWithStake(
  name: string,
  item: string,
  count = 1,
  changes: Partial<ReturnType<typeof newSave>> = {},
) {
  const client = new Client(`http://localhost:${port}`);
  client.auth.token = await testToken(port, name);
  const id = accountNamed(name)!.id;
  const save = { ...newSave(gate), ...changes };
  save.inventory[0] = item;
  save.inventoryCounts = Array<number>(INVENTORY_SLOTS).fill(0);
  save.inventoryCounts[0] = count;
  writeSave(id, save);
  return { id, client, save, ...(await enterWorld(client)) };
}

type Entrant = Awaited<ReturnType<typeof joinWithStake>>;

async function acceptWithStakes(
  one: Entrant,
  two: Entrant,
  oneName: string,
  twoName: string,
) {
  one.room.send(CHAT, `/duel ${twoName}`);
  await vi.waitFor(() =>
    expect(two.events).toContainEqual({
      type: "told",
      player: two.room.sessionId,
      line: `${oneName} wishes to duel with you.`,
    }),
  );
  two.room.send(CHAT, `/duel ${oneName}`);
  await vi.waitFor(() =>
    expect(one.events).toContainEqual({
      type: "tradeOpened",
      player: one.room.sessionId,
      with: twoName,
      duel: true,
    }),
  );
  for (const { room, save } of [one, two])
    room.send(OFFER_TRADE_ITEM_INTENT, {
      slot: 0,
      item: save.inventory[0],
      amount: 1,
    });
  one.room.send(TOGGLE_DUEL_OPTION_INTENT, "noRanged");
  for (const revision of [3, 4]) {
    await vi.waitFor(() =>
      expect(one.events).toContainEqual(
        expect.objectContaining({
          type: "tradeOffers",
          revision,
          player: one.room.sessionId,
        }),
      ),
    );
    one.room.send(ACCEPT_TRADE_INTENT, revision);
    await vi.waitFor(() =>
      expect(two.events).toContainEqual(
        expect.objectContaining({
          type: "tradeOffers",
          revision,
          theyAccepted: true,
          player: two.room.sessionId,
        }),
      ),
    );
    two.room.send(ACCEPT_TRADE_INTENT, revision);
  }
}

test("final Accept writes both held stakes and both saves while moving the duellists to a pen", async () => {
  const one = await joinWithStake("DuelAda", "herb");
  const two = await joinWithStake("DuelBob", "berry");
  await acceptWithStakes(one, two, "DuelAda", "DuelBob");
  for (const [player, opponent] of [
    [one, "DuelBob"],
    [two, "DuelAda"],
  ] as const) {
    await vi.waitFor(() =>
      expect(player.events).toContainEqual({
        type: "duelStarted",
        player: player.room.sessionId,
        opponent,
        options: { ...noDuelOptions(), noRanged: true },
      }),
    );
    const saved = readSave(player.id);
    expect(tiles[saved!.y]![saved!.x]).toMatchObject({
      duelPen: 1,
      blocks: false,
    });
    expect(saved?.inventory[0]).toBe("");
    expect(saved?.inventoryCounts?.[0]).toBe(0);
  }
  expect(
    db.select().from(duelStakes).orderBy(duelStakes.accountId).all(),
  ).toEqual([
    {
      accountId: one.id,
      opponentAccountId: two.id,
      stake: [{ item: "herb", count: 1 }],
    },
    {
      accountId: two.id,
      opponentAccountId: one.id,
      stake: [{ item: "berry", count: 1 }],
    },
  ]);
});

test("failure to hold the second stake leaves both inventories and positions intact", async () => {
  const one = await joinWithStake("DuelCam", "berry");
  const two = await joinWithStake("DuelDan", "herb");
  const before = [readSave(one.id), readSave(two.id)];
  // The final confirmer is saved first. Reject the other player's stake.
  db.run(
    sql.raw(`CREATE TEMP TRIGGER reject_stake BEFORE INSERT ON duel_stakes
    WHEN NEW.account_id = ${one.id} BEGIN SELECT RAISE(ABORT, 'stake rejected'); END`),
  );
  try {
    await acceptWithStakes(one, two, "DuelCam", "DuelDan");
    for (const player of [one, two]) {
      await vi.waitFor(() =>
        expect(player.events).toContainEqual({
          type: "told",
          player: player.room.sessionId,
          line: "The duel could not be saved. No stakes were taken.",
        }),
      );
      expect(player.events.some((e) => e.type === "duelStarted")).toBe(false);
    }
    expect([readSave(one.id), readSave(two.id)]).toEqual(before);
    expect(
      db
        .select()
        .from(duelStakes)
        .where(inArray(duelStakes.accountId, [one.id, two.id]))
        .all(),
    ).toEqual([]);
  } finally {
    db.run(sql`DROP TRIGGER reject_stake`);
  }
});

test("a rematch tells both players their previous stakes are still held", async () => {
  const one = await joinWithStake("DuelEve", "coins", 2);
  const two = await joinWithStake("DuelFay", "coins", 2);
  await acceptWithStakes(one, two, "DuelEve", "DuelFay");
  const accountIds = [one.id, two.id];
  await vi.waitFor(() =>
    expect(
      db
        .select()
        .from(duelStakes)
        .where(inArray(duelStakes.accountId, accountIds))
        .all(),
    ).toHaveLength(2),
  );
  // What a crash would leave: the held stakes and the saves written with them.
  const crashed = {
    stakes: db
      .select()
      .from(duelStakes)
      .where(inArray(duelStakes.accountId, accountIds))
      .all(),
    saves: accountIds.map((id) => readSave(id)!),
  };
  await Promise.all(
    [one, two].map(async ({ room, events }) => {
      await vi.waitFor(() =>
        expect(events).toContainEqual(
          expect.objectContaining({
            type: "duelStarted",
            player: room.sessionId,
          }),
        ),
      );
      const left = new Promise<void>((resolve) =>
        room.onLeave(() => resolve()),
      );
      room.send(LOGOUT_INTENT);
      await left;
    }),
  );

  // A logout mid-duel forfeits it, so put the crash's rows and saves back.
  await vi.waitFor(() =>
    expect(
      db
        .select()
        .from(duelStakes)
        .where(inArray(duelStakes.accountId, accountIds))
        .all(),
    ).toHaveLength(0),
  );
  db.insert(duelStakes).values(crashed.stakes).run();
  accountIds.forEach((id, i) => writeSave(id, crashed.saves[i]!));

  const returnedOne = { ...one, ...(await enterWorld(one.client)) };
  const returnedTwo = { ...two, ...(await enterWorld(two.client)) };
  const held = () =>
    db
      .select()
      .from(duelStakes)
      .where(inArray(duelStakes.accountId, [one.id, two.id]))
      .orderBy(duelStakes.accountId)
      .all();
  const before = held();
  expect(before).toHaveLength(2);
  expect(readSave(one.id)?.inventoryCounts?.[0]).toBe(1);
  expect(readSave(two.id)?.inventoryCounts?.[0]).toBe(1);
  await acceptWithStakes(returnedOne, returnedTwo, "DuelEve", "DuelFay");
  for (const player of [returnedOne, returnedTwo]) {
    await vi.waitFor(() =>
      expect(player.events).toContainEqual({
        type: "told",
        player: player.room.sessionId,
        line: "A stake from an earlier duel is still being held.",
      }),
    );
    expect(player.events.some((e) => e.type === "duelStarted")).toBe(false);
    expect(readSave(player.id)?.inventoryCounts?.[0]).toBe(1);
  }
  expect(held()).toEqual(before);
}, 10_000);

test("a win pays the winner both stakes, logs the duel and settles both held stakes in the database", async () => {
  const one = await joinWithStake("DuelGus", "herb", 1, {
    attackXp: MAX_XP,
    strengthXp: MAX_XP,
  });
  const two = await joinWithStake("DuelHal", "berry", 1, { health: 1 });
  await acceptWithStakes(one, two, "DuelGus", "DuelHal");
  await vi.waitFor(() =>
    expect(one.events).toContainEqual(
      expect.objectContaining({ type: "duelStarted" }),
    ),
  );
  one.room.send(ATTACK_PLAYER_INTENT, two.room.sessionId);
  await vi.waitFor(
    () =>
      expect(one.events).toContainEqual({
        type: "duelEnded",
        player: one.room.sessionId,
        opponent: "DuelHal",
        result: "won",
      }),
    { timeout: 15_000 },
  );
  expect(two.events).toContainEqual({
    type: "duelEnded",
    player: two.room.sessionId,
    opponent: "DuelGus",
    result: "lost",
  });

  const winner = readSave(one.id)!;
  expect(winner).toMatchObject(gate);
  expect(winner.inventory?.slice(0, 2).sort()).toEqual(["berry", "herb"]);
  const loser = readSave(two.id)!;
  expect(loser).toMatchObject(gate);
  expect(loser.health).toBeGreaterThan(1);
  expect(loser.inventory?.includes("berry")).toBe(false);
  expect(
    db
      .select()
      .from(duelStakes)
      .where(inArray(duelStakes.accountId, [one.id, two.id]))
      .all(),
  ).toEqual([]);
  const [logged] = db
    .select()
    .from(duels)
    .where(inArray(duels.accountId, [one.id, two.id]))
    .all();
  expect(logged).toMatchObject({
    opponentAccountId: logged!.accountId === one.id ? two.id : one.id,
    options: { ...noDuelOptions(), noRanged: true },
    result: "win",
    winnerAccountId: one.id,
  });
  const stakes = [logged!.stake, logged!.opponentStake].flat();
  expect(stakes).toEqual(
    expect.arrayContaining([
      { item: "herb", count: 1 },
      { item: "berry", count: 1 },
    ]),
  );
}, 20_000);

test("a forfeit over the wire pays the opponent and settles both held stakes in the database", async () => {
  const one = await joinWithStake("DuelKit", "herb", 1);
  const two = await joinWithStake("DuelLou", "berry", 1);
  await acceptWithStakes(one, two, "DuelKit", "DuelLou");
  await vi.waitFor(() =>
    expect(two.events).toContainEqual(
      expect.objectContaining({ type: "duelStarted" }),
    ),
  );
  two.room.send(FORFEIT_INTENT);
  await vi.waitFor(() =>
    expect(one.events).toContainEqual({
      type: "duelEnded",
      player: one.room.sessionId,
      opponent: "DuelLou",
      result: "won",
    }),
  );
  expect(readSave(one.id)).toMatchObject(gate);
  expect(readSave(one.id)!.inventory?.slice(0, 2).sort()).toEqual([
    "berry",
    "herb",
  ]);
  expect(readSave(two.id)).toMatchObject(gate);
  expect(
    db
      .select()
      .from(duelStakes)
      .where(inArray(duelStakes.accountId, [one.id, two.id]))
      .all(),
  ).toEqual([]);
}, 20_000);

test("a duel end that fails to log keeps both saves and both held stakes as they were", async () => {
  await testToken(port, "DuelIvy");
  await testToken(port, "DuelJon");
  const [ivy, jon] = ["DuelIvy", "DuelJon"].map(
    (name) => accountNamed(name)!.id,
  );
  const before = newSave(gate);
  writeSave(ivy!, before);
  writeSave(jon!, before);
  const stakes = [
    {
      accountId: ivy!,
      opponentAccountId: jon!,
      stake: [{ item: "herb", count: 1 }],
    },
    { accountId: jon!, opponentAccountId: ivy!, stake: [] },
  ];
  db.insert(duelStakes).values(stakes).run();
  db.run(
    sql.raw(`CREATE TEMP TRIGGER reject_duel BEFORE INSERT ON duels
    BEGIN SELECT RAISE(ABORT, 'duel rejected'); END`),
  );
  try {
    const paid = {
      ...before,
      inventory: ["herb", ...before.inventory!.slice(1)],
    };
    expect(() =>
      writeDuelEnd(
        {
          accountId: ivy!,
          opponentAccountId: jon!,
          stake: stakes[0]!.stake,
          opponentStake: [],
          options: noDuelOptions(),
          result: "win",
          winnerAccountId: ivy!,
        },
        paid,
        before,
      ),
    ).toThrow(/duel rejected/);
    expect(readSave(ivy!)?.inventory).toEqual(before.inventory);
    expect(readSave(jon!)?.inventory).toEqual(before.inventory);
    expect(
      db
        .select()
        .from(duelStakes)
        .where(inArray(duelStakes.accountId, [ivy!, jon!]))
        .orderBy(duelStakes.accountId)
        .all(),
    ).toEqual(stakes);
  } finally {
    db.run(sql`DROP TRIGGER reject_duel`);
  }
});
