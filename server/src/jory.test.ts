import {
  givesCurrentTier,
  INVENTORY_SLOTS,
  JORY_STAY_TICKS,
  PICKPOCKETS,
  parseRegion,
  xpForLevel,
  type WorldEvent,
} from "@runic/shared";
import { describe, expect, test } from "vitest";
import { Simulation } from "./simulation.ts";

/** The square (J), Pickstead (7) and Brackwater (8) share a road. */
const TILES = parseRegion(
  [
    "TTTTTTTTTTTTTTTT",
    "TR.J.........7.T",
    "T.......8......T",
    "TTTTTTTTTTTTTTTT",
  ].join("\n"),
);
const SQUARE = { x: 3, y: 1 };
const PICKSTEAD = { x: 13, y: 1 };
const BRACKWATER = { x: 8, y: 2 };

/** A roll that walks evenly through 0..1, so every draw differs from the last. */
const steppingRolls = () => {
  let roll = 0;
  return () => (roll = (roll + 0.381966) % 1);
};

/** A player at (1,1) holding these [item, count] stacks from slot 0. */
function withPlayer(
  random: () => number,
  stacks: [string, number][] = [],
  thievingXp = 0,
  at = { x: 1, y: 1 },
) {
  const sim = new Simulation(TILES, random);
  const inventory = Array<string>(INVENTORY_SLOTS).fill("");
  const inventoryCounts = Array<number>(INVENTORY_SLOTS).fill(0);
  stacks.forEach(([item, count], slot) => {
    inventory[slot] = item;
    inventoryCounts[slot] = count;
  });
  sim.addPlayer("a", {
    ...at,
    defenseXp: 0,
    herblawXp: 0,
    hitpointsXp: 4050,
    thievingXp,
    health: 1000,
    inventory,
    inventoryCounts,
  });
  return sim;
}

const me = (sim: Simulation) => sim.state.players.get("a")!;
const jory = (sim: Simulation) => sim.state.jory;
const listOf = (sim: Simulation) =>
  [...jory(sim).gets].map((get, at) => ({
    give: { item: jory(sim).gives[at], count: jory(sim).giveCounts[at] },
    get: { item: get, count: jory(sim).getCounts[at] },
  }));
const held = (sim: Simulation, item: string) =>
  [...me(sim).inventory].reduce(
    (total, at, slot) =>
      total + (at === item ? me(sim).inventoryCounts[slot]! : 0),
    0,
  );

function runTicks(sim: Simulation, ticks: number) {
  const events: WorldEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    sim.tick();
    events.push(...sim.events.splice(0));
  }
  return events;
}
const lines = (events: WorldEvent[]) =>
  events.flatMap((event) => (event.type === "told" ? [event.line] : []));

/** Walks the player to Jory with Barter, and runs until the window opens. */
function openBarter(sim: Simulation) {
  sim.queueVisit("a", "jory", "openBarter");
  const events = runTicks(sim, 2);
  expect(events).toContainEqual({ type: "barterOpened", player: "a" });
}

describe("Jory's round", () => {
  test("he starts at the village square, on its stop", () => {
    const sim = withPlayer(steppingRolls());
    expect(jory(sim)).toMatchObject({ stop: "villageSquare", ...SQUARE });
  });

  test("he stays his whole stay, then moves on to Pickstead", () => {
    const sim = withPlayer(steppingRolls());
    runTicks(sim, JORY_STAY_TICKS - 1);
    expect(jory(sim)).toMatchObject({ stop: "villageSquare" });
    runTicks(sim, 1);
    expect(jory(sim)).toMatchObject({ stop: "pickstead", ...PICKSTEAD });
  });

  test("he stays equally long in Pickstead and Brackwater before returning to the square", () => {
    const sim = withPlayer(steppingRolls());
    runTicks(sim, JORY_STAY_TICKS * 2 - 1);
    expect(jory(sim)).toMatchObject({ stop: "pickstead", ...PICKSTEAD });
    const picksteadList = listOf(sim);
    runTicks(sim, 1);
    expect(jory(sim)).toMatchObject({ stop: "brackwater", ...BRACKWATER });
    expect(listOf(sim)).not.toEqual(picksteadList);
    runTicks(sim, JORY_STAY_TICKS - 1);
    expect(jory(sim)).toMatchObject({ stop: "brackwater", ...BRACKWATER });
    runTicks(sim, 1);
    expect(jory(sim)).toMatchObject({ stop: "villageSquare", ...SQUARE });
  });

  test("he stands in one place at a time: the stop he left can be walked on", () => {
    const sim = withPlayer(steppingRolls());
    sim.queueWalk("a", { x: 5, y: 1 });
    runTicks(sim, 10);
    // He blocks the square, so the walk went round him.
    expect(me(sim)).toMatchObject({ x: 5, y: 1 });
    runTicks(sim, JORY_STAY_TICKS);
    sim.queueWalk("a", SQUARE);
    runTicks(sim, 6);
    expect(me(sim)).toMatchObject(SQUARE);
  });

  test("a visit finds him where he stands now", () => {
    const sim = withPlayer(steppingRolls());
    runTicks(sim, JORY_STAY_TICKS);
    sim.queueVisit("a", "jory");
    const events = runTicks(sim, 26);
    expect(events).toContainEqual(
      expect.objectContaining({ type: "talk", villager: "jory" }),
    );
    expect(Math.abs(me(sim).x - PICKSTEAD.x)).toBeLessThanOrEqual(1);
  });
});

describe("Jory's barter list", () => {
  test("each arrival draws a new list of swaps", () => {
    const sim = withPlayer(steppingRolls());
    const first = listOf(sim);
    const arrival = jory(sim).arrival;
    expect(first.length).toBeGreaterThan(0);
    runTicks(sim, JORY_STAY_TICKS);
    expect(jory(sim).arrival).toBe(arrival + 1);
    expect(listOf(sim)).not.toEqual(first);
  });

  test("no list ever gives a current-tier bar or piece of gear", () => {
    const sim = withPlayer(steppingRolls());
    for (let stay = 0; stay < 40; stay++) {
      for (const { get } of listOf(sim))
        expect(givesCurrentTier(get.item!)).toBe(false);
      runTicks(sim, JORY_STAY_TICKS);
    }
  });

  test("no swap asks for or gives coins", () => {
    const sim = withPlayer(steppingRolls());
    for (const { give, get } of listOf(sim)) {
      expect(give.item).not.toBe("coins");
      expect(get.item).not.toBe("coins");
    }
  });
});

describe("bartering", () => {
  /** A sim whose first swap the player can pay for, with its swap. */
  function ready() {
    const probe = withPlayer(steppingRolls());
    const [swap] = listOf(probe);
    const sim = withPlayer(steppingRolls(), [
      [swap!.give.item!, swap!.give.count!],
    ]);
    return { sim, swap: swap! };
  }

  test("a swap takes what Jory asks for and gives what he offers", () => {
    const { sim, swap } = ready();
    openBarter(sim);
    sim.barter("a", { swap: 0, arrival: jory(sim).arrival });
    const events = runTicks(sim, 1);
    expect(held(sim, swap.give.item!)).toBe(0);
    expect(held(sim, swap.get.item!)).toBe(swap.get.count);
    expect(lines(events).join(" ")).toMatch(/You swap/);
  });

  test("a player without the item is refused, and nothing changes hands", () => {
    const { swap } = ready();
    const sim = withPlayer(steppingRolls(), [
      [swap.give.item!, swap.give.count! - 1],
    ]);
    openBarter(sim);
    sim.barter("a", { swap: 0, arrival: jory(sim).arrival });
    const events = runTicks(sim, 1);
    expect(held(sim, swap.give.item!)).toBe(swap.give.count! - 1);
    expect(held(sim, swap.get.item!)).toBe(0);
    expect(lines(events).join(" ")).toMatch(/You need/);
  });

  test("a swap from an older list, or with the window shut, is ignored", () => {
    const { sim, swap } = ready();
    sim.barter("a", { swap: 0, arrival: jory(sim).arrival });
    expect(held(sim, swap.give.item!)).toBe(swap.give.count);
    openBarter(sim);
    sim.barter("a", { swap: 0, arrival: jory(sim).arrival - 1 });
    sim.barter("a", { swap: 99, arrival: jory(sim).arrival });
    sim.barter("a", { swap: "0", arrival: jory(sim).arrival } as never);
    expect(held(sim, swap.give.item!)).toBe(swap.give.count);
  });

  test("when he moves on, an open barter window shuts with a line", () => {
    const { sim } = ready();
    openBarter(sim);
    const events = runTicks(sim, JORY_STAY_TICKS);
    expect(events).toContainEqual({ type: "barterClosed", player: "a" });
    expect(lines(events)).toContain("Jory packs up and moves on.");
  });
});

describe("pickpocketing Jory", () => {
  const { level, coins } = PICKPOCKETS.jory;

  test("he is a villager who can still be pickpocketed at Thieving 10, for the same pay", () => {
    expect(PICKPOCKETS.jory).toMatchObject({ called: "Jory", level: 10 });
    const sim = withPlayer(() => 0.99, [], xpForLevel(level));
    sim.queuePickpocket("a", "jory");
    runTicks(sim, 2);
    expect(held(sim, "coins")).toBe(coins.most);
  });

  test("at Pickstead too", () => {
    const sim = withPlayer(() => 0.99, [], xpForLevel(level));
    runTicks(sim, JORY_STAY_TICKS);
    sim.queuePickpocket("a", "jory");
    runTicks(sim, 26);
    expect(held(sim, "coins")).toBe(coins.most);
  });

  test("a pickpocket walking to him as he leaves is called off", () => {
    // From the far side of the region, ten steps (20 ticks) from the square.
    const sim = withPlayer(() => 0.99, [], xpForLevel(level), { x: 14, y: 2 });
    runTicks(sim, JORY_STAY_TICKS - 6);
    sim.queuePickpocket("a", "jory");
    const events = runTicks(sim, 8);
    expect(held(sim, "coins")).toBe(0);
    expect(lines(events)).toContain("Jory packs up and moves on.");
  });
});
