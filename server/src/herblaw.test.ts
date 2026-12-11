import {
  gatherRefusal,
  INVENTORY_SLOTS,
  MAX_XP,
  parseRegion,
  pickIntervalTicks,
  xpForLevel,
  type WorldEvent,
} from "@runic/shared";
import { beforeEach, describe, expect, test } from "vitest";
import { gatheringHarness } from "./gatheringHarness.ts";
import { Simulation } from "./simulation.ts";

// The respawn tile is (1,1), a walk of 3 steps from standing next to the berry bush at (5,1).
const TILES = parseRegion(
  ["TTTTTTTT", "TR...bhT", "T......T", "TTTTTTTT"].join("\n"),
);
const BERRY = "5,1";
const HERB = "6,1";
const ARRIVAL_TICK = 5;
const FAIL = 0.99;
const SUCCEED = 0;

let sim: Simulation;
let roll: number;

beforeEach(() => {
  roll = SUCCEED;
  sim = new Simulation(TILES, () => roll);
  sim.addPlayer("a");
});

const player = (id = "a") => sim.state.players.get(id)!;
const picksLeft = (bush: string) => sim.state.bushes.get(bush)!.picksLeft;
const food = (id = "a") => [...player(id).inventory].filter(Boolean);

const { addAt, attemptTicks, gather } = gatheringHarness(() => sim, "herblaw", {
  x: 4,
  y: 1,
});

const runTicks = (count: number) => {
  for (let i = 0; i < count; i++) sim.tick();
  sim.events.length = 0;
};

/** Picks once with a click, however long the wait for the next attempt is. */
const pick = (bush: string, id = "a") => gather(bush, id);

test("clicking a bush walks next to it and attempts on the tick of arrival", () => {
  roll = FAIL;
  sim.queueGather("a", "herblaw", BERRY);
  expect(attemptTicks(ARRIVAL_TICK)).toEqual([ARRIVAL_TICK]);
  expect(player().x).toBe(4);
});

test("a diagonal next to the bush counts, so there is no step before the attempt", () => {
  addAt("b", 0, 4, 2);
  roll = FAIL;
  sim.queueGather("b", "herblaw", BERRY);
  expect(attemptTicks(1)).toEqual([1]);
  expect(player("b")).toMatchObject({ x: 4, y: 2 });
});

test("a success gives the XP and the food, uses a pick and ends the action", () => {
  sim.queueGather("a", "herblaw", BERRY);
  expect(attemptTicks(40)).toEqual([ARRIVAL_TICK]);
  expect(player().skills.herblawXp).toBe(10);
  expect(player().inventory[0]).toBe("berry");
  expect(picksLeft(BERRY)).toBe(4);
});

test("a pick still gives 1, and its event says so", () => {
  sim.queueGather("a", "herblaw", BERRY);
  const seen: WorldEvent[] = [];
  for (let i = 0; i < 8; i++) {
    sim.tick();
    seen.push(...sim.events.splice(0));
  }
  expect(seen).toEqual([
    { type: "pick", player: "a", success: true, count: 1, finds: [] },
  ]);
  expect(player().inventoryCounts[0]).toBe(1);
});

test("a pick goes in the first empty slot", () => {
  const save = sim.saveOf("a")!;
  save.inventory[0] = "herb";
  save.x = 4;
  sim.addPlayer("b", save);
  sim.queueGather("b", "herblaw", BERRY);
  runTicks(1);
  expect([...player("b").inventory].slice(0, 3)).toEqual(["herb", "berry", ""]);
});

test("a failure gives nothing, keeps the bush, and tries again every 8 ticks", () => {
  roll = FAIL;
  sim.queueGather("a", "herblaw", BERRY);
  expect(attemptTicks(ARRIVAL_TICK + 16)).toEqual([
    ARRIVAL_TICK,
    ARRIVAL_TICK + 8,
    ARRIVAL_TICK + 16,
  ]);
  expect(player().skills.herblawXp).toBe(0);
  expect(food()).toEqual([]);
  expect(picksLeft(BERRY)).toBe(5);
});

test("the attempt interval follows the Herblaw level", () => {
  addAt("b", xpForLevel(15));
  roll = FAIL;
  sim.queueGather("b", "herblaw", BERRY);
  expect(attemptTicks(15)).toEqual([1, 8, 15]);
});

test("at Herblaw 60 a new click can attempt every 4 ticks", () => {
  addAt("b", xpForLevel(60));
  const ticks: number[] = [];
  for (let i = 0; i < 5; i++) {
    sim.queueGather("b", "herblaw", BERRY);
    ticks.push(...attemptTicks(1));
  }
  expect(ticks).toEqual([1, 5]);
});

test("the roll is against 50% at the bush's own level", () => {
  addAt("b", 0);
  roll = 0.5;
  sim.queueGather("b", "herblaw", BERRY);
  runTicks(1);
  expect(player("b").skills.herblawXp).toBe(0);

  addAt("c", 0);
  roll = 0.49;
  sim.queueGather("c", "herblaw", BERRY);
  runTicks(1);
  expect(player("c").skills.herblawXp).toBe(10);
});

test("XP stops at the cap", () => {
  addAt("b", MAX_XP - 5);
  sim.queueGather("b", "herblaw", BERRY);
  runTicks(1);
  expect(player("b").skills.herblawXp).toBe(MAX_XP);
});

test("a herb bush needs Herblaw 10, gives 25 XP and a herb", () => {
  addAt("low", xpForLevel(10) - 1, 5, 2);
  sim.queueGather("low", "herblaw", HERB);
  expect(attemptTicks(20)).toEqual([]);

  addAt("b", xpForLevel(10), 5, 2);
  sim.queueGather("b", "herblaw", HERB);
  runTicks(1);
  expect(player("b").skills.herblawXp).toBe(xpForLevel(10) + 25);
  expect(player("b").inventory[0]).toBe("herb");
});

test("a refused click doesn't replace the current walk", () => {
  sim.queueWalk("a", { x: 3, y: 1 });
  sim.queueGather("a", "herblaw", HERB);
  runTicks(1);
  expect(player()).toMatchObject({ x: 2, y: 1 });
});

describe("stacks", () => {
  /** Beside the bushes at (5,2), holding these [item, count] stacks from slot 0. */
  const addHolding = (id: string, ...stacks: [string, number][]) => {
    const save = sim.saveOf("a")!;
    stacks.forEach(([item, count], slot) => {
      save.inventory[slot] = item;
      save.inventoryCounts![slot] = count;
    });
    sim.addPlayer(id, {
      ...save,
      x: 5,
      y: 2,
      herblawXp: xpForLevel(10),
    });
  };
  const counts = (id: string) => [...player(id).inventoryCounts].slice(0, 3);
  const items = (id: string) => [...player(id).inventory].slice(0, 3);

  test("food tops up the first stack of it with room", () => {
    addHolding("b", ["herb", 3], ["berry", 20], ["berry", 4]);
    sim.queueGather("b", "herblaw", BERRY);
    runTicks(1);
    expect(items("b")).toEqual(["herb", "berry", "berry"]);
    expect(counts("b")).toEqual([3, 20, 5]);
  });

  test("a stack fills to 20, and the next one takes the first empty slot", () => {
    addHolding("b", ["berry", 19], ["herb", 1]);
    sim.queueGather("b", "herblaw", BERRY);
    runTicks(1);
    expect(counts("b")).toEqual([20, 1, 0]);
    pick(BERRY, "b");
    expect(items("b")).toEqual(["berry", "herb", "berry"]);
    expect(counts("b")).toEqual([20, 1, 1]);
  });

  test("each food stacks separately", () => {
    addHolding("b", ["berry", 2]);
    sim.queueGather("b", "herblaw", HERB);
    runTicks(1);
    expect(items("b")).toEqual(["berry", "herb", ""]);
    expect(counts("b")).toEqual([2, 1, 0]);
  });

  test("a click is refused only with no room in a matching stack and no empty slot", () => {
    const stacks = Array.from(
      { length: INVENTORY_SLOTS },
      () => ["berry", 20] as [string, number],
    );
    addHolding("full", ...stacks);
    sim.queueGather("full", "herblaw", BERRY);
    sim.queueGather("full", "herblaw", HERB);
    expect(attemptTicks(10)).toEqual([]);

    stacks[INVENTORY_SLOTS - 1] = ["berry", 19];
    addHolding("room", ...stacks);
    sim.queueGather("room", "herblaw", BERRY);
    runTicks(1);
    expect(player("room").inventoryCounts[INVENTORY_SLOTS - 1]).toBe(20);
  });

  test("every slot filled with stacks of 1 still has room for that food", () => {
    const save = sim.saveOf("a")!;
    save.inventory = Array<string>(INVENTORY_SLOTS).fill("berry");
    sim.addPlayer("b", { ...save, inventoryCounts: [], x: 4 });
    sim.queueGather("b", "herblaw", BERRY);
    runTicks(1);
    expect(player("b").inventoryCounts[0]).toBe(2);
  });

  test("filling up on the way stops the picker before any attempt", () => {
    sim.queueGather("a", "herblaw", BERRY);
    runTicks(1);
    for (let slot = 0; slot < INVENTORY_SLOTS; slot++) {
      player().inventory[slot] = "berry";
      player().inventoryCounts[slot] = 20;
    }
    expect(attemptTicks(ARRIVAL_TICK)).toEqual([]);
    expect(player().action).toBe("");
  });
});

test("a click with a full inventory prints the refusal the client shows", () => {
  const inventory = Array<string>(INVENTORY_SLOTS).fill("berry");
  const inventoryCounts = Array<number>(INVENTORY_SLOTS).fill(20);
  expect(
    gatherRefusal("herblaw", "berryBush", 5, {
      tools: [],
      herblawXp: 0,
      miningXp: 0,
      inventory,
      inventoryCounts,
    }),
  ).toBe("Your inventory is full.");
  inventoryCounts[9] = 19;
  expect(
    gatherRefusal("herblaw", "berryBush", 5, {
      tools: [],
      herblawXp: 0,
      miningXp: 0,
      inventory,
      inventoryCounts,
    }),
  ).toBeUndefined();
});

test("a click on a run-out bush is ignored", () => {
  addAt("b", xpForLevel(99));
  for (let i = 0; i < 5; i++) pick(BERRY, "b");
  expect(picksLeft(BERRY)).toBe(0);
  sim.queueGather("b", "herblaw", BERRY);
  expect(attemptTicks(1)).toEqual([]);
});

test("a bush regrows in full 84 ticks after running out", () => {
  addAt("b", xpForLevel(99));
  sim.queueGather("b", "herblaw", BERRY);
  for (let i = 0; i < 4; i++) {
    runTicks(4);
    sim.queueGather("b", "herblaw", BERRY);
  }
  runTicks(1);
  expect(picksLeft(BERRY)).toBe(0);
  runTicks(83);
  expect(picksLeft(BERRY)).toBe(0);
  runTicks(1);
  expect(picksLeft(BERRY)).toBe(5);
});

test("a herb bush gives 3 picks and regrows in 150 ticks", () => {
  addAt("b", xpForLevel(99), 5, 2);
  sim.queueGather("b", "herblaw", HERB);
  for (let i = 0; i < 2; i++) {
    runTicks(4);
    sim.queueGather("b", "herblaw", HERB);
  }
  runTicks(1);
  expect(picksLeft(HERB)).toBe(0);
  runTicks(149);
  expect(picksLeft(HERB)).toBe(0);
  runTicks(1);
  expect(picksLeft(HERB)).toBe(3);
});

test("a partly picked bush doesn't regrow", () => {
  addAt("b", 0);
  sim.queueGather("b", "herblaw", BERRY);
  runTicks(500);
  expect(picksLeft(BERRY)).toBe(4);
});

test("picks are shared, and someone trying stops when the bush runs out", () => {
  addAt("b", xpForLevel(99));
  addAt("c", 0);
  for (let i = 0; i < 4; i++) pick(BERRY, "b");
  // A roll that only level 99 passes.
  roll = 0.9;
  sim.queueGather("c", "herblaw", BERRY);
  runTicks(1);
  expect(picksLeft(BERRY)).toBe(1);
  pick(BERRY, "b");
  expect(picksLeft(BERRY)).toBe(0);
  expect(attemptTicks(40)).toEqual([]);
  expect(food("c")).toEqual([]);
});

test("a newer click ends the trying", () => {
  roll = FAIL;
  sim.queueGather("a", "herblaw", BERRY);
  runTicks(ARRIVAL_TICK);
  sim.queueWalk("a", { x: 4, y: 2 });
  expect(attemptTicks(20)).toEqual([]);
});

test("re-clicking can't attempt faster than the interval", () => {
  addAt("b", 0);
  roll = FAIL;
  const ticks: number[] = [];
  for (let i = 0; i < 9; i++) {
    sim.queueGather("b", "herblaw", BERRY);
    ticks.push(...attemptTicks(1));
  }
  expect(ticks).toEqual([1, 9]);
});

test("clicking another bush can't attempt faster than the interval", () => {
  addAt("b", xpForLevel(10), 5, 2);
  roll = FAIL;
  sim.queueGather("b", "herblaw", BERRY);
  expect(attemptTicks(1)).toEqual([1]);

  sim.queueGather("b", "herblaw", HERB);
  const interval = pickIntervalTicks(10);
  expect(attemptTicks(interval)).toEqual([1 + interval]);
});

test("joining again can't attempt faster than the interval", () => {
  addAt("b", 0);
  const save = sim.saveOf("b")!;
  sim.removePlayer("b");
  sim.addPlayer("first", save, "Ann");
  roll = FAIL;
  sim.queueGather("first", "herblaw", BERRY);
  expect(attemptTicks(1)).toEqual([1]);

  sim.removePlayer("first");
  sim.addPlayer("second", save, "Ann");
  sim.queueGather("second", "herblaw", BERRY);
  expect(attemptTicks(8)).toEqual([9]);
});

test("someone else joining waits for no one's interval", () => {
  addAt("b", 0);
  const save = sim.saveOf("b")!;
  sim.removePlayer("b");
  sim.addPlayer("first", save, "Ann");
  roll = FAIL;
  sim.queueGather("first", "herblaw", BERRY);
  attemptTicks(1);

  sim.removePlayer("first");
  sim.addPlayer("second", save, "Ben");
  sim.queueGather("second", "herblaw", BERRY);
  expect(attemptTicks(1)).toEqual([2]);
});

test("a bush with no reachable tile next to it isn't attempted", () => {
  const walled = parseRegion(
    ["TTTTTTT", "TR.TbTT", "T..TTTT", "TTTTTTT"].join("\n"),
  );
  sim = new Simulation(walled, () => SUCCEED);
  sim.addPlayer("a");
  sim.queueGather("a", "herblaw", "4,1");
  expect(attemptTicks(20)).toEqual([]);
});

test.each([["constructor"], ["1,1"], [5], [null], [{}]])(
  "a bad bush id of %j is ignored",
  (bush) => {
    sim.queueGather("a", "herblaw", bush as string);
    runTicks(3);
    expect(player()).toMatchObject({ x: 1, y: 1 });
  },
);

describe("logging out", () => {
  test("food and Herblaw experience survive", () => {
    addAt("b", 0);
    sim.queueGather("b", "herblaw", BERRY);
    runTicks(1);
    const save = sim.saveOf("b")!;
    const later = new Simulation(TILES, () => SUCCEED);
    later.addPlayer("b", save);
    const back = later.state.players.get("b")!;
    expect(back.skills.herblawXp).toBe(10);
    expect(back.inventory[0]).toBe("berry");
  });
});

describe("the Bloodthorn bush (#393)", () => {
  const BLOODTHORN = "6,1";
  const withBloodthorn = () => {
    sim = new Simulation(
      parseRegion(["TTTTTTTT", "TR...b!T", "T......T", "TTTTTTTT"].join("\n")),
      () => SUCCEED,
    );
    sim.addPlayer("a");
  };

  test("it needs Herblaw 35, and a pick below that gives nothing", () => {
    withBloodthorn();
    expect(
      gatherRefusal("herblaw", "bloodthornBush", 5, {
        tools: [],
        herblawXp: xpForLevel(34),
        miningXp: 0,
        inventory: [],
        inventoryCounts: [],
      }),
    ).toBe("You need Herblaw 35 to pick this.");
    addAt("b", xpForLevel(34), 5, 2);
    sim.queueGather("b", "herblaw", BLOODTHORN);
    runTicks(10);
    expect(food("b")).toEqual([]);
  });

  test("a pick at Herblaw 35 gives a Bloodthorn and its experience", () => {
    withBloodthorn();
    addAt("b", xpForLevel(35), 5, 2);
    const before = player("b").skills.herblawXp;
    sim.queueGather("b", "herblaw", BLOODTHORN);
    runTicks(10);
    expect(food("b")).toEqual(["bloodthorn"]);
    expect(player("b").skills.herblawXp - before).toBe(100);
    expect(picksLeft(BLOODTHORN)).toBe(1);
  });
});

describe("the Brinewort bush (#397)", () => {
  const BRINEWORT = "6,1";
  const withBrinewort = () => {
    sim = new Simulation(
      parseRegion(["TTTTTTTT", "TR...b(T", "T......T", "TTTTTTTT"].join("\n")),
      () => SUCCEED,
    );
    sim.addPlayer("a");
  };

  test("it needs Herblaw 30, and a pick below that gives nothing", () => {
    withBrinewort();
    expect(
      gatherRefusal("herblaw", "brinewortBush", 5, {
        tools: [],
        herblawXp: xpForLevel(29),
        miningXp: 0,
        inventory: [],
        inventoryCounts: [],
      }),
    ).toBe("You need Herblaw 30 to pick this.");
    addAt("b", xpForLevel(29), 5, 2);
    sim.queueGather("b", "herblaw", BRINEWORT);
    runTicks(10);
    expect(food("b")).toEqual([]);
  });

  test("a pick at Herblaw 30 gives a Brinewort and its experience", () => {
    withBrinewort();
    addAt("b", xpForLevel(30), 5, 2);
    const before = player("b").skills.herblawXp;
    sim.queueGather("b", "herblaw", BRINEWORT);
    runTicks(10);
    expect(food("b")).toEqual(["brinewort"]);
    expect(player("b").skills.herblawXp - before).toBe(80);
    expect(picksLeft(BRINEWORT)).toBe(2);
  });
});
