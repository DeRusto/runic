import { parseRegion, xpForLevel } from "@runic/shared";
import { beforeEach, expect, test } from "vitest";
import { gatheringHarness } from "./gatheringHarness.ts";
import { Simulation } from "./simulation.ts";

// The respawn tile is (1,1); the Duskite vein stands at (5,1), reached from (4,1).
const TILES = parseRegion(
  ["TTTTTTTTT", "TR...^..T", "T.......T", "TTTTTTTTT"].join("\n"),
);
const DUSKITE = "5,1";
const DUSKITE_MINING_LEVEL = 30;
const SUCCEED = 0.4;
const MISS = 0.99;

let sim: Simulation;
let rolls: number[];

beforeEach(() => {
  rolls = [SUCCEED];
  sim = new Simulation(TILES, () => rolls.shift() ?? MISS);
});

const { addAt, attemptTicks, gather } = gatheringHarness(() => sim, "mining", {
  x: 4,
  y: 1,
});

test("a miner below Mining 30 is ignored at a Duskite vein", () => {
  addAt("a", xpForLevel(DUSKITE_MINING_LEVEL - 1));
  sim.queueGather("a", "mining", DUSKITE);
  expect(attemptTicks(20)).toEqual([]);
  expect(sim.state.players.get("a")!.action).toBe("");
});

test("a miner at Mining 30 mines Duskite ore from the vein", () => {
  addAt("a", xpForLevel(DUSKITE_MINING_LEVEL));
  const [event] = gather(DUSKITE);
  expect(event).toMatchObject({ type: "mine", success: true });
  expect(sim.state.players.get("a")!.inventory[0]).toBe("duskiteOre");
});

test.each([
  ["just under half gives bluestone", [0.499, MISS, MISS], ["bluestone"]],
  ["half gives no bluestone", [0.5, MISS, MISS], []],
  [
    "a gem roll under 1 in 20 and a pick just under 70% gives Murkstone",
    [MISS, 0.049, 0.699, MISS],
    ["murkstone"],
  ],
  ["a pick of 70% gives Gloamglass", [MISS, 0.04, 0.7, MISS], ["gloamglass"]],
  [
    "a pick just under 95% gives Gloamglass",
    [MISS, 0.04, 0.949, MISS],
    ["gloamglass"],
  ],
  ["a pick of 95% gives Nightheart", [MISS, 0.04, 0.95, MISS], ["nightheart"]],
  ["a gem roll of 1 in 20 gives no gem", [MISS, 0.05, MISS], []],
  [
    "an essence roll under 1 in 5 gives strange material",
    [MISS, MISS, 0.199],
    ["strangeMaterial"],
  ],
  [
    "an essence roll of 1 in 5 gives no strange material",
    [MISS, MISS, 0.2],
    [],
  ],
  [
    "all finds can land together",
    [0, 0, 0.95, 0],
    ["bluestone", "nightheart", "strangeMaterial"],
  ],
])("a Duskite mine where %s", (_name, finds, expected) => {
  addAt("a", xpForLevel(DUSKITE_MINING_LEVEL));
  rolls = [SUCCEED, MISS, ...finds];
  expect(gather(DUSKITE)).toEqual([
    { type: "mine", player: "a", success: true, count: 1, finds: expected },
  ]);
});

test("with every roll landing, a Duskite vein gives only its own finds", () => {
  addAt("a", xpForLevel(DUSKITE_MINING_LEVEL));
  rolls = [SUCCEED, ...Array<number>(20).fill(0)];
  expect(gather(DUSKITE)).toEqual([
    {
      type: "mine",
      player: "a",
      success: true,
      count: 2,
      finds: ["bluestone", "murkstone", "strangeMaterial"],
    },
  ]);
});

test.each([
  [0.149, 2],
  [0.15, 1],
])("a Duskite mine with a double roll of %f gives %i ore", (roll, count) => {
  addAt("a", xpForLevel(DUSKITE_MINING_LEVEL));
  rolls = [SUCCEED, roll];
  expect(gather(DUSKITE)).toEqual([
    { type: "mine", player: "a", success: true, count, finds: [] },
  ]);
});
