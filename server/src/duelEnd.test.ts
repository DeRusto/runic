import {
  COINS,
  COMBAT_LOCK_TICKS,
  EMPTY_SLOT,
  INVENTORY_SLOTS,
  heldCount,
  type WorldEvent,
} from "@runic/shared";
import { beforeEach, expect, test } from "vitest";
import type { DuelEnd } from "./duels.ts";
import { newSave } from "./playerSave.ts";
import { Simulation } from "./simulation.ts";
import { ARENA_RESPAWN, arenaWith } from "./testArena.ts";

const GATE = { x: 2, y: 5 };

const TILES = arenaWith([
  { type: "duelPen", x: 4, y: 0, width: 4, height: 3 },
  { type: "duelPen", x: 8, y: 0, width: 4, height: 3 },
]);

let sim: Simulation;
let events: WorldEvent[];

const ann = () => sim.state.players.get("a")!;
const bob = () => sim.state.players.get("b")!;

/** Ticks `n` times, keeping every event, with `save` standing in for the room's commit. */
const ticks = (n = 1, save?: (end: DuelEnd) => boolean) => {
  for (let i = 0; i < n; i++) {
    sim.tick(save);
    events.push(...sim.events.splice(0));
  }
};
const told = (player: string) =>
  events.flatMap((e) =>
    e.type === "told" && e.player === player ? [e.line] : [],
  );
const held = (id: string, item: string) => {
  const { inventory, inventoryCounts } = sim.state.players.get(id)!;
  return heldCount([...inventory], [...inventoryCounts], item);
};

/** A save at the arena whose first slots hold `items`, each one of them unless it is coins. */
const saveWith = (items: [string, number][]) => {
  const save = newSave(ARENA_RESPAWN);
  save.inventory = Array<string>(INVENTORY_SLOTS).fill(EMPTY_SLOT);
  save.inventoryCounts = Array<number>(INVENTORY_SLOTS).fill(0);
  items.forEach(([item, count], slot) => {
    save.inventory![slot] = item;
    save.inventoryCounts![slot] = count;
  });
  return save;
};

/** Asks, answers, stakes the first slot of each of `stakers` and accepts both screens. */
const startStakedDuel = (stakers = ["a", "b"]) => {
  sim.trade("a", "b", "duel");
  sim.trade("b", "a", "duel");
  ticks();
  let revision = 0;
  for (const id of stakers) {
    const { inventory, inventoryCounts } = sim.state.players.get(id)!;
    if (!inventory[0]) continue;
    sim.offerTradeItem(id, 0, inventory[0], inventoryCounts[0]!);
    revision++;
  }
  for (const r of [revision, revision + 1]) {
    sim.acceptTrade("a", r);
    sim.acceptTrade("b", r);
  }
  events.push(...sim.events.splice(0));
};

/** Ann, with 3 herbs, and Bob, with 50 coins, each stake all of it. */
const startHerbAgainstCoins = () => {
  sim.addPlayer("a", saveWith([["herb", 3]]), "Ann");
  sim.addPlayer("b", saveWith([[COINS, 50]]), "Bob");
  startStakedDuel();
};

/** Ann attacks Bob, who has `health` left, until the duel ends. */
const annFinishesBob = (health = 1, save?: (end: DuelEnd) => boolean) => {
  bob().health = health;
  sim.queueAttackPlayer("a", "b");
  ticks(5, save);
};

beforeEach(() => {
  events = [];
  sim = new Simulation(TILES, () => 0);
});

test("the winner takes both stakes, and both come out at the arena gate with a line and an event", () => {
  startHerbAgainstCoins();
  expect(held("a", "herb")).toBe(0);
  expect(held("b", COINS)).toBe(0);

  annFinishesBob();

  expect(held("a", "herb")).toBe(3);
  expect(held("a", COINS)).toBe(50);
  expect(held("b", COINS)).toBe(0);
  expect(ann()).toMatchObject(GATE);
  expect(bob()).toMatchObject(GATE);
  expect(events).toContainEqual({
    type: "duelEnded",
    player: "a",
    opponent: "Bob",
    result: "won",
  });
  expect(events).toContainEqual({
    type: "duelEnded",
    player: "b",
    opponent: "Ann",
    result: "lost",
  });
  expect(told("a")).toContain("You win the duel against Bob.");
  expect(told("b")).toContain("You lose the duel against Ann.");
});

test("the loser skips death: nothing drops, gear, inventory and experience stay, prayers end and health is full", () => {
  sim.addPlayer("a", saveWith([[COINS, 10]]), "Ann");
  sim.addPlayer(
    "b",
    saveWith([
      [COINS, 20],
      ["herb", 4],
      ["copperSword", 1],
    ]),
    "Bob",
  );
  startStakedDuel();
  const gearBefore = bob().equipment.toJSON();
  bob().prayers.push("sureHand");
  const skillsBefore = { ...bob().skills };

  annFinishesBob();

  expect(bob().dead).toBe(false);
  expect(bob().health).toBe(bob().maxHealth);
  expect([...bob().prayers]).toEqual([]);
  expect(bob().equipment.toJSON()).toEqual(gearBefore);
  expect(held("b", "herb")).toBe(4);
  expect(held("b", "copperSword")).toBe(1);
  for (const [field, xp] of Object.entries(skillsBefore))
    expect(bob().skills[field as keyof typeof skillsBefore]).toBeGreaterThanOrEqual(xp); // prettier-ignore
  expect([...sim.state.groundItems.values()]).toEqual([]);
  expect(
    events.some((e) => e.type === "playerDied" || e.type === "playerRespawned"),
  ).toBe(false);
});

test("both at 0 health on the same tick is a draw, and each stake returns to its owner", () => {
  startHerbAgainstCoins();
  ann().health = 1;
  bob().health = 1;
  sim.queueAttackPlayer("a", "b");
  sim.queueAttackPlayer("b", "a");
  ticks(5);

  expect(held("a", "herb")).toBe(3);
  expect(held("a", COINS)).toBe(0);
  expect(held("b", COINS)).toBe(50);
  for (const player of [ann(), bob()]) {
    expect(player.health).toBe(player.maxHealth);
    expect(player).toMatchObject(GATE);
  }
  expect(events).toContainEqual({
    type: "duelEnded",
    player: "a",
    opponent: "Bob",
    result: "draw",
  });
  expect(told("b")).toContain(
    "The duel against Ann is a draw. Your stake is returned.",
  );
});

test("winnings that don't fit the inventory go to the bank", () => {
  sim.addPlayer(
    "a",
    saveWith(Array.from({ length: INVENTORY_SLOTS }, () => ["copperSword", 1])),
    "Ann",
  );
  sim.addPlayer("b", saveWith([[COINS, 50]]), "Bob");
  // Ann stakes nothing, so her inventory stays full.
  startStakedDuel(["b"]);

  annFinishesBob();

  expect(held("a", COINS)).toBe(0);
  const bankSlot = ann().bank.indexOf(COINS);
  expect(ann().bankCounts[bankSlot]).toBe(50);
  expect(told("a")).toContain(
    "What didn't fit in your inventory went to your bank.",
  );
});

test("the pen and both duellists are free for a new duel once it ends", () => {
  sim.addPlayer("a", saveWith([]), "Ann");
  sim.addPlayer("b", saveWith([]), "Bob");
  startStakedDuel();
  annFinishesBob();
  sim.queueAttackPlayer("a", "b");
  ticks();
  expect(told("a")).not.toContain("You can only attack your duel opponent.");
  ticks(COMBAT_LOCK_TICKS);

  startStakedDuel();
  expect(events.filter((e) => e.type === "duelStarted")).toHaveLength(4);
});

test("the room's commit receives the result, both stakes and the payout before anything changes hands", () => {
  startHerbAgainstCoins();
  const ends: DuelEnd[] = [];

  annFinishesBob(1, (end) => {
    ends.push(end);
    expect(held("a", COINS)).toBe(0);
    return true;
  });

  expect(ends).toHaveLength(1);
  const [end] = ends;
  expect(end!.winner).toBe("a");
  const annSide = end!.players.find(({ id }) => id === "a")!;
  const bobSide = end!.players.find(({ id }) => id === "b")!;
  expect(annSide.stake).toEqual([{ item: "herb", count: 3 }]);
  expect(bobSide.stake).toEqual([{ item: COINS, count: 50 }]);
  const { items, counts } = annSide.inventory;
  expect(heldCount(items, counts, COINS)).toBe(50);
  expect(heldCount(items, counts, "herb")).toBe(3);
  expect(heldCount(bobSide.inventory.items, bobSide.inventory.counts, COINS)).toBe(0); // prettier-ignore
  expect(held("a", COINS)).toBe(50);
});

test("a result that can't be saved pays nobody and leaves both stakes held", () => {
  startHerbAgainstCoins();

  annFinishesBob(1, () => false);

  for (const id of ["a", "b"])
    for (const item of ["herb", COINS]) expect(held(id, item)).toBe(0);
  for (const player of [ann(), bob()])
    expect([...player.bank].every((item) => item === EMPTY_SLOT)).toBe(true);
  expect(ann()).toMatchObject(GATE);
  expect(bob()).toMatchObject(GATE);
  for (const id of ["a", "b"])
    expect(told(id)).toContain(
      "The duel's result could not be saved. Both stakes are still held.",
    );
});
