import { describe, expect, test } from "vitest";
import {
  DEFAULT_ELITE_PIECES,
  eliteItemsOf,
  eliteTierOf,
  pieceItemsAt,
  rollEliteRow,
} from "./eliteRow.ts";
import { ENEMIES, type EnemyKind } from "./enemies.ts";
import { gearOf } from "./gear.ts";
import { TIERS } from "./region.ts";

/** Hands out these rolls in order, then 0.99 forever. */
const seeded =
  (...values: number[]) =>
  () =>
    values.shift() ?? 0.99;

const ELITE_KINDS = (Object.keys(ENEMIES) as EnemyKind[]).filter(
  (kind) => !ENEMIES[kind].docile,
);

describe("the elite row's tier", () => {
  test.each([
    [1, "copper"],
    [4, "copper"],
    [5, "bronze"],
    [12, "iron"],
    [19, "steel"],
    [20, "emberite"],
    [29, "brightember"],
    [30, "duskite"],
    [45, "duskite"],
  ] as const)(
    "is the highest metal whose gate is at or below level %i: %s",
    (level, tier) => {
      expect(eliteTierOf(level)).toBe(tier);
    },
  );

  test("is Iron for the level-12 Skeleton and Emberite for the level-20 Cinderhorn", () => {
    expect(ENEMIES.skeleton.level).toBe(12);
    expect(ENEMIES.cinderhorn.level).toBe(20);
    expect(eliteTierOf(ENEMIES.skeleton.level)).toBe("iron");
    expect(eliteTierOf(ENEMIES.cinderhorn.level)).toBe("emberite");
  });
});

describe("the elite row's pieces", () => {
  test("default to swords, bows, body armour and helmets", () => {
    expect(
      DEFAULT_ELITE_PIECES.map((piece) => pieceItemsAt(piece, "iron")),
    ).toEqual([["ironSword"], ["oakBow"], ["ironChestplate"], ["ironHelmet"]]);
  });

  test("leave out a piece the tier has none of, such as a Bronze bow", () => {
    expect(pieceItemsAt("bow", "bronze")).toEqual([]);
  });

  test("give a cape of any of the three Virtues", () => {
    expect(pieceItemsAt("cape", "emberite")).toEqual([
      "emberiteMightCape",
      "emberiteFortitudeCape",
      "emberiteAvoidanceCape",
    ]);
  });

  test.each(ELITE_KINDS)(
    "are set for %s, which can return as an elite",
    (kind) => {
      expect(ENEMIES[kind].elitePieces?.length).toBeGreaterThan(0);
      expect(eliteItemsOf(kind).length).toBeGreaterThan(0);
    },
  );

  test("are rings and necks for the Skeleton Mage", () => {
    expect(eliteItemsOf("skeletonMage").flat()).toEqual([
      "steelRing",
      "steelAmulet",
    ]);
  });

  test("are hide gear of its band for the Cinderhorn", () => {
    expect(eliteItemsOf("cinderhorn").flat()).toEqual([
      "emberiteGloves",
      "emberiteBoots",
      "emberiteMightCape",
      "emberiteFortitudeCape",
      "emberiteAvoidanceCape",
    ]);
  });

  test.each(ELITE_KINDS)(
    "for %s are gear at exactly its tier, never arrows",
    (kind) => {
      const gate = gearOf(`${eliteTierOf(ENEMIES[kind].level)}Sword`)!.level;
      for (const item of eliteItemsOf(kind).flat()) {
        const gear = gearOf(item)!;
        expect(gear.level).toBe(gate);
        expect(gear.slot).not.toBe("ammo");
        expect(gear.thrown).toBeFalsy();
      }
    },
  );

  test.each(TIERS)("at %s never include ammo of any kind", (tier) => {
    const pieces = [
      ...DEFAULT_ELITE_PIECES,
      ...ELITE_KINDS.flatMap((kind) => ENEMIES[kind].elitePieces ?? []),
    ];
    for (const piece of pieces)
      for (const item of pieceItemsAt(piece, tier))
        expect(gearOf(item)!.slot).not.toBe("ammo");
  });
});

describe("rolling the elite row", () => {
  test("gives each damager a piece 1 time in 4, rolled for each one", () => {
    // a misses at 0.25; b lands at 0.2499, picks the first piece (sword), and stays plain at 0.4.
    expect(
      rollEliteRow("skeleton", ["a", "b"], seeded(0.25, 0.2499, 0, 0.4)),
    ).toEqual([{ player: "b", item: "ironSword", count: 1 }]);
  });

  test("picks each piece at equal odds", () => {
    const pieceOf = (roll: number) =>
      rollEliteRow("skeleton", ["a"], seeded(0, roll, 0.99))[0]!.item;
    expect([0, 0.33, 0.34, 0.66, 0.67, 0.99].map(pieceOf)).toEqual([
      "ironSword",
      "ironSword",
      "ironShield",
      "ironShield",
      "ironHelmet",
      "ironHelmet",
    ]);
  });

  test("comes out improved under 40% and uncommon unless the rare roll is under one in five", () => {
    expect(
      rollEliteRow("skeleton", ["a"], seeded(0, 0, 0.399, 0.2, 0.67)),
    ).toEqual([
      { player: "a", item: "ironSword:uncommon:avoidance", count: 1 },
    ]);
    expect(rollEliteRow("skeleton", ["a"], seeded(0, 0, 0.4))).toEqual([
      { player: "a", item: "ironSword", count: 1 },
    ]);
  });

  test("comes out rare one improved piece in five", () => {
    expect(rollEliteRow("skeleton", ["a"], seeded(0, 0, 0, 0.199, 0))).toEqual([
      { player: "a", item: "ironSword:rare:fortitude", count: 1 },
    ]);
  });

  test("picks each Virtue at equal odds", () => {
    const virtueOf = (roll: number) =>
      rollEliteRow("skeleton", ["a"], seeded(0, 0, 0, 0.5, roll))[0]!.item;
    expect([0.33, 0.34, 0.67].map(virtueOf)).toEqual([
      "ironSword:uncommon:fortitude",
      "ironSword:uncommon:might",
      "ironSword:uncommon:avoidance",
    ]);
  });

  test("marks a beast's piece as a hoard", () => {
    // piece 0.5 of three is the boots; plain at 0.99.
    expect(rollEliteRow("cinderhorn", ["a"], seeded(0, 0.5))).toEqual([
      { player: "a", item: "emberiteBoots", count: 1, hoard: true },
    ]);
  });
});
