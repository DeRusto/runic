import {
  parseRegion,
  TRADE_REQUEST_TICKS,
  type WorldEvent,
} from "@runic/shared";
import { beforeEach, expect, test } from "vitest";
import { Simulation } from "./simulation.ts";

// The respawn tile is (1,1), so new players start together; the east end is far from it.
const TILES = parseRegion(
  [
    "TTTTTTTTTTTTTTTTTTTTTTTT",
    "TR.....................T",
    "T......................T",
    "TTTTTTTTTTTTTTTTTTTTTTTT",
  ].join("\n"),
);

let sim: Simulation;
let events: WorldEvent[];

/** Ticks `n` times, keeping the trade's events and every told line. */
const ticks = (n: number) => {
  for (let i = 0; i < n; i++) {
    sim.tick();
    for (const event of sim.events.splice(0))
      if (["told", "tradeOpened", "tradeClosed"].includes(event.type))
        events.push(event);
  }
};
const told = (player: string) =>
  events.flatMap((e) =>
    e.type === "told" && e.player === player ? [e.line] : [],
  );
const opened = (player: string) =>
  events.filter((e) => e.type === "tradeOpened" && e.player === player);
const closed = (player: string) =>
  events.filter((e) => e.type === "tradeClosed" && e.player === player);

/** Walks `id` to the far end and waits for the walk. */
const walkAway = (id: string) => {
  sim.queueWalk(id, { x: 22, y: 1 });
  ticks(60);
  events = [];
};

beforeEach(() => {
  events = [];
  sim = new Simulation(TILES, () => 0);
  sim.addPlayer("a", undefined, "Ann");
  sim.addPlayer("b", undefined, "Bob");
});

test("a request tells the asked player who wishes to trade, and opens nothing yet", () => {
  sim.trade("a", "b");
  ticks(1);
  expect(told("b")).toEqual(["Ann wishes to trade with you."]);
  expect(opened("a")).toEqual([]);
  expect(opened("b")).toEqual([]);
});

test("answering opens one window for both once the answerer is next to the asker", () => {
  sim.trade("a", "b");
  ticks(1);
  sim.trade("b", "a");
  ticks(5);
  expect(opened("a")).toEqual([
    { type: "tradeOpened", player: "a", with: "Bob" },
  ]);
  expect(opened("b")).toEqual([
    { type: "tradeOpened", player: "b", with: "Ann" },
  ]);
  const [p, q] = ["a", "b"].map((id) => sim.state.players.get(id)!);
  expect(Math.max(Math.abs(p!.x - q!.x), Math.abs(p!.y - q!.y))).toBe(1);
});

test("the answerer walks to the asker from up to 4 tiles away, and the window opens on arrival", () => {
  sim.queueWalk("b", { x: 5, y: 1 });
  ticks(30);
  events = [];
  sim.trade("a", "b");
  sim.trade("b", "a");
  ticks(1);
  expect(opened("b")).toEqual([]);
  ticks(15);
  expect(opened("a")).toHaveLength(1);
  expect(opened("b")).toHaveLength(1);
});

test("a request lapses after 100 ticks, so an answer then is a new request", () => {
  sim.trade("a", "b");
  ticks(TRADE_REQUEST_TICKS);
  events = [];
  sim.trade("b", "a");
  ticks(5);
  expect(opened("a")).toEqual([]);
  expect(told("a")).toEqual(["Bob wishes to trade with you."]);
});

test("a request still stands a tick before it lapses", () => {
  sim.trade("a", "b");
  ticks(TRADE_REQUEST_TICKS - 1);
  sim.trade("b", "a");
  ticks(5);
  expect(opened("a")).toHaveLength(1);
});

test("a player more than 4 tiles away is refused, with a line to the asker", () => {
  walkAway("b");
  sim.trade("a", "b");
  ticks(1);
  expect(told("a")).toEqual(["Bob is too far away to trade with."]);
  expect(told("b")).toEqual([]);
});

test("exactly 4 tiles away counts as near, a diagonal counting one", () => {
  sim.queueWalk("b", { x: 5, y: 1 });
  ticks(30);
  events = [];
  sim.trade("a", "b");
  ticks(1);
  expect(told("a")).toEqual([]);
  expect(told("b")).toEqual(["Ann wishes to trade with you."]);
});

test("a player who isn't in the world is refused as not online", () => {
  sim.trade("a", "nobody");
  ticks(1);
  expect(told("a")).toEqual(["That player is not online."]);
});

test("trading with yourself is refused", () => {
  sim.trade("a", "a");
  ticks(1);
  expect(told("a")).toEqual(["You can't trade with yourself."]);
});

test("a combat lock on either side refuses the request, naming whose it is", () => {
  sim.lock("a");
  sim.trade("a", "b");
  ticks(1);
  expect(told("a")).toEqual(["You can't trade while in combat."]);
  events = [];
  sim.trade("b", "a");
  ticks(1);
  expect(told("b")).toEqual(["Ann is in combat."]);
});

test("a busy player on either side refuses the request", () => {
  sim.makeBusy("b", 20, { hittable: true });
  sim.trade("a", "b");
  ticks(1);
  expect(told("a")).toEqual(["Bob is busy."]);
  events = [];
  sim.trade("b", "a");
  ticks(1);
  expect(told("b")).toEqual(["You can't trade right now."]);
});

test("a player already trading is refused, and so is asking while trading", () => {
  sim.addPlayer("c", undefined, "Cy");
  sim.trade("a", "b");
  sim.trade("b", "a");
  ticks(5);
  events = [];
  sim.trade("c", "a");
  ticks(1);
  expect(told("c")).toEqual(["Ann is already trading."]);
  events = [];
  sim.trade("a", "c");
  ticks(1);
  expect(told("a")).toEqual(["You are already trading."]);
});

test("closing shuts the window for both, with a line each saying why", () => {
  sim.trade("a", "b");
  sim.trade("b", "a");
  ticks(5);
  events = [];
  sim.closeTrade("a");
  ticks(1);
  expect(closed("a")).toHaveLength(1);
  expect(closed("b")).toHaveLength(1);
  expect(told("a")).toEqual(["You cancel the trade."]);
  expect(told("b")).toEqual(["Ann cancels the trade."]);
});

test("closing with no trade open does nothing", () => {
  sim.closeTrade("a");
  ticks(1);
  expect(events).toEqual([]);
});

test("once closed, both can trade again", () => {
  sim.trade("a", "b");
  sim.trade("b", "a");
  ticks(5);
  sim.closeTrade("b");
  ticks(1);
  events = [];
  sim.trade("a", "b");
  ticks(1);
  expect(told("b")).toEqual(["Ann wishes to trade with you."]);
});

test("a disconnect closes the other player's window with a line", () => {
  sim.trade("a", "b");
  sim.trade("b", "a");
  ticks(5);
  events = [];
  sim.removePlayer("a");
  ticks(1);
  expect(closed("b")).toHaveLength(1);
  expect(told("b")).toEqual(["Ann left, so the trade is cancelled."]);
});

test("the asker walking off before the answer leaves nothing open", () => {
  sim.trade("a", "b");
  sim.removePlayer("a");
  events = [];
  sim.trade("b", "a");
  ticks(5);
  expect(opened("b")).toEqual([]);
});

test("an answerer who walks elsewhere before arriving opens no window", () => {
  sim.queueWalk("b", { x: 5, y: 1 });
  ticks(30);
  sim.trade("a", "b");
  sim.trade("b", "a");
  ticks(1);
  sim.queueWalk("b", { x: 5, y: 2 });
  ticks(20);
  expect(opened("a")).toEqual([]);
});

test("the asker logging out while the answerer walks over ends the walk without a crash", () => {
  sim.queueWalk("b", { x: 5, y: 1 });
  ticks(30);
  sim.trade("a", "b");
  sim.trade("b", "a");
  ticks(1);
  sim.removePlayer("a");
  expect(() => ticks(20)).not.toThrow();
  expect(opened("b")).toEqual([]);
});

test("the asker dropping while the answerer walks over opens no window", () => {
  sim.queueWalk("b", { x: 5, y: 1 });
  ticks(30);
  sim.trade("a", "b");
  sim.trade("b", "a");
  ticks(1);
  sim.dropPlayer("a");
  ticks(20);
  expect(opened("b")).toEqual([]);
  expect(opened("a")).toEqual([]);
});

test("an answerer whose walk survived a second answer still stops when its asker logs out", () => {
  sim.addPlayer("c", undefined, "Cy");
  sim.queueWalk("b", { x: 5, y: 1 });
  ticks(30);
  sim.trade("a", "b");
  sim.trade("b", "a");
  ticks(1);
  sim.trade("c", "b");
  sim.trade("b", "c");
  // A refused cast replaces the queued answer and keeps the walk toward Ann.
  sim.queueCast("b", { spell: "coinTurn", slot: 0 });
  ticks(1);
  sim.removePlayer("a");
  expect(() => ticks(20)).not.toThrow();
});

test("a stale walk toward an asker that a second answer replaced stops instead of following on", () => {
  sim.addPlayer("c", undefined, "Cy");
  sim.queueWalk("b", { x: 5, y: 1 });
  ticks(30);
  sim.trade("a", "b");
  sim.trade("b", "a");
  ticks(1);
  sim.trade("c", "b");
  sim.trade("b", "c");
  sim.queueCast("b", { spell: "coinTurn", slot: 0 });
  ticks(1);
  sim.queueWalk("a", { x: 20, y: 1 });
  ticks(40);
  const [x, y] = [sim.state.players.get("b")!.x, sim.state.players.get("a")!.x];
  expect(Math.abs(x - y)).toBeGreaterThan(1);
});

test("a stale walk toward a replaced asker takes no further step", () => {
  sim.addPlayer("c", undefined, "Cy");
  sim.queueWalk("b", { x: 5, y: 1 });
  ticks(30);
  sim.trade("a", "b");
  sim.trade("b", "a");
  ticks(1);
  sim.trade("c", "b");
  sim.trade("b", "c");
  sim.queueCast("b", { spell: "coinTurn", slot: 0 });
  const before = sim.state.players.get("b")!.x;
  ticks(6);
  expect(sim.state.players.get("b")!.x).toBe(before);
});

test("opening one window ends the opener's other walks, so closing it opens nothing else", () => {
  sim.addPlayer("c", undefined, "Cy");
  sim.queueWalk("b", { x: 5, y: 1 });
  ticks(30);
  sim.trade("a", "b");
  sim.trade("b", "a");
  ticks(1);
  sim.trade("b", "c");
  sim.trade("c", "b");
  ticks(20);
  events = [];
  sim.closeTrade("c");
  ticks(30);
  expect(opened("a")).toEqual([]);
});

test("an answerer who is hit on the way, taking a combat lock, stops walking and opens no window", () => {
  sim.queueWalk("b", { x: 5, y: 1 });
  ticks(30);
  sim.trade("a", "b");
  sim.trade("b", "a");
  ticks(1);
  sim.lock("b");
  const before = sim.state.players.get("b")!.x;
  ticks(20);
  expect(opened("a")).toEqual([]);
  expect(sim.state.players.get("b")!.x).toBe(before);
});

test("an asker dropped and then removed before the queued answer applies leaves the answerer still", () => {
  sim.queueWalk("b", { x: 5, y: 1 });
  ticks(30);
  sim.trade("a", "b");
  sim.trade("b", "a");
  sim.dropPlayer("a");
  ticks(1);
  sim.removePlayer("a");
  const before = sim.state.players.get("b")!.x;
  expect(() => ticks(10)).not.toThrow();
  expect(sim.state.players.get("b")!.x).toBe(before);
});

test("opening a window ends the walks of others toward either player, so closing it opens nothing else", () => {
  sim.addPlayer("c", undefined, "Cy");
  sim.queueWalk("b", { x: 5, y: 1 });
  ticks(30);
  sim.trade("a", "b");
  sim.trade("b", "a");
  ticks(1);
  sim.trade("a", "c");
  sim.trade("c", "a");
  ticks(20);
  events = [];
  sim.closeTrade("c");
  ticks(30);
  expect(opened("b")).toEqual([]);
});

test("a logout accepted this tick lets nobody step toward the leaver or open a window with them", () => {
  sim.queueWalk("b", { x: 3, y: 1 });
  ticks(30);
  sim.trade("a", "b");
  sim.trade("b", "a");
  sim.queueLogout("a");
  const before = sim.state.players.get("b")!.x;
  ticks(1);
  expect(sim.state.players.get("b")!.x).toBe(before);
  expect(opened("b")).toEqual([]);
});

test("an asker who dies while the answerer walks over ends the walk without a window", () => {
  sim.queueWalk("b", { x: 5, y: 1 });
  ticks(30);
  sim.trade("a", "b");
  sim.trade("b", "a");
  ticks(1);
  sim.state.players.get("a")!.dead = true;
  const before = sim.state.players.get("b")!.x;
  ticks(1);
  expect(sim.state.players.get("b")!.x).toBe(before);
  expect(opened("b")).toEqual([]);
});

test("requests left over from before a window opened don't reopen it after it closes", () => {
  sim.trade("a", "b");
  sim.trade("b", "a");
  sim.trade("b", "a");
  ticks(5);
  sim.closeTrade("a");
  ticks(1);
  events = [];
  sim.trade("a", "b");
  ticks(5);
  expect(opened("a")).toEqual([]);
  expect(told("b")).toEqual(["Ann wishes to trade with you."]);
});
