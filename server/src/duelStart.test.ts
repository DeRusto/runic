import { Client } from "@colyseus/sdk";
import {
  ACCEPT_TRADE_INTENT,
  CHAT,
  EVENTS,
  INVENTORY_SLOTS,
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
import { readSave, writeSave } from "./saves.ts";
import { duelStakes } from "./schema.ts";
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

async function joinWithStake(name: string, item: string) {
  const client = new Client(`http://localhost:${port}`);
  client.auth.token = await testToken(port, name);
  const id = accountNamed(name)!.id;
  const save = newSave(gate);
  save.inventory[0] = item;
  save.inventoryCounts = Array<number>(INVENTORY_SLOTS).fill(0);
  save.inventoryCounts[0] = 1;
  writeSave(id, save);
  const room = await client.join(WORLD_ROOM);
  const events: WorldEvent[] = [];
  room.onMessage(EVENTS, (batch: WorldEvent[]) => events.push(...batch));
  return { id, room, events, save };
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
