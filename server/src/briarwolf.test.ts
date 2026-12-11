import { parseRegion } from "@runic/shared";
import { expect, test } from "vitest";
import { newSave } from "./playerSave.ts";
import { Simulation } from "./simulation.ts";

function packRegion() {
  const tiles = parseRegion(
    ".........\n.........\nR........\n.........\n.........",
  );
  for (const y of [1, 2, 3]) {
    tiles[y] = tiles[y]!.map((tile) => ({ ...tile, wilderness: "shallow" }));
    tiles[y]![5] = { ...tiles[y]![5]!, enemy: "briarwolf", enemyPack: "west" };
  }
  return tiles;
}

test("all three Briarwolves attack a high-level player who enters notice range", () => {
  const sim = new Simulation(packRegion(), () => 0.99);
  sim.addPlayer("veteran", {
    ...newSave({ x: 1, y: 2 }),
    attackXp: 400_000,
    strengthXp: 400_000,
    defenseXp: 400_000,
    hitpointsXp: 400_000,
    health: 5000,
  });
  sim.tick();
  expect([...sim.state.enemies.values()].map(({ state }) => state)).toEqual([
    "idle",
    "idle",
    "idle",
  ]);

  sim.queueWalk("veteran", { x: 2, y: 2 });
  const attackers = new Set<string>();
  for (let tick = 0; tick < 12; tick++) {
    sim.tick();
    for (const event of sim.events.splice(0)) {
      if (event.type === "enemySwing" && event.player === "veteran")
        attackers.add(event.enemy);
    }
  }
  expect(attackers.size).toBe(3);
  expect(
    new Set([...sim.state.enemies.values()].map(({ x, y }) => `${x},${y}`))
      .size,
  ).toBe(3);
});

test("a Briarwolf pack spreads out around the player when there is room", () => {
  const tiles = packRegion();
  const home = tiles[1]![5]!;
  tiles[1]![5] = { ground: "grass", blocks: false, wilderness: "shallow" };
  tiles[2]![6] = home;
  const sim = new Simulation(tiles, () => 0.99);
  sim.addPlayer("a", newSave({ x: 3, y: 2 }));
  for (let tick = 0; tick < 12; tick++) sim.tick();
  const wolves = [...sim.state.enemies.values()];
  expect(wolves.map(({ state }) => state)).toEqual(Array(3).fill("fighting"));
  expect(new Set(wolves.map(({ x, y }) => `${x},${y}`)).size).toBe(3);
});

test("an idle Briarwolf pack changes tiles together within the shallow band", () => {
  const rolls = [0, 0, 0, 0.99, 0, 0];
  const sim = new Simulation(packRegion(), () => rolls.shift() ?? 0);
  const positions = () =>
    [...sim.state.enemies.values()].map(({ x, y }) => ({ x, y }));
  const homes = positions();
  const visited = new Set<string>();
  for (let tick = 0; tick < 30; tick++) {
    sim.tick();
    const positionsNow = positions();
    const offset = positionsNow[0]!.x - homes[0]!.x;
    expect(positionsNow).toEqual(
      homes.map(({ x, y }) => ({ x: x + offset, y })),
    );
    visited.add(JSON.stringify(positionsNow));
  }
  expect(visited.size).toBeGreaterThan(1);
});

test("only one Briarwolf pack attacks a player standing between two packs", () => {
  const tiles = parseRegion(
    "...........\n...........\nR..........\n...........\n...........",
  );
  for (const y of [1, 2, 3]) {
    tiles[y] = tiles[y]!.map((tile) => ({ ...tile, wilderness: "shallow" }));
    for (const [x, pack] of [
      [2, "west"],
      [8, "east"],
    ] as const)
      tiles[y]![x] = { ...tiles[y]![x]!, enemy: "briarwolf", enemyPack: pack };
  }
  const sim = new Simulation(tiles, () => 0.99);
  sim.addPlayer("a", { ...newSave({ x: 5, y: 2 }), health: 5000 });
  for (let tick = 0; tick < 12; tick++) sim.tick();
  const fightingColumns = [...sim.state.enemies.values()]
    .filter(({ state }) => state === "fighting")
    .map(({ x }) => (x < 5 ? "west" : "east"));
  expect(fightingColumns).toHaveLength(3);
  expect(new Set(fightingColumns).size).toBe(1);
});
