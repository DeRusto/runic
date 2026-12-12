import { INVENTORY_SLOTS, parseRegion, xpForLevel } from "@runic/shared";
import { beforeEach, expect, test } from "vitest";
import { addGatherer, gatheringHarness } from "./gatheringHarness.ts";
import { Simulation } from "./simulation.ts";

// The respawn tile is (1,1), a walk of 3 steps from standing next to the Copper vein at (5,1).
const TILES = parseRegion(
  ["TTTTTTTTT", "TR...cieT", "T.......T", "TS......T", "TTTTTTTTT"].join("\n"),
);
const COPPER = "5,1";
const IRON = "6,1";
const EMBERITE = "7,1";
const ARRIVAL_TICK = 5;
const FAIL = 0.99;
const SUCCEED = 0.4;
/** A roll that doubles: below every tier's double chance. */
const DOUBLE = 0;

let sim: Simulation;
let roll: number;
let rolls: number[];

beforeEach(() => {
  roll = SUCCEED;
  rolls = [];
  sim = new Simulation(TILES, () => rolls.shift() ?? roll);
  addAt("a", 0, 1, 1);
});

const player = (id = "a") => sim.state.players.get(id)!;
const minesLeft = (vein: string) => sim.state.veins.get(vein)!.minesLeft;

const { addAt, attempts, attemptTicks, gather } = gatheringHarness(
  () => sim,
  "mining",
  { x: 4, y: 1 },
);
const mine = (vein: string, id = "a") => gather(vein, id);

test("a vein starts full, by its tier", () => {
  expect(minesLeft(COPPER)).toBe(3);
  expect(minesLeft(IRON)).toBe(3);
});

test("clicking a vein walks next to it and attempts on the tick of arrival", () => {
  roll = FAIL;
  sim.queueGather("a", "mining", COPPER);
  expect(attempts(ARRIVAL_TICK)).toEqual([
    {
      tick: ARRIVAL_TICK,
      event: { type: "mine", player: "a", success: false },
    },
  ]);
  expect(player()).toMatchObject({ x: 4, y: 1 });
});

test("a player on their way or trying counts as mining", () => {
  roll = FAIL;
  sim.queueGather("a", "mining", COPPER);
  attempts(1);
  expect(player().action).toBe("mining");
  attempts(ARRIVAL_TICK);
  expect(player().action).toBe("mining");
});

test("a success gives one ore and its experience, uses the vein and ends the action", () => {
  sim.queueGather("a", "mining", COPPER);
  expect(attempts(40)).toEqual([
    {
      tick: ARRIVAL_TICK,
      event: { type: "mine", player: "a", success: true, count: 1, finds: [] },
    },
  ]);
  expect(player().skills.miningXp).toBe(6);
  expect(player().inventory[0]).toBe("copperOre");
  expect(player().inventoryCounts[0]).toBe(1);
  expect(minesLeft(COPPER)).toBe(2);
  expect(player().action).toBe("");
});

test("a double gives two ore for one success's experience, and uses one hold", () => {
  roll = DOUBLE;
  sim.queueGather("a", "mining", COPPER);
  expect(attempts(8)).toEqual([
    {
      tick: ARRIVAL_TICK,
      event: {
        type: "mine",
        player: "a",
        success: true,
        count: 2,
        finds: ["tin", "strangeMaterial"],
      },
    },
  ]);
  expect(player().skills.miningXp).toBe(6);
  expect(player().inventory[0]).toBe("copperOre");
  expect(player().inventoryCounts[0]).toBe(2);
  expect(player().inventory[1]).toBe("tin");
  expect(player().inventoryCounts[1]).toBe(1);
  expect(player().inventory[2]).toBe("strangeMaterial");
  expect(player().inventoryCounts[2]).toBe(1);
  expect(minesLeft(COPPER)).toBe(2);
  expect(player().action).toBe("");
});

test("a vein that holds 3 runs out after 3 successes, whatever they gave", () => {
  addAt("b", 0);
  roll = DOUBLE;
  mine(COPPER, "b");
  mine(COPPER, "b");
  mine(COPPER, "b");
  expect(player("b").inventoryCounts[0]).toBe(6);
  expect(minesLeft(COPPER)).toBe(0);
});

test.each([
  ["Copper", COPPER, 4, 1, 0.3],
  ["Iron", IRON, 6, 2, 0.25],
  ["Emberite", EMBERITE, 7, 2, 0.2],
] as const)(
  "%s ore doubles below the vein's double chance",
  (_tier, vein, x, y, chance) => {
    addAt("b", xpForLevel(99), x, y);
    roll = FAIL;
    rolls = [SUCCEED, chance - 0.001];
    expect(mine(vein, "b")).toEqual([
      { type: "mine", player: "b", success: true, count: 2, finds: [] },
    ]);
    rolls = [SUCCEED, chance];
    expect(mine(vein, "b")).toEqual([
      { type: "mine", player: "b", success: true, count: 1, finds: [] },
    ]);
  },
);

test.each([
  [
    "Copper finds land",
    COPPER,
    4,
    1,
    [0.332, 0.199],
    ["tin", "strangeMaterial"],
  ],
  ["Copper finds miss", COPPER, 4, 1, [1 / 3, 0.2], []],
  [
    "Iron finds land",
    IRON,
    6,
    2,
    [0.166, 0.499, 0.199],
    ["tin", "coal", "strangeMaterial"],
  ],
  ["Iron finds miss", IRON, 6, 2, [1 / 6, 0.5, 0.2], []],
  [
    "Emberite gives Ashstone",
    EMBERITE,
    7,
    2,
    [0.049, 0.699, 0.199],
    ["ashstone", "strangeMaterial"],
  ],
  [
    "Emberite gives Cinderglass at 70%",
    EMBERITE,
    7,
    2,
    [0.049, 0.7, 0.2],
    ["cinderglass"],
  ],
  [
    "Emberite gives Cinderglass below 95%",
    EMBERITE,
    7,
    2,
    [0.049, 0.949, 0.2],
    ["cinderglass"],
  ],
  [
    "Emberite gives Heartflame at 95%",
    EMBERITE,
    7,
    2,
    [0.049, 0.95, 0.2],
    ["heartflame"],
  ],
  ["Emberite finds miss", EMBERITE, 7, 2, [0.05, 0.2], []],
] as const)(
  "each find follows its vein's rolls when %s",
  (_name, vein, x, y, finds, expected) => {
    addAt("b", xpForLevel(99), x, y);
    rolls = [SUCCEED, FAIL, ...finds];
    roll = FAIL;
    expect(mine(vein, "b")).toEqual([
      { type: "mine", player: "b", success: true, count: 1, finds: expected },
    ]);
  },
);

test.each([
  ["Copper", COPPER, 4, 1, ["tin", "strangeMaterial"]],
  ["Iron", IRON, 6, 2, ["tin", "coal", "strangeMaterial"]],
  ["Emberite", EMBERITE, 7, 2, ["ashstone", "strangeMaterial"]],
] as const)(
  "with every roll landing, %s gives only its own finds",
  (_tier, vein, x, y, expected) => {
    addAt("b", xpForLevel(99), x, y);
    roll = 0;
    expect(mine(vein, "b")).toEqual([
      { type: "mine", player: "b", success: true, count: 2, finds: expected },
    ]);
  },
);

test("a double with one free slot puts one ore in it and one on the ground, owned by the miner", () => {
  addAt("b", 0);
  roll = DOUBLE;
  for (let slot = 0; slot < INVENTORY_SLOTS - 1; slot++) {
    player("b").inventory[slot] = "herb";
    player("b").inventoryCounts[slot] = 20;
  }
  sim.queueGather("b", "mining", COPPER);
  expect(attempts(8)).toEqual([
    {
      tick: 1,
      event: {
        type: "mine",
        player: "b",
        success: true,
        count: 2,
        finds: ["tin", "strangeMaterial"],
      },
    },
  ]);
  expect(player("b").inventory[INVENTORY_SLOTS - 1]).toBe("copperOre");
  expect(player("b").inventoryCounts[INVENTORY_SLOTS - 1]).toBe(1);
  expect(minesLeft(COPPER)).toBe(2);
  const ground = [...sim.state.groundItems.values()];
  expect(ground).toHaveLength(3);
  for (const item of ["copperOre", "tin", "strangeMaterial"]) {
    expect(ground).toContainEqual(
      expect.objectContaining({ item, count: 1, x: 4, y: 1, owner: "b" }),
    );
  }
});

test("a find goes to the ground when the ore tops up a stack and there is no room for it", () => {
  addAt("b", 0);
  roll = DOUBLE;
  player("b").inventory[0] = "copperOre";
  player("b").inventoryCounts[0] = 19;
  for (let slot = 1; slot < INVENTORY_SLOTS; slot++) {
    player("b").inventory[slot] = "herb";
    player("b").inventoryCounts[slot] = 20;
  }
  sim.queueGather("b", "mining", COPPER);
  expect(attempts(8)).toEqual([
    {
      tick: 1,
      event: {
        type: "mine",
        player: "b",
        success: true,
        count: 2,
        finds: ["tin", "strangeMaterial"],
      },
    },
  ]);
  expect(player("b").inventoryCounts[0]).toBe(20);
  const ground = [...sim.state.groundItems.values()];
  expect(ground).toHaveLength(3);
  for (const item of ["copperOre", "tin", "strangeMaterial"]) {
    expect(ground).toContainEqual(
      expect.objectContaining({ item, count: 1, x: 4, y: 1, owner: "b" }),
    );
  }
});

test("a double tops up a stack with room for two, and none reaches the ground", () => {
  addAt("b", 0);
  roll = DOUBLE;
  player("b").inventory[0] = "copperOre";
  player("b").inventoryCounts[0] = 18;
  mine(COPPER, "b");
  expect(player("b").inventoryCounts[0]).toBe(20);
  expect(sim.state.groundItems.size).toBe(0);
});

test("a find lands in the inventory and stacks", () => {
  addAt("b", 0);
  roll = DOUBLE;
  mine(COPPER, "b");
  mine(COPPER, "b");
  expect(player("b").inventory[1]).toBe("tin");
  expect(player("b").inventoryCounts[1]).toBe(2);
  expect(player("b").inventory[2]).toBe("strangeMaterial");
  expect(player("b").inventoryCounts[2]).toBe(2);
  expect(player("b").inventoryCounts[0]).toBe(4);
});

test("once the player identifies essence, the find comes as rune essence (#232)", () => {
  addAt("b", 0);
  roll = DOUBLE;
  mine(COPPER, "b");
  expect(player("b").inventory[2]).toBe("strangeMaterial");
  player("b").identifiesEssence = true;
  mine(COPPER, "b");
  expect(player("b").inventory[3]).toBe("runeEssence");
  expect(player("b").inventoryCounts[3]).toBe(1);
});

test("an essence rock gives essence as its own item: strange material until the player identifies it, then rune essence", () => {
  const rock = new Simulation(
    parseRegion(["TTTTT", "TR..T", "T...T", "T.E.T", "TTTTT"].join("\n")),
    () => SUCCEED,
  );
  addGatherer(rock, "mining", "m", xpForLevel(25), { x: 2, y: 2 }, ["pickaxe"]);
  const miner = rock.state.players.get("m")!;
  const mineRock = () => {
    rock.queueGather("m", "mining", "2,3");
    for (let i = 0; i < 8; i++) rock.tick();
  };
  mineRock();
  expect([miner.inventory[0], miner.inventoryCounts[0]]).toEqual([
    "strangeMaterial",
    1,
  ]);
  expect(miner.skills.miningXp).toBe(xpForLevel(25) + 20);
  miner.identifiesEssence = true;
  mineRock();
  expect([miner.inventory[0], miner.inventoryCounts[0]]).toEqual([
    "strangeMaterial",
    1,
  ]);
  expect([miner.inventory[1], miner.inventoryCounts[1]]).toEqual([
    "runeEssence",
    1,
  ]);
});

test("while Odo asks for proof, a vein can give its tier's essence, until the player holds one", () => {
  sim.addPlayer(
    "p",
    {
      x: 4,
      y: 1,
      defenseXp: 0,
      herblawXp: 0,
      miningXp: 0,
      hitpointsXp: 4050,
      health: 10,
      tools: ["pickaxe"],
      inventory: Array<string>(INVENTORY_SLOTS).fill(""),
      quests: { odoEssence: { stage: "proof", turns: 0 } },
    },
    "p",
  );
  roll = DOUBLE;
  expect(mine(COPPER, "p")).toEqual([
    {
      type: "mine",
      player: "p",
      success: true,
      count: 2,
      finds: ["tin", "strangeMaterial", "copperEssence"],
    },
  ]);
  expect(mine(COPPER, "p")[0]).toMatchObject({
    finds: ["tin", "strangeMaterial"],
  });
  expect(
    player("p").inventory.filter((item) => item === "copperEssence"),
  ).toHaveLength(1);
});

test("a save from before finds loads unchanged", () => {
  addAt("b", 0);
  player("b").inventory[0] = "copperOre";
  player("b").inventoryCounts[0] = 5;
  player("b").inventory[1] = "ironOre";
  player("b").inventoryCounts[1] = 3;
  const save = sim.saveOf("b")!;
  const restarted = new Simulation(TILES, () => FAIL);
  restarted.addPlayer("b", save, "b");
  const loaded = restarted.state.players.get("b")!;
  expect([...loaded.inventory].slice(0, 3)).toEqual([
    "copperOre",
    "ironOre",
    "",
  ]);
  expect([...loaded.inventoryCounts].slice(0, 3)).toEqual([5, 3, 0]);
  expect(loaded.inventory).not.toContain("tin");
});

test("ore tops up its stack", () => {
  addAt("b", 0);
  mine(COPPER, "b");
  mine(COPPER, "b");
  expect(player("b").inventory[0]).toBe("copperOre");
  expect(player("b").inventoryCounts[0]).toBe(2);
  expect(player("b").inventory[1]).toBe("");
});

test("a failure gives nothing, keeps the vein, and tries again every 8 ticks", () => {
  roll = FAIL;
  sim.queueGather("a", "mining", COPPER);
  expect(attemptTicks(ARRIVAL_TICK + 16)).toEqual([
    ARRIVAL_TICK,
    ARRIVAL_TICK + 8,
    ARRIVAL_TICK + 16,
  ]);
  expect(player().skills.miningXp).toBe(0);
  expect(player().inventory[0]).toBe("");
  expect(minesLeft(COPPER)).toBe(3);
});

test("the attempt interval follows the Mining level, not Herblaw", () => {
  addAt("b", xpForLevel(15));
  roll = FAIL;
  sim.queueGather("b", "mining", COPPER);
  expect(attemptTicks(15)).toEqual([1, 8, 15]);
});

test("the chance follows the Mining level above the tier's gate", () => {
  addAt("b", xpForLevel(10), 6, 2);
  roll = 0.51;
  sim.queueGather("b", "mining", IRON);
  attempts(1);
  expect(player("b").inventory[0]).toBe(""); // 50% at the gate.
  addAt("c", xpForLevel(11), 6, 2);
  sim.queueGather("c", "mining", IRON);
  attempts(1);
  expect(player("c").inventory[0]).toBe("ironOre"); // 52% one level up.
  expect(player("c").skills.miningXp).toBe(xpForLevel(11) + 18);
});

test("clicking again can't beat the attempt interval", () => {
  addAt("b", 0);
  roll = FAIL;
  const ticks: number[] = [];
  for (let i = 0; i < 16; i++) {
    sim.queueGather("b", "mining", COPPER);
    ticks.push(...attemptTicks(1));
  }
  expect(ticks).toEqual([1, 9]);
});

test("picking and mining share the timer, so swapping can't beat it", () => {
  sim = new Simulation(
    parseRegion(["TTTTT", "TbRcT", "TTTTT"].join("\n")),
    () => FAIL,
  );
  addAt("b", 0, 2, 1);
  sim.queueGather("b", "herblaw", "1,1");
  sim.tick();
  sim.events.length = 0;
  sim.queueGather("b", "mining", "3,1");
  expect(attemptTicks(7)).toEqual([]);
  expect(attemptTicks(1)).toEqual([9]);
});

test("leaving and coming back can't beat the attempt interval", () => {
  addAt("c", 0);
  roll = FAIL;
  sim.queueGather("c", "mining", COPPER);
  attempts(1);
  const save = sim.saveOf("c")!;
  sim.removePlayer("c");
  sim.addPlayer("back", save, "c");
  sim.queueGather("back", "mining", COPPER);
  expect(attemptTicks(7)).toEqual([]);
  expect(attemptTicks(1)).toEqual([9]);
});

test("clicking something else stops the trying", () => {
  roll = FAIL;
  addAt("b", 0);
  sim.queueGather("b", "mining", COPPER);
  attempts(1);
  sim.queueWalk("b", { x: 3, y: 2 });
  expect(attemptTicks(20)).toEqual([]);
  expect(player("b").action).toBe("");
});

test("a run-out vein stops whoever is still trying, and a shared last ore goes to one player", () => {
  addAt("b", 0);
  addAt("c", 0, 4, 2);
  mine(COPPER, "b");
  mine(COPPER, "b");
  expect(minesLeft(COPPER)).toBe(1);
  sim.queueGather("b", "mining", COPPER);
  sim.queueGather("c", "mining", COPPER);
  expect(attempts(10)).toHaveLength(1);
  expect(minesLeft(COPPER)).toBe(0);
  expect(player("b").action).toBe("");
  expect(player("c").action).toBe("");
  expect(player("c").inventory[0]).toBe("");
});

test("a player on the way makes no attempt if someone else takes the last ore", () => {
  addAt("b", 0);
  mine(COPPER, "b");
  mine(COPPER, "b");
  sim.queueGather("a", "mining", COPPER);
  sim.queueGather("b", "mining", COPPER);
  expect(attempts(20)).toHaveLength(1);
  expect(player().inventory[0]).toBe("");
  expect(player().action).toBe("");
});

test("a click on a run-out vein is ignored", () => {
  addAt("b", 0);
  mine(COPPER, "b");
  mine(COPPER, "b");
  mine(COPPER, "b");
  expect(minesLeft(COPPER)).toBe(0);
  sim.queueGather("a", "mining", COPPER);
  attempts(1);
  expect(player()).toMatchObject({ x: 1, y: 1, action: "" });
});

test("a vein grows back fully only after it runs out, at its tier's time", () => {
  addAt("b", 0);
  mine(COPPER, "b");
  attempts(1000);
  expect(minesLeft(COPPER)).toBe(2);
  mine(COPPER, "b");
  mine(COPPER, "b");
  expect(minesLeft(COPPER)).toBe(0);
  attempts(399 - 7);
  expect(minesLeft(COPPER)).toBe(0);
  attempts(1);
  expect(minesLeft(COPPER)).toBe(3);
});

test("a full inventory stops the trying", () => {
  addAt("b", 0);
  roll = FAIL;
  sim.queueGather("b", "mining", COPPER);
  attempts(1);
  for (let slot = 0; slot < INVENTORY_SLOTS; slot++) {
    player("b").inventory[slot] = "herb";
    player("b").inventoryCounts[slot] = 20;
  }
  roll = SUCCEED;
  expect(attemptTicks(20)).toEqual([]);
  expect(player("b").action).toBe("");
});

test("a click with no pickaxe is ignored", () => {
  addAt("b", 0, 4, 1, []);
  sim.queueGather("b", "mining", COPPER);
  expect(attemptTicks(20)).toEqual([]);
  expect(player("b").action).toBe("");
});

test("a click below the tier's Mining level is ignored", () => {
  addAt("b", xpForLevel(9), 6, 2);
  sim.queueGather("b", "mining", IRON);
  expect(attemptTicks(20)).toEqual([]);
  expect(player("b").action).toBe("");
});

test("a click with no room for that ore is ignored, but a stack with room is room", () => {
  addAt("b", 0);
  for (let slot = 0; slot < INVENTORY_SLOTS; slot++) {
    player("b").inventory[slot] = "herb";
    player("b").inventoryCounts[slot] = 20;
  }
  sim.queueGather("b", "mining", COPPER);
  expect(attemptTicks(20)).toEqual([]);
  player("b").inventory[29] = "copperOre";
  player("b").inventoryCounts[29] = 19;
  sim.queueGather("b", "mining", COPPER);
  expect(attemptTicks(1)).toEqual([expect.any(Number)]);
  expect(player("b").inventoryCounts[29]).toBe(20);
});

test.each([["nowhere"], ["1,1"], [undefined], [{}]])(
  "a click on %j isn't a vein, and is ignored",
  (vein) => {
    sim.queueGather("a", "mining", vein as string);
    expect(attemptTicks(5)).toEqual([]);
    expect(player()).toMatchObject({ x: 1, y: 1 });
  },
);

test("a dead player's click, or one from nobody, is ignored", () => {
  player().dead = true;
  sim.queueGather("a", "mining", COPPER);
  expect(attemptTicks(1)).toEqual([]);
  expect(() => sim.queueGather("nobody", "mining", COPPER)).not.toThrow();
});

test("an enemy's swing doesn't turn a miner to fight", () => {
  sim = new Simulation(
    parseRegion(["TTTTT", "TRcST", "TTTTT"].join("\n")),
    () => FAIL,
  );
  addAt("b", 0, 3, 1);
  // Starts the Spider's fight, then turns straight to the vein.
  sim.queueTarget("b", "0");
  sim.tick();
  sim.queueGather("b", "mining", "2,1");
  for (let i = 0; i < 20; i++) sim.tick();
  const swings = sim.events.filter(({ type }) => type === "enemySwing");
  expect(swings.length).toBeGreaterThan(0);
  expect(player("b")).toMatchObject({ action: "mining", target: "" });
});

test("a lost connection stops the trying", () => {
  addAt("b", 0);
  roll = FAIL;
  sim.queueGather("b", "mining", COPPER);
  attempts(1);
  sim.dropPlayer("b");
  expect(attemptTicks(20)).toEqual([]);
});

test("experience and ore are saved, and vein state isn't", () => {
  addAt("b", 0);
  mine(COPPER, "b");
  const save = sim.saveOf("b")!;
  expect(save).toMatchObject({ miningXp: 6 });
  expect(save.inventory![0]).toBe("copperOre");
  expect(JSON.stringify(save)).not.toMatch(/minesLeft|vein/);
  // A restart starts every vein full again, the same as bushes.
  const restarted = new Simulation(TILES, () => FAIL);
  expect(restarted.state.veins.get(COPPER)!.minesLeft).toBe(3);
});
