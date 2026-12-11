import {
  CURIOS,
  ENEMIES,
  INVENTORY_SLOTS,
  parseRegion,
  storePaysFor,
  valueOf,
} from "@runic/shared";
import { expect, test } from "vitest";
import { newSave } from "./playerSave.ts";
import { Simulation } from "./simulation.ts";

/** The Tarn Ox's curios, commonest first. */
const OX_CURIOS = ENEMIES.tarnOx.loot
  .find(({ category }) => category === "curio")!
  .items.map(({ item }) => item);

/** A Tarn Ox one hit from death beside player `a`, killed on the first swing: three rolls land the hit, then `curioRoll` is the curio row's chance; every other roll is 0. */
function oxKill(curioRoll: number) {
  const rolls = [0, 0, 0, curioRoll];
  const sim = new Simulation(parseRegion("R.X.."), () => rolls.shift() ?? 0);
  sim.addPlayer("a", newSave({ x: 1, y: 0 }), "a");
  sim.state.enemies.get("0")!.health = 1;
  sim.queueTarget("a", "0");
  for (let i = 0; i < 10; i++) sim.tick();
  expect(sim.state.enemies.get("0")!.state).toBe("dead");
  return { sim, drops: [...sim.state.groundItems].map(([, drop]) => drop) };
}

test("a kill whose curio roll lands leaves that curio for the damager, with a line naming it", () => {
  const { sim, drops } = oxKill(0.04);
  expect(drops).toContainEqual(
    expect.objectContaining({ item: OX_CURIOS[0], count: 1, owner: "a" }),
  );
  expect(
    sim.events.filter((event) => event.type === "told").map((e) => e.line),
  ).toContain("You find an [Ox bell]. It is on the ground.");
});

test("a kill whose curio roll misses leaves no curio", () => {
  const { drops } = oxKill(0.99);
  expect(drops.map(({ item }) => item)).not.toContain(OX_CURIOS[0]);
  for (const { item } of drops) expect(Object.keys(CURIOS)).not.toContain(item);
});

test("Marta buys a curio for its coins", () => {
  const sim = new Simulation(
    parseRegion(
      ["TTTTTTTTT", "TR.....MT", "T.......T", "TB......T", "TTTTTTTTT"].join(
        "\n",
      ),
    ),
    () => 0.99,
  );
  const curio = OX_CURIOS[0]!;
  const inventory = Array<string>(INVENTORY_SLOTS).fill("");
  const inventoryCounts = Array<number>(INVENTORY_SLOTS).fill(0);
  inventory[0] = curio;
  inventoryCounts[0] = 3;
  sim.addPlayer("a", {
    ...newSave({ x: 6, y: 1 }),
    inventory,
    inventoryCounts,
  });
  sim.queueVisit("a", "marta", "openStore");
  sim.tick();
  sim.deal("a", { buy: [], sell: [{ item: curio, count: 3 }] });
  sim.tick();
  const me = sim.state.players.get("a")!;
  const pays = storePaysFor(valueOf(curio));
  expect([...me.inventory].slice(0, 1)).toEqual(["coins"]);
  expect(me.inventoryCounts[0]).toBe(3 * pays);
  expect(pays).toBeGreaterThanOrEqual(1);
  expect(pays).toBeLessThanOrEqual(5);
});
