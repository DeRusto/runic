import { parseRegion } from "@runic/shared";
import { expect, test } from "vitest";
import { Simulation } from "./simulation.ts";

test("an enemy attack order syncs the enemy id and swings at the enemy beside another player", () => {
  const tiles = parseRegion("TTTTTTT\nTR.S..T\nTTTTTTT");
  const sim = new Simulation(tiles, () => 0.99);
  sim.addPlayer("attacker");
  sim.addPlayer("bystander", {
    x: 3,
    y: 1,
    defenseXp: 0,
    herblawXp: 0,
    hitpointsXp: 4050,
    health: 1000,
    inventory: [],
  });

  sim.queueTarget("attacker", "0");
  sim.tick();

  expect(sim.state.players.get("attacker")).toMatchObject({
    x: 2,
    action: "fighting",
    target: "0",
  });
  expect(sim.events.filter((event) => event.type === "playerSwing")).toEqual([
    {
      type: "playerSwing",
      player: "attacker",
      enemy: "0",
      damage: 0,
      critical: false,
    },
  ]);
  expect(sim.state.players.get("bystander")!.health).toBe(1000);
});
