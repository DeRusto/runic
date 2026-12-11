import { parseRegion, xpForLevel } from "@runic/shared";
import { beforeEach, expect, test } from "vitest";
import {
  addGatherer,
  gatheringHarness,
  seededRandom,
} from "./gatheringHarness.ts";
import { Simulation } from "./simulation.ts";

// The respawn tile is (1,1); the Duskite vein stands at (5,1), reached from (4,1).
const TILES = parseRegion(
  ["TTTTTTTTT", "TR...^..T", "T.......T", "TTTTTTTTT"].join("\n"),
);
const DUSKITE = "5,1";
const DUSKITE_MINING_LEVEL = 30;
const SUCCEED = 0.4;
const SHARE_MARGIN = 0.03;
const MINES = 3000;

let sim: Simulation;
let roll: number;

beforeEach(() => {
  roll = SUCCEED;
  sim = new Simulation(TILES, () => roll);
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

/** How many of each find `MINES` successes on a fresh, full vein gave. */
const mineMany = () => {
  const random = seededRandom(12345);
  const finds = new Map<string, number>();
  for (let i = 0; i < MINES; i++) {
    const fresh = new Simulation(TILES, random);
    addGatherer(fresh, "mining", "a", xpForLevel(99), { x: 4, y: 1 }, [
      "pickaxe",
    ]);
    fresh.queueGather("a", "mining", DUSKITE);
    for (let t = 0; t < 8; t++) {
      fresh.tick();
      for (const event of fresh.events.splice(0)) {
        if (event.type !== "mine" || !event.success) continue;
        for (const found of event.finds)
          finds.set(found, (finds.get(found) ?? 0) + 1);
      }
    }
  }
  return finds;
};

test("over many mines a Duskite vein gives bluestone half the time, a gem 1 in 20 and the essence find", () => {
  const finds = mineMany();
  const share = (items: string[]) =>
    items.reduce((sum, item) => sum + (finds.get(item) ?? 0), 0) / MINES;
  expect(share(["bluestone"])).toBeGreaterThan(1 / 2 - 0.05);
  expect(share(["bluestone"])).toBeLessThan(1 / 2 + 0.05);
  const gems = ["murkstone", "gloamglass", "nightheart"];
  expect(share(gems)).toBeGreaterThan(1 / 20 - SHARE_MARGIN / 2);
  expect(share(gems)).toBeLessThan(1 / 20 + SHARE_MARGIN / 2);
  expect(share(["strangeMaterial"])).toBeGreaterThan(0.2 - 0.04);
  expect(share(["strangeMaterial"])).toBeLessThan(0.2 + 0.04);
  for (const other of ["tin", "coal", "ashstone", "cinderglass", "heartflame"])
    expect(finds.get(other)).toBeUndefined();
});

test("the gems come murkstone most often and nightheart rarest", () => {
  const finds = mineMany();
  expect(finds.get("murkstone")!).toBeGreaterThan(finds.get("gloamglass")!);
  expect(finds.get("gloamglass")!).toBeGreaterThan(
    finds.get("nightheart") ?? 0,
  );
});
