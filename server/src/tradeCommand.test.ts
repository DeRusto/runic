import { matchMaker } from "@colyseus/core";
import { accountNamed } from "./accounts.ts";
import { sql } from "drizzle-orm";
import { readSave, writeSave } from "./saves.ts";
import { db } from "./db.ts";
import { trades } from "./schema.ts";
import type { WorldRoom } from "./WorldRoom.ts";
import { Client, type Room } from "@colyseus/sdk";
import {
  CHAT,
  ACCEPT_TRADE_INTENT,
  OFFER_TRADE_ITEM_INTENT,
  CLOSE_TRADE_INTENT,
  EVENTS,
  LOGOUT_INTENT,
  PRIVATE_LINE,
  WORLD_ROOM,
  type WorldEvent,
} from "@runic/shared";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { startServer } from "./server.ts";
import { freePort, testToken } from "./testToken.ts";

const PORT = await freePort();
let server: Awaited<ReturnType<typeof startServer>>;

type Player = {
  room: Room;
  lines: string[];
  events: WorldEvent[];
  chat: string[];
};

async function joinAs(name: string): Promise<Player> {
  const client = new Client(`http://localhost:${PORT}`);
  client.auth.token = await testToken(PORT, name);
  const room = await client.join(WORLD_ROOM);
  const player: Player = { room, lines: [], events: [], chat: [] };
  room.onMessage(PRIVATE_LINE, (line: string) => player.lines.push(line));
  room.onMessage(CHAT, ({ text }: { text: string }) => player.chat.push(text));
  // A `told` event is a private chat line too.
  room.onMessage(EVENTS, (events: WorldEvent[]) => {
    player.events.push(...events);
    for (const event of events)
      if (event.type === "told" && event.player === room.sessionId)
        player.lines.push(event.line);
  });
  return player;
}

let me: Player;
let them: Player;

beforeAll(async () => {
  server = await startServer(PORT);
  await testToken(PORT, "TrAway");
  me = await joinAs("TrMe");
  them = await joinAs("TrThem");
});
afterAll(() => server.gracefullyShutdown(false));
beforeEach(() => {
  for (const player of [me, them]) {
    player.lines.length = 0;
    player.events.length = 0;
  }
});

test("/duel gives the same name refusals as /trade, speaking of duelling", async () => {
  me.room.send(CHAT, "/duel");
  me.room.send(CHAT, "/duel Nobody99");
  me.room.send(CHAT, "/duel TrAway");
  me.room.send(CHAT, "/duel TrMe");
  await vi.waitFor(() =>
    expect(me.lines).toEqual([
      "Usage: /duel <name>",
      "There is no account named Nobody99.",
      "TrAway is not online.",
      "You can't duel with yourself.",
    ]),
  );
});

test("/duel away from the Duel Arena asks nobody", async () => {
  me.room.send(CHAT, "/duel trthem");
  await vi.waitFor(() =>
    expect(me.lines).toEqual(["You can only duel at the Duel Arena."]),
  );
  expect(them.lines).toEqual([]);
});

test("/forfeit outside a duel is refused with a private line", async () => {
  me.room.send(CHAT, "/forfeit");
  await vi.waitFor(() => expect(me.lines).toEqual(["You're not in a duel."]));
  expect(them.lines).toEqual([]);
});

const windowOpenFor = (player: Player) =>
  player.events.some(
    (e) => e.type === "tradeOpened" && e.player === player.room.sessionId,
  );
const windowClosedFor = (player: Player) =>
  player.events.some(
    (e) => e.type === "tradeClosed" && e.player === player.room.sessionId,
  );

test("each name refusal is a private line, as /follow's are", async () => {
  me.room.send(CHAT, "/trade");
  me.room.send(CHAT, "/trade Nobody99");
  me.room.send(CHAT, "/trade TrAway");
  me.room.send(CHAT, "/trade TrMe");
  await vi.waitFor(() =>
    expect(me.lines).toEqual([
      "Usage: /trade <name>",
      "There is no account named Nobody99.",
      "TrAway is not online.",
      "You can't trade with yourself.",
    ]),
  );
});

test("public chat leaves both trade windows open until a player closes the trade", async () => {
  me.room.send(CHAT, "/trade trthem");
  await vi.waitFor(() =>
    expect(them.lines).toEqual(["TrMe wishes to trade with you."]),
  );
  them.room.send(CHAT, "/trade TrMe");
  await vi.waitFor(() => {
    expect(windowOpenFor(me)).toBe(true);
    expect(windowOpenFor(them)).toBe(true);
  });
  me.room.send(CHAT, "Still trading?");
  them.room.send(CHAT, "Yes.");
  await vi.waitFor(() => {
    expect(them.chat).toContain("Still trading?");
    expect(me.chat).toContain("Yes.");
  });
  me.room.send(CLOSE_TRADE_INTENT);
  await vi.waitFor(() => {
    expect(windowClosedFor(me)).toBe(true);
    expect(windowClosedFor(them)).toBe(true);
  });
  expect(me.lines).toContain("You cancel the trade.");
  expect(them.lines).toContain("TrMe cancels the trade.");
});

test("logging out sends both players the cancellation before closing the connection", async () => {
  const leaving = await joinAs("TrLeaving");
  me.room.send(CHAT, "/trade TrLeaving");
  await vi.waitFor(() =>
    expect(leaving.lines).toContain("TrMe wishes to trade with you."),
  );
  leaving.room.send(CHAT, "/trade TrMe");
  await vi.waitFor(() => expect(windowOpenFor(leaving)).toBe(true));

  const disconnected = new Promise<void>((resolve) =>
    leaving.room.onLeave(() => resolve()),
  );
  leaving.room.send(LOGOUT_INTENT);
  await disconnected;
  expect(windowClosedFor(leaving)).toBe(true);
  expect(leaving.lines).toContain(
    "You chose to log out, so the trade is cancelled.",
  );
  await vi.waitFor(() => expect(windowClosedFor(me)).toBe(true));
  expect(me.lines).toContain(
    "TrLeaving chose to log out, so the trade is cancelled.",
  );
});

async function confirmTrade(ownItem: string, partnerItem: string) {
  const world = matchMaker.getLocalRoomById(me.room.roomId) as WorldRoom;
  for (const [client, item] of [
    [me, ownItem],
    [them, partnerItem],
  ] as const) {
    const player = world.sim.state.players.get(client.room.sessionId)!;
    player.inventory[0] = item;
    player.inventoryCounts[0] = 1;
  }
  me.room.send(CHAT, "/trade TrThem");
  await vi.waitFor(() =>
    expect(them.lines).toContain("TrMe wishes to trade with you."),
  );
  them.room.send(CHAT, "/trade TrMe");
  await vi.waitFor(() => expect(windowOpenFor(me)).toBe(true));
  me.room.send(OFFER_TRADE_ITEM_INTENT, { slot: 0, item: ownItem, amount: 1 });
  them.room.send(OFFER_TRADE_ITEM_INTENT, {
    slot: 0,
    item: partnerItem,
    amount: 1,
  });
  for (const screen of ["offer", "confirm"]) {
    await vi.waitFor(() =>
      expect(me.events).toContainEqual(
        expect.objectContaining({
          type: "tradeOffers",
          screen,
          yours: [{ item: ownItem, count: 1 }],
          theirs: [{ item: partnerItem, count: 1 }],
        }),
      ),
    );
    const offer = [...me.events]
      .reverse()
      .find((e) => e.type === "tradeOffers");
    if (offer?.type !== "tradeOffers") throw new Error("Missing offers");
    me.room.send(ACCEPT_TRADE_INTENT, offer.revision);
    await vi.waitFor(() =>
      expect(me.events).toContainEqual(
        expect.objectContaining({
          type: "tradeOffers",
          screen,
          accepted: true,
        }),
      ),
    );
    them.room.send(ACCEPT_TRADE_INTENT, offer.revision);
  }
}

test("a completed trade immediately saves both inventories and logs both offers", async () => {
  await confirmTrade("berry", "herb");
  await vi.waitFor(() => expect(windowClosedFor(me)).toBe(true));
  const mine = accountNamed("TrMe")!.id;
  const other = accountNamed("TrThem")!.id;
  expect(readSave(mine)?.inventory[0]).toBe("herb");
  expect(readSave(other)?.inventory[0]).toBe("berry");
  expect(db.select().from(trades).all()).toEqual([
    expect.objectContaining({
      tradedAt: expect.any(Date),
      accountId: other,
      otherAccountId: mine,
      offer: [{ item: "herb", count: 1 }],
      otherOffer: [{ item: "berry", count: 1 }],
    }),
  ]);
});

test("a rejected trade log rolls back both saves and tells both players", async () => {
  const world = matchMaker.getLocalRoomById(me.room.roomId) as WorldRoom;
  const accountIds = [accountNamed("TrMe")!.id, accountNamed("TrThem")!.id];
  const sessions = [me.room.sessionId, them.room.sessionId];
  const originalItems = ["herb", "berry"];
  for (const [index, session] of sessions.entries()) {
    const save = world.sim.saveOf(session)!;
    save.inventory[0] = originalItems[index]!;
    save.inventoryCounts![0] = 1;
    writeSave(accountIds[index]!, save);
  }
  const before = accountIds.map(readSave);
  const logs = db.select().from(trades).all();
  db.run(sql`CREATE TEMP TRIGGER reject_trade BEFORE INSERT ON trades
    BEGIN SELECT RAISE(ABORT, 'trade rejected'); END`);
  try {
    await confirmTrade("herb", "berry");
    await vi.waitFor(() => {
      for (const player of [me, them]) {
        expect(windowClosedFor(player)).toBe(true);
        expect(player.lines).toContain(
          "The trade could not be saved. No items changed hands.",
        );
      }
    });
    expect(sessions.map((id) => world.sim.saveOf(id)?.inventory[0])).toEqual(
      originalItems,
    );
    expect(accountIds.map(readSave)).toEqual(before);
    expect(db.select().from(trades).all()).toEqual(logs);
  } finally {
    db.run(sql`DROP TRIGGER reject_trade`);
  }
});
