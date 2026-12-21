import {
  COINS,
  COMBAT_LOCK_TICKS,
  EMPTY_SLOT,
  INVENTORY_SLOTS,
  forfeitRefusal,
  heldCount,
  type WorldEvent,
} from "@runic/shared";
import { beforeEach, expect, test } from "vitest";
import type { DuelEnd } from "./duels.ts";
import { newSave } from "./playerSave.ts";
import type { PlayerSave } from "./saves.ts";
import { Simulation } from "./simulation.ts";
import { ARENA_RESPAWN, arenaWith } from "./testArena.ts";

const GATE = { x: 2, y: 5 };
const TILES = arenaWith([
  { type: "duelPen", x: 4, y: 0, width: 4, height: 3 },
  { type: "duelPen", x: 8, y: 0, width: 4, height: 3 },
]);

let sim: Simulation;
let events: WorldEvent[];
let commits: DuelEnd[];

const player = (id: string) => sim.state.players.get(id)!;
const ticks = (n = 1) => {
  for (let i = 0; i < n; i++) {
    sim.tick((end) => {
      commits.push(end);
      return true;
    });
    events.push(...sim.events.splice(0));
  }
};
const told = (id: string) =>
  events.flatMap((e) => (e.type === "told" && e.player === id ? [e.line] : []));
const coins = (id: string) =>
  heldCount([...player(id).inventory], [...player(id).inventoryCounts], COINS);

const saveWith = (coinCount: number) => {
  const save = newSave(ARENA_RESPAWN);
  save.inventory = Array<string>(INVENTORY_SLOTS).fill(EMPTY_SLOT);
  save.inventoryCounts = Array<number>(INVENTORY_SLOTS).fill(0);
  save.inventory[0] = COINS;
  save.inventoryCounts[0] = coinCount;
  return save;
};

/** Ann and Bob each stake all their coins (50 and 30) and start a duel. */
const startStakedDuel = () => {
  sim.addPlayer("a", saveWith(50), "Ann");
  sim.addPlayer("b", saveWith(30), "Bob");
  sim.trade("a", "b", "duel");
  sim.trade("b", "a", "duel");
  ticks();
  sim.offerTradeItem("a", 0, COINS, 50);
  sim.offerTradeItem("b", 0, COINS, 30);
  for (const revision of [2, 3]) {
    sim.acceptTrade("a", revision);
    sim.acceptTrade("b", revision);
  }
  events.push(...sim.events.splice(0));
  expect(sim.inDuel("a")).toBe(true);
};

beforeEach(() => {
  events = [];
  commits = [];
  sim = new Simulation(TILES, () => 0);
});

test("forfeiting loses the stake to the opponent, who is paid like a winner, and both leave at the gate", () => {
  startStakedDuel();
  sim.forfeitDuel("b");
  ticks();

  expect(coins("a")).toBe(80);
  expect(coins("b")).toBe(0);
  expect(player("a")).toMatchObject(GATE);
  expect(player("b")).toMatchObject(GATE);
  expect(told("a")).toContain("You win the duel against Bob.");
  expect(told("b")).toContain("You lose the duel against Ann.");
  expect(events).toContainEqual({
    type: "duelEnded",
    player: "b",
    opponent: "Ann",
    result: "lost",
  });
  expect(commits).toHaveLength(1);
  expect(commits[0]!.winner).toBe("a");
  expect(sim.inDuel("a")).toBe(false);
});

test("a forfeit outside a duel does nothing", () => {
  sim.addPlayer("a", saveWith(5), "Ann");
  sim.forfeitDuel("a");
  ticks();
  expect(commits).toHaveLength(0);
  expect(coins("a")).toBe(5);
});

test("forfeitRefusal says you're not in a duel only outside one", () => {
  expect(forfeitRefusal(false)).toBe("You're not in a duel.");
  expect(forfeitRefusal(true)).toBeUndefined();
});

test("a disconnected duellist stays in the pen until their lock runs out, then forfeits", () => {
  startStakedDuel();
  const pen = { x: player("b").x, y: player("b").y };
  sim.lock("b");
  sim.dropPlayer("b");

  ticks(COMBAT_LOCK_TICKS - 1);
  expect(sim.inDuel("b")).toBe(true);
  expect(player("b")).toMatchObject(pen);

  ticks(2);
  expect(sim.inDuel("b")).toBe(false);
  expect(coins("a")).toBe(80);
  expect(player("b")).toMatchObject(GATE);
  expect(commits[0]!.winner).toBe("a");
});

test("a dropped duellist hit to 0 loses, and sees the result when they reconnect", () => {
  startStakedDuel();
  sim.lock("b");
  sim.dropPlayer("b");
  player("b").health = 1;
  sim.queueAttackPlayer("a", "b");
  ticks(5);
  expect(sim.inDuel("b")).toBe(false);
  expect(player("b")).toMatchObject(GATE);

  sim.reconnectPlayer("b");
  expect(sim.duelResultFor("b")).toEqual([
    { type: "duelEnded", player: "b", opponent: "Ann", result: "lost" },
    { type: "told", player: "b", line: "You lose the duel against Ann." },
  ]);
  expect(sim.duelResultFor("b")).toEqual([]);
});

test("a duellist who forfeited by lapse and logs in again gets the result at the gate with the stake settled", () => {
  startStakedDuel();
  sim.lock("b");
  sim.dropPlayer("b");
  ticks(COMBAT_LOCK_TICKS + 1);
  const save = sim.saveOf("b")!;
  sim.removePlayer("b");

  sim.addPlayer("b2", save, "Bob");
  expect(player("b2")).toMatchObject(GATE);
  expect(coins("b2")).toBe(0);
  expect(sim.duelResultFor("b2")).toEqual([
    { type: "duelEnded", player: "b2", opponent: "Ann", result: "lost" },
    { type: "told", player: "b2", line: "You lose the duel against Ann." },
  ]);
});

test("a connected duellist's result is not kept for a later login", () => {
  startStakedDuel();
  sim.forfeitDuel("b");
  ticks(2);
  expect(sim.duelResultFor("b")).toEqual([]);
});

test("a forfeiter keeps no wounds or prayers into the arena gate: they return at full health", () => {
  startStakedDuel();
  player("b").health = 10;
  sim.forfeitDuel("b");
  ticks();
  expect(player("b").health).toBe(player("b").maxHealth);
});

test("a duellist removed from the world mid-duel forfeits, and the opponent is paid", () => {
  startStakedDuel();
  let saved: PlayerSave | undefined;
  sim.removePlayer(
    "b",
    (save) => (saved = save),
    (end) => {
      commits.push(end);
      return true;
    },
  );
  expect(commits[0]!.winner).toBe("a");
  expect(coins("a")).toBe(80);
  expect(sim.inDuel("a")).toBe(false);
  expect(saved).toMatchObject(GATE);
  ticks(2);
});

test("a duellist taken over by a new login sees the result on it", () => {
  startStakedDuel();
  sim.removePlayer("b", undefined, () => true);
  sim.addPlayer("b2", saveWith(0), "Bob");
  expect(sim.duelResultFor("b2")).toContainEqual({
    type: "duelEnded",
    player: "b2",
    opponent: "Ann",
    result: "lost",
  });
});

test("a forfeit loses even when the opponent falls on the same tick", () => {
  startStakedDuel();
  player("b").health = 0;
  sim.forfeitDuel("a");
  ticks();
  expect(commits[0]!.winner).toBe("b");
  expect(coins("b")).toBe(80);
});

test("a duellist who reconnects into a running duel is told it started", () => {
  startStakedDuel();
  sim.lock("b");
  sim.dropPlayer("b");
  sim.reconnectPlayer("b");
  expect(sim.duelStateFor("b")).toEqual([
    {
      type: "duelStarted",
      player: "b",
      opponent: "Ann",
      options: expect.objectContaining({ noFood: false }),
    },
  ]);
  expect(sim.duelStateFor("a")).toHaveLength(1);
});

test("nothing is said about a duel to someone not in one", () => {
  sim.addPlayer("a", saveWith(5), "Ann");
  expect(sim.duelStateFor("a")).toEqual([]);
});

test("when both duellists leave before the next flush, each keeps their own result for their next login", () => {
  startStakedDuel();
  sim.removePlayer("a", undefined, () => true);
  sim.removePlayer("b", undefined, () => true);

  sim.addPlayer("a2", saveWith(0), "Ann");
  sim.addPlayer("b2", saveWith(0), "Bob");
  expect(sim.duelResultFor("a2")).toContainEqual(
    expect.objectContaining({ type: "duelEnded", result: "lost" }),
  );
  expect(sim.duelResultFor("b2")).toContainEqual(
    expect.objectContaining({ type: "duelEnded", result: "won" }),
  );
});

test("both duellists forfeiting on one tick is a draw and each stake returns to its owner", () => {
  startStakedDuel();
  sim.forfeitDuel("a");
  sim.forfeitDuel("b");
  ticks();
  expect(commits[0]!.winner).toBeUndefined();
  expect(coins("a")).toBe(50);
  expect(coins("b")).toBe(30);
});
