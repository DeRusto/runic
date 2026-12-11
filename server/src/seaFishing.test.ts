import {
  gatherRefusal,
  parseRegion,
  xpForLevel,
  type SitePool,
} from "@runic/shared";
import { beforeEach, expect, test } from "vitest";
import { gatheringHarness } from "./gatheringHarness.ts";
import { Simulation } from "./simulation.ts";

// The respawn tile is (1,1); the sea is row 2's water, and the spot at (3,2) is fished from (3,1).
const TILES = parseRegion(
  ["TTTTTTTTT", "TR......T", "T.≈≈≈...T", "TTTTTTTTT"].join("\n"),
);
const SPOT = "3,2";
const POOL: SitePool = {
  skill: "fishing",
  kind: "sea",
  active: 1,
  spots: [{ x: 3, y: 2 }],
};
const FAIL = 0.99;
const SUCCEED = 0.4;

let sim: Simulation;
let rolls: number[];

beforeEach(() => {
  rolls = [];
  sim = new Simulation(TILES, () => rolls.shift() ?? FAIL, [POOL]);
});

const player = (id = "a") => sim.state.players.get(id)!;
const harness = gatheringHarness(() => sim, "fishing", { x: 3, y: 1 });
const addAt = (id: string, fishingXp: number) => harness.addAt(id, fishingXp);
const fish = (id = "a") => harness.gather(SPOT, id);

test("the sea blocks walking, with or without a spot on it", () => {
  addAt("a", xpForLevel(25));
  sim.queueWalk("a", { x: 4, y: 2 });
  for (let i = 0; i < 10; i++) sim.tick();
  expect(player()).not.toMatchObject({ x: 4, y: 2 });
});

test("a fisher below Fishing 25 is told what a sea spot needs and catches nothing", () => {
  addAt("a", xpForLevel(24));
  expect(gatherRefusal("fishing", "sea", 5, player())).toBe(
    "You need Fishing 25 to fish this.",
  );
  rolls = [SUCCEED];
  expect(fish()).toEqual([]);
});

test("at Fishing 25 a sea spot gives a mullet, whatever the better rolls", () => {
  addAt("a", xpForLevel(25));
  rolls = [SUCCEED, 0, 0];
  fish();
  expect(player().inventory[0]).toBe("mullet");
  expect(player().skills.fishingXp).toBe(xpForLevel(25) + 40);
});

test("at Fishing 30 a sea bass comes up on a 30% roll", () => {
  addAt("a", xpForLevel(30));
  rolls = [SUCCEED, 0.29];
  fish();
  expect(player().inventory[0]).toBe("seaBass");
  expect(player().skills.fishingXp).toBe(xpForLevel(30) + 52);
});

test("at Fishing 40 a conger comes up on a 20% roll, and a miss falls to the bass roll", () => {
  addAt("a", xpForLevel(40));
  rolls = [SUCCEED, 0.19];
  fish();
  rolls = [SUCCEED, 0.2, 0.29];
  fish();
  expect([...player().inventory].slice(0, 2)).toEqual(["conger", "seaBass"]);
});

test("below Fishing 40 no conger comes up, and below 30 no sea bass", () => {
  addAt("a", xpForLevel(39));
  rolls = [SUCCEED, 0, 0];
  fish();
  expect(player().inventory[0]).toBe("seaBass");
  sim = new Simulation(TILES, () => rolls.shift() ?? FAIL, [POOL]);
  addAt("a", xpForLevel(29));
  rolls = [SUCCEED, 0, 0];
  fish();
  expect(player().inventory[0]).toBe("mullet");
});
