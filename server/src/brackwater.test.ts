import {
  INVENTORY_SLOTS,
  VILLAGERS,
  parseRegion,
  xpForLevel,
} from "@runic/shared";
import { expect, test } from "vitest";
import { Simulation } from "./simulation.ts";

const TILES = parseRegion(
  ["TTTTTTT", "TR....T", "T..G.9T", "TTTTTTT"].join("\n"),
);

test("Maelis tells a visitor about the Saltfen and where to fish the sea", () => {
  const sim = new Simulation(TILES, () => 0.99);
  sim.addPlayer("a");
  sim.queueVisit("a", "maelis");
  for (let tick = 0; tick < 12; tick++) sim.tick();

  expect(sim.events).toContainEqual({
    type: "talk",
    player: "a",
    villager: "maelis",
    node: "greet",
  });
  const { lines, choices } = VILLAGERS.maelis.nodes.greet;
  const said = lines.map(({ text }) => text).join(" ");
  expect(said).toMatch(/Saltfen/);
  expect(said).toMatch(/sea spots/i);
  expect(said).toMatch(/Fishing 25/);
  expect(choices.map((choice) => choice.text)).toEqual(["Bye."]);
});

test("a fisher walks to the range to cook a sea catch", () => {
  const sim = new Simulation(TILES, () => 0.99);
  const inventory = Array<string>(INVENTORY_SLOTS).fill("");
  const inventoryCounts = Array<number>(INVENTORY_SLOTS).fill(0);
  inventory[0] = "mullet";
  inventoryCounts[0] = 1;
  sim.addPlayer("a", {
    x: 1,
    y: 1,
    health: 1000,
    defenseXp: 0,
    hitpointsXp: 4050,
    herblawXp: 0,
    inventory,
    inventoryCounts,
    cookingXp: xpForLevel(25),
  });
  sim.queueMake("a", { item: "cookedMullet", all: false });
  for (let tick = 0; tick < 16; tick++) sim.tick();

  const player = sim.state.players.get("a")!;
  expect([...player.inventory]).toContain("cookedMullet");
  expect([...player.inventory]).not.toContain("mullet");
  expect(player.skills.cookingXp).toBe(xpForLevel(25) + 70);
});
