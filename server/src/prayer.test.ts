import { flatPlayerOf, parseRegion } from "@runic/shared";
import { expect, test } from "vitest";
import { newSave } from "./playerSave.ts";
import { Simulation } from "./simulation.ts";

test("Prayer starts full and restores one missing point every twenty ticks after login", () => {
  const sim = new Simulation(parseRegion("TTTTT\nTR..T\nTTTTT"), () => 0);
  sim.addPlayer("new");
  const fresh = sim.state.players.get("new")!;
  expect(fresh.skills.prayerXp).toBe(0);
  expect(fresh.prayerPoints).toBe(10);

  sim.addPlayer("a", { ...newSave({ x: 1, y: 1 }), prayerPoints: 8 });
  const player = sim.state.players.get("a")!;
  for (let i = 0; i < 19; i++) sim.tick();
  expect(player.prayerPoints).toBe(8);
  sim.tick();
  expect(player.prayerPoints).toBe(9);
  const saved = sim.saveOf("a")!;
  sim.removePlayer("a");
  sim.addPlayer("returning", saved);
  const returning = sim.state.players.get("returning")!;
  expect(returning.prayerPoints).toBe(9);
  for (let i = 0; i < 40; i++) sim.tick();
  expect(returning.prayerPoints).toBe(10);
});

test("burying takes one bone per click and shares seven percent with Mastery", () => {
  const sim = new Simulation(parseRegion("TTTTT\nTR..T\nTTTTT"), () => 0);
  sim.addPlayer("a", {
    ...newSave({ x: 1, y: 1 }),
    prayerXp: 45,
    inventory: ["bones", "heavyBones"],
    inventoryCounts: [2, 1],
  });
  const player = sim.state.players.get("a")!;
  sim.queueBury("a", 0);
  sim.tick();
  sim.tick();
  expect(player.skills.prayerXp).toBe(45);
  expect(player.inventoryCounts[0]).toBe(2);
  sim.tick();
  expect(player.skills.prayerXp).toBe(50);
  expect(player.inventoryCounts[0]).toBe(1);
  expect(player.inventory[0]).toBe("bones");
  expect(player.masteryHundredths).toBe(35);
  expect(player.prayerPoints).toBe(10);

  sim.queueBury("a", 1);
  for (let i = 0; i < 17; i++) sim.tick();
  expect(player.inventory[1]).toBe("");
  expect(player.inventoryCounts[1]).toBe(0);
  expect(player.skills.prayerXp).toBe(63);
  expect(player.skills.masteryXp).toBe(1);
  expect(player.masteryHundredths).toBe(26);
  expect(player.prayerPoints).toBe(11);
  expect(sim.saveOf("a")).toMatchObject({ prayerXp: 63, prayerPoints: 11 });
});

test("walking interrupts burial and only the latest burial click counts", () => {
  const sim = new Simulation(parseRegion("TTTTT\nTR..T\nTTTTT"), () => 0);
  sim.addPlayer("a", {
    ...newSave({ x: 1, y: 1 }),
    inventory: ["bones", "heavyBones", "rope"],
  });
  const player = sim.state.players.get("a")!;
  sim.queueBury("a", 0);
  sim.tick();
  sim.queueWalk("a", { x: 2, y: 1 });
  for (let i = 0; i < 3; i++) sim.tick();
  expect(player.skills.prayerXp).toBe(0);
  expect(player.inventory[0]).toBe("bones");

  sim.queueBury("a", 0);
  sim.tick();
  sim.queueBury("a", 1);
  for (let i = 0; i < 3; i++) sim.tick();
  expect(player.skills.prayerXp).toBe(13);
  expect(player.inventory[0]).toBe("bones");

  sim.queueBury("a", 2);
  sim.queueBury("a", -1);
  for (let i = 0; i < 3; i++) sim.tick();
  expect(player.skills.prayerXp).toBe(13);
  expect(player.inventory[2]).toBe("rope");
});

test("a burial never consumes a different item moved into the selected slot", () => {
  const sim = new Simulation(parseRegion("TTTTT\nTR..T\nTTTTT"), () => 0);
  sim.addPlayer("a", {
    ...newSave({ x: 1, y: 1 }),
    inventory: ["bones", "heavyBones"],
  });
  const player = sim.state.players.get("a")!;
  sim.queueBury("a", 0);
  sim.tick();
  sim.moveItem("a", 0, 1);
  sim.tick();
  sim.tick();
  expect([...player.inventory]).toEqual(["heavyBones", "bones"]);
  expect(player.skills.prayerXp).toBe(0);
});

test("a living player can finish burying even when an enemy swings at them", () => {
  const sim = new Simulation(parseRegion("TTTTT\nTRS.T\nTTTTT"), () => 0.99);
  sim.addPlayer("a", {
    ...newSave({ x: 1, y: 1 }),
    inventory: ["bones"],
  });
  sim.queueTarget("a", "0");
  for (let i = 0; i < 3; i++) sim.tick();
  sim.queueBury("a", 0);
  sim.tick();
  const player = sim.state.players.get("a")!;
  expect(flatPlayerOf(player)).toMatchObject({
    action: "burying",
    prayerXp: 0,
  });
  sim.events.length = 0;
  sim.tick(); // The Spider's first swing is four ticks after the attack starts.
  expect(sim.events).toContainEqual(
    expect.objectContaining({ type: "enemySwing", player: "a" }),
  );
  expect(flatPlayerOf(player)).toMatchObject({
    action: "burying",
    prayerXp: 0,
    dead: false,
  });
  sim.tick();
  expect(player.skills.prayerXp).toBe(5);
});

test("Prayer points still recover when a player falls on the recovery tick", () => {
  const rolls: number[] = [];
  const sim = new Simulation(
    parseRegion("TTTTT\nTRS.T\nTTTTT"),
    () => rolls.shift() ?? 0.99,
  );
  for (let i = 0; i < 15; i++) sim.tick();
  rolls.push(0.99, 0, 0.999);
  sim.addPlayer("a", {
    ...newSave({ x: 3, y: 1 }),
    health: 100,
    prayerPoints: 8,
  });
  sim.queueTarget("a", "0");
  for (let i = 0; i < 5; i++) sim.tick();
  const player = sim.state.players.get("a")!;
  expect(player.dead).toBe(true);
  expect(player.prayerPoints).toBe(9);
});
