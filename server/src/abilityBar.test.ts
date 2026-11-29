import { parseRegion } from "@runic/shared";
import { expect, test } from "vitest";
import { newSave } from "./playerSave.ts";
import { Simulation } from "./simulation.ts";

test("bar edits validate entries, swap and clear, and survive logging out", () => {
  const sim = new Simulation(parseRegion("TTT\nTRT\nTTT"), () => 0);
  const oldSave = {
    ...newSave({ x: 1, y: 1 }),
    inventory: ["berry"],
    health: 750,
  };
  sim.addPlayer("first", oldSave, "mage");
  const slots = (id: string) => sim.saveOf(id)!.abilitySlots!;
  expect(slots("first")).toEqual(Array(10).fill(""));

  sim.editAbilityBar("first", { slot: 0, entry: "airDart" });
  sim.editAbilityBar("first", { slot: 1, entry: "berry" });
  sim.editAbilityBar("first", { slot: 2, entry: "coinTurn" });
  sim.editAbilityBar("first", { slot: 0, entry: "unknown" });
  sim.editAbilityBar("first", { slot: 0, from: 10 });
  sim.editAbilityBar("first", { slot: 0, from: 1 });
  sim.editAbilityBar("first", { slot: 2 });
  sim.editAbilityBar("ghost", { slot: 0, entry: "airDart" });
  expect(slots("first")).toEqual(["berry", "airDart", ...Array(8).fill("")]);

  const saved = sim.saveOf("first")!;
  sim.removePlayer("first");
  sim.addPlayer("back", saved, "mage");
  expect(slots("back")).toEqual(saved.abilitySlots);
  expect(sim.saveOf("back")).toEqual(saved);
  expect(saved.inventory).toEqual(["berry"]);
  expect(saved.health).toBe(750);
});

test("a locked prayer can be saved on the bar and an unknown prayer cannot replace it", () => {
  const sim = new Simulation(parseRegion("TTT\nTRT\nTTT"), () => 0);
  sim.addPlayer("first");
  sim.editAbilityBar("first", { slot: 9, entry: "lightStep" });
  sim.editAbilityBar("first", { slot: 9, entry: "unknownPrayer" });

  const saved = sim.saveOf("first")!;
  sim.removePlayer("first");
  sim.addPlayer("back", saved);
  expect(sim.saveOf("back")!.abilitySlots).toEqual([
    ...Array(9).fill(""),
    "lightStep",
  ]);
});
