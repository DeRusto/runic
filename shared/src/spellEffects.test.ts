import { expect, test } from "vitest";
import { enemyHitChance } from "./stats.ts";
import { burnDamage, effectOf, refreshEffect } from "./spellEffects.ts";

test("air weakens by five or ten points for twenty ticks and keeps the enemy hit floor", () => {
  expect(effectOf("airDart")).toEqual({
    element: "air",
    strength: 5,
    durationTicks: 20,
  });
  expect(effectOf("airSurge")).toEqual({
    element: "air",
    strength: 10,
    durationTicks: 20,
  });
  expect(enemyHitChance("skeleton", 0, "magic", false, 5)).toBeCloseTo(0.4);
  expect(enemyHitChance("skeleton", 0, "magic", false, 10)).toBeCloseTo(0.35);
  expect(enemyHitChance("skeleton", 100, "magic", false, 10)).toBe(0.05);
});

test("a dart refreshes a running surge at full strength, then starts at dart strength once it expires", () => {
  const surge = refreshEffect(effectOf("airSurge")!, undefined, 1);
  expect(refreshEffect(effectOf("airDart")!, surge, 11)).toMatchObject({
    strength: 10,
    endTick: 31,
  });
  expect(refreshEffect(effectOf("airDart")!, surge, 21)).toMatchObject({
    strength: 5,
    endTick: 41,
  });
});

test("water delays the undelayed swing by four or eight ticks without stacking", () => {
  const water = refreshEffect(effectOf("waterSurge")!, undefined, 1, 5);
  expect(water.endTick).toBe(13);
  expect(refreshEffect(effectOf("waterDart")!, water, 11, 11).endTick).toBe(19);
  expect(refreshEffect(effectOf("waterDart")!, undefined, 1, 5).endTick).toBe(
    9,
  );
});

test("earth holds for six or twelve ticks and a surge replaces a dart", () => {
  const dart = refreshEffect(effectOf("earthDart")!, undefined, 1);
  expect(dart.endTick).toBe(7);
  const surge = refreshEffect(effectOf("earthSurge")!, dart, 2);
  expect(surge.endTick).toBe(14);
  expect(refreshEffect(effectOf("earthDart")!, surge, 11).endTick).toBe(23);
});

test("fire dart and surge burn for six ticks at ten and twenty percent", () => {
  expect(effectOf("fireDart")).toEqual({
    element: "fire",
    strength: 10,
    durationTicks: 6,
  });
  expect(effectOf("fireSurge")).toEqual({
    element: "fire",
    strength: 20,
    durationTicks: 6,
  });
});

test("burn hits round to the nearest point with a minimum of one", () => {
  expect(burnDamage(1, 10)).toBe(1);
  expect(burnDamage(104, 10)).toBe(10);
  expect(burnDamage(105, 10)).toBe(11);
  expect(burnDamage(103, 20)).toBe(21);
});
