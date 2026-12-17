import { Client, type Room } from "@colyseus/sdk";
import {
  CHAT,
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
