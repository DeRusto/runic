import { describe, expect, test } from "vitest";
import { rollLoot } from "./combat.ts";
import { AREA_TIER_LEVEL, ENEMIES, type EnemyKind } from "./enemies.ts";
import { gearOf } from "./gear.ts";

/** Hands out these rolls in order, then 0.99 forever. */
const seeded =
  (...values: number[]) =>
  () =>
    values.shift() ?? 0.99;

const swordTable = [
  { category: "gear", chance: 1, items: [{ item: "copperSword" }] },
] as const;
const arrowTable = [
  {
    category: "gear",
    chance: 1,
    items: [{ item: "copperArrow", count: [5, 10] }],
  },
] as const;

describe("a gear drop", () => {
  test("comes out plain when the improved roll is at 4% or above", () => {
    expect(rollLoot(swordTable, ["a"], seeded(0.04))).toEqual([
      { player: "a", item: "copperSword", count: 1 },
    ]);
  });

  test("comes out uncommon with a Virtue when the improved roll is under 4%", () => {
    // improved, not rare (0.5 >= 1/5), Virtue 0 of three = fortitude
    expect(rollLoot(swordTable, ["a"], seeded(0.039, 0.5, 0))).toEqual([
      { player: "a", item: "copperSword:uncommon:fortitude", count: 1 },
    ]);
  });

  test("comes out rare when the rare roll is under one in five", () => {
    expect(rollLoot(swordTable, ["a"], seeded(0, 0.199, 0.99))).toEqual([
      { player: "a", item: "copperSword:rare:avoidance", count: 1 },
    ]);
  });

  test("picks each of the three Virtues at equal odds", () => {
    const virtueOf = (roll: number) =>
      rollLoot(swordTable, ["a"], seeded(0, 0.5, roll))[0]!.item;
    expect([0.33, 0.34, 0.67].map(virtueOf)).toEqual([
      "copperSword:uncommon:fortitude",
      "copperSword:uncommon:might",
      "copperSword:uncommon:avoidance",
    ]);
  });

  test("never rolls improvement for arrows", () => {
    const [drop] = rollLoot(arrowTable, ["a"], seeded(0.5, 0, 0, 0));
    expect(drop).toEqual({ player: "a", item: "copperArrow", count: 8 });
  });

  test("never rolls improvement for a quest row, which quests match by plain id", () => {
    const table = [
      { category: "quest", chance: 1, items: [{ item: "copperSword" }] },
    ] as const;
    expect(rollLoot(table, ["a"], seeded(0, 0, 0))).toEqual([
      { player: "a", item: "copperSword", count: 1 },
    ]);
  });

  test("never rolls improvement for a material", () => {
    const table = [
      { category: "material", chance: 1, items: [{ item: "spiderSilk" }] },
    ] as const;
    expect(rollLoot(table, ["a"], seeded(0, 0, 0))).toEqual([
      { player: "a", item: "spiderSilk", count: 1 },
    ]);
  });
});

/** The gate level of the top metal in each enemy's area (#384). */
describe("every enemy's gear drops", () => {
  test.each(Object.keys(ENEMIES) as EnemyKind[])(
    "%s lists only gear below its area's tier",
    (kind) => {
      const { loot } = ENEMIES[kind];
      const areaTierLevel = AREA_TIER_LEVEL[kind];
      for (const { items } of loot)
        for (const { item } of items) {
          const gear = gearOf(item);
          if (gear) expect(gear.level).toBeLessThan(areaTierLevel);
        }
    },
  );
});
