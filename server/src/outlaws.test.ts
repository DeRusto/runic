import { parseRegion, type WorldEvent } from "@runic/shared";
import { expect, test } from "vitest";
import { MAX_XP } from "@runic/shared";
import { newSave } from "./playerSave.ts";
import type { PlayerSave } from "./saves.ts";
import { Simulation } from "./simulation.ts";

/** A flat strip with the player at the left end and one outlaw of `kind` at column `at`. */
function camp(
  kind: "outlaw" | "outlawArcher",
  at: number,
  fields: Partial<PlayerSave> = {},
) {
  const tiles = parseRegion("R" + ".".repeat(11) + "\n" + ".".repeat(12));
  tiles[0]![at] = { ...tiles[0]![at]!, enemy: kind };
  const sim = new Simulation(tiles, () => 0.99);
  sim.addPlayer("veteran", {
    ...newSave({ x: 0, y: 0 }),
    attackXp: MAX_XP,
    strengthXp: MAX_XP,
    defenseXp: MAX_XP,
    hitpointsXp: MAX_XP,
    health: 9000,
    ...fields,
  });
  const enemy = sim.state.enemies.get("0")!;
  const run = (ticks: number) => {
    const events: WorldEvent[] = [];
    for (let i = 0; i < ticks; i++) {
      sim.tick();
      events.push(...sim.events.splice(0));
    }
    return events.filter((event) => event.type === "enemySwing");
  };
  return { enemy, run };
}

test("an Outlaw attacks a max-level player on sight within five tiles", () => {
  const { enemy, run } = camp("outlaw", 5);
  const swings = run(30);
  expect(enemy.state).toBe("fighting");
  expect(swings.length).toBeGreaterThan(0);
});

test("an Outlaw leaves a player beyond its notice range alone", () => {
  const { enemy, run } = camp("outlaw", 7);
  expect(run(30)).toEqual([]);
  expect(enemy.state).toBe("idle");
});

test("an Outlaw archer notices from six tiles, steps to five and shoots from there", () => {
  const { enemy, run } = camp("outlawArcher", 6, { health: 9000 });
  const swings = run(30);
  expect(swings.length).toBeGreaterThan(0);
  expect(enemy.state).toBe("fighting");
  expect(enemy.x).toBe(5);
});

test("an idle Outlaw never wanders out of its home's Wilderness band", () => {
  const tiles = parseRegion(
    "R" + ".".repeat(5) + "\n" + ".".repeat(6) + "\n" + ".".repeat(6),
  );
  tiles.forEach((row, y) =>
    row.forEach((tile, x) => {
      row[x] = { ...tile, wilderness: y === 0 ? "shallow" : "deep" };
    }),
  );
  tiles[1]![2] = { ...tiles[1]![2]!, enemy: "outlaw" };
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sim = new Simulation(tiles, random);
  const enemy = sim.state.enemies.get("0")!;
  for (let tick = 0; tick < 400; tick++) {
    sim.tick();
    expect(tiles[enemy.y]![enemy.x]!.wilderness).toBe("deep");
  }
});
