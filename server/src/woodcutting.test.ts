import { gatherRefusal, parseRegion, xpForLevel } from "@runic/shared";
import { beforeEach, expect, test } from "vitest";
import { gatheringHarness } from "./gatheringHarness.ts";
import { Simulation } from "./simulation.ts";

// The respawn tile is (1,1), a walk of 3 steps from standing next to the Birch at (5,1).
const TILES = parseRegion(
  ["TTTTTTTTTT", "TR...gkC&T", "T........T", "TTTTTTTTTT"].join("\n"),
);
const BIRCH = "5,1";
const OAK = "6,1";
const CHARWOOD = "7,1";
const GREYPINE = "8,1";
const ARRIVAL_TICK = 5;
const FAIL = 0.99;
const SUCCEED = 0.4;

let sim: Simulation;
let roll: number;

beforeEach(() => {
  roll = SUCCEED;
  sim = new Simulation(TILES, () => roll);
  addAt("a", 0, 1, 1);
});

const player = (id = "a") => sim.state.players.get(id)!;
const chopsLeft = (tree: string) => sim.state.trees.get(tree)!.chopsLeft;

const { addAt, attempts, gather } = gatheringHarness(() => sim, "woodcutting", {
  x: 4,
  y: 1,
});
const chop = (tree: string, id = "a") => gather(tree, id);

test("a tree starts full, by its kind", () => {
  expect(chopsLeft(BIRCH)).toBe(4);
  expect(chopsLeft(OAK)).toBe(4);
  expect(chopsLeft(CHARWOOD)).toBe(3);
  expect(chopsLeft(GREYPINE)).toBe(3);
});

test("clicking a tree walks next to it and attempts on the tick of arrival", () => {
  roll = FAIL;
  sim.queueGather("a", "woodcutting", BIRCH);
  expect(attempts(ARRIVAL_TICK)).toEqual([
    {
      tick: ARRIVAL_TICK,
      event: { type: "chop", player: "a", success: false },
    },
  ]);
  expect(player().action).toBe("woodcutting");
});

test("a success gives one birch log and its experience, with no doubles or finds", () => {
  // A roll of 0 would double or find on a vein.
  roll = 0;
  sim.queueGather("a", "woodcutting", BIRCH);
  expect(attempts(40)).toEqual([
    {
      tick: ARRIVAL_TICK,
      event: { type: "chop", player: "a", success: true, count: 1, finds: [] },
    },
  ]);
  expect(player().skills.woodcuttingXp).toBe(8);
  expect(player().inventory[0]).toBe("birchLog");
  expect(player().inventoryCounts[0]).toBe(1);
  expect(chopsLeft(BIRCH)).toBe(3);
});

test("each kind gives its own log and experience", () => {
  addAt("b", xpForLevel(20), 6, 2);
  chop(OAK, "b");
  chop(CHARWOOD, "b");
  expect([...player("b").inventory].slice(0, 2)).toEqual([
    "oakLog",
    "charwoodLog",
  ]);
  expect(player("b").skills.woodcuttingXp).toBe(xpForLevel(20) + 20 + 32);
});

test("a Greypine tree gives a Greypine log and 48 experience to a woodcutter at level 30", () => {
  addAt("b", xpForLevel(30), 7, 2);
  chop(GREYPINE, "b");
  expect(player("b").inventory[0]).toBe("greypineLog");
  expect(player("b").skills.woodcuttingXp).toBe(xpForLevel(30) + 48);
});

test("a chop intent on a Greypine tree below Woodcutting 30 leaves the tree, inventory and experience alone", () => {
  addAt("b", xpForLevel(29), 7, 2);
  chop(GREYPINE, "b");
  expect(chopsLeft(GREYPINE)).toBe(3);
  expect(player("b").inventory[0]).toBe("");
  expect(player("b").skills.woodcuttingXp).toBe(xpForLevel(29));
});

test("a run-out tree is a stump that still blocks, and grows back in place after its regrow time", () => {
  addAt("b", 0, 5, 2);
  for (let i = 0; i < 4; i++) chop(BIRCH, "b");
  expect(chopsLeft(BIRCH)).toBe(0);
  expect(sim.saveOf("b")).toMatchObject({ woodcuttingXp: 32 });
  sim.queueWalk("a", { x: 5, y: 1 });
  attempts(10);
  expect(player()).not.toMatchObject({ x: 5, y: 1 });
  attempts(100);
  expect(chopsLeft(BIRCH)).toBe(4);
});

test("chopping without an axe is refused, naming the Forester", () => {
  addAt("b", 0, 4, 1, []);
  expect(gatherRefusal("woodcutting", "birch", 4, player("b"))).toBe(
    "You need an axe. The Forester will give you one.",
  );
  chop(BIRCH, "b");
  expect(chopsLeft(BIRCH)).toBe(4);
});

test("Oak needs Woodcutting 10 and Charwood 20", () => {
  expect(gatherRefusal("woodcutting", "oak", 4, player())).toBe(
    "You need Woodcutting 10 to chop this.",
  );
  expect(
    gatherRefusal("woodcutting", "charwood", 3, {
      ...player(),
      tools: ["axe"],
      woodcuttingXp: xpForLevel(19),
    }),
  ).toBe("You need Woodcutting 20 to chop this.");
});

test("Greypine needs Woodcutting 30", () => {
  const needs = (level: number) =>
    gatherRefusal("woodcutting", "greypine", 3, {
      ...player(),
      tools: ["axe"],
      woodcuttingXp: xpForLevel(level),
    });
  expect(needs(29)).toBe("You need Woodcutting 30 to chop this.");
});

test("a save from before Woodcutting loads with none", () => {
  sim.addPlayer("c", {
    x: 2,
    y: 2,
    defenseXp: 0,
    herblawXp: 0,
    hitpointsXp: 4050,
    health: 10,
    inventory: [],
  });
  expect(player("c").skills.woodcuttingXp).toBe(0);
  expect(sim.saveOf("c")).toMatchObject({ woodcuttingXp: 0 });
});
