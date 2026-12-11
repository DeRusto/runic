import { expect, test } from "vitest";
import { AREA_TIER_LEVEL, ENEMIES } from "./enemies.ts";
import { RUNES } from "./runecrafting.ts";
import { STRONGBOXES } from "./strongboxes.ts";

const COIN_CARRIERS = [
  ["imp", [3, 8], "boneyard"],
  ["skeleton", [5, 15], "boneyard"],
  ["skeletonMage", [10, 25], "hollow"],
  ["cairnWarden", [20, 50], "boneyard"],
  ["outlaw", [24, 58], "boneyard"],
  ["outlawArcher", [20, 50], "boneyard"],
] as const;

test.each(COIN_CARRIERS)(
  "%s has one coin row with a smaller range than its strongbox",
  (kind, count, box) => {
    const rows = ENEMIES[kind].loot.filter(
      ({ category }) => category === "coin",
    );
    expect(rows).toEqual([
      { category: "coin", chance: 1 / 3, items: [{ item: "coins", count }] },
    ]);
    expect(count[0]).toBeLessThan(STRONGBOXES[box].coins.fewest);
    expect(count[1]).toBeLessThan(STRONGBOXES[box].coins.most);
  },
);

test("the Skeleton Mage has one rune row with small counts of all four elemental runes", () => {
  const rows = ENEMIES.skeletonMage.loot.filter(
    ({ category }) => category === "rune",
  );
  expect(rows).toEqual([
    {
      category: "rune",
      chance: 1 / 2,
      items: ["airRune", "waterRune", "earthRune", "fireRune"].map((item) => ({
        item,
        count: [1, 3],
      })),
    },
  ]);
});

test("only carriers and the Gorger's bag list coins, and only the Mage lists runes, all elemental", () => {
  const carriers = new Set<string>(COIN_CARRIERS.map(([kind]) => kind));
  for (const [kind, { loot }] of Object.entries(ENEMIES)) {
    for (const { category, items } of loot) {
      for (const { item } of items) {
        expect(item, kind).not.toBe("focusRune");
        expect(item, kind).not.toBe("furyRune");
        if (RUNES.some((rune) => rune === item)) {
          expect(kind).toBe("skeletonMage");
          expect(category).toBe("rune");
        }
        if (item === "coins") {
          if (kind === "gorger") expect(category).toBe("material");
          else {
            expect(carriers.has(kind), kind).toBe(true);
            expect(category).toBe("coin");
          }
        }
      }
    }
  }
});

test("a Spider keeps its combat stats and drops silk and a leg", () => {
  expect(ENEMIES.spider).toEqual({
    level: 4,
    beast: true,
    elitePieces: ["ring", "amulet"],
    health: 800,
    hitChance: 0.35,
    accuracy: 0,
    style: "melee",
    maxDamage: 200,
    swingIntervalTicks: 8,
    firstSwingDelayTicks: 4,
    returnTicks: 150,
    wanderChance: 0.1,
    wanderTiles: 5,
    leashTiles: 4,
    loot: [
      {
        category: "material",
        chance: 1,
        items: [{ item: "spiderSilk", count: [1, 2] }],
      },
      { category: "material", chance: 1, items: [{ item: "rawSpiderLeg" }] },
      {
        category: "curio",
        chance: 0.1,
        items: [
          { item: "webbedFly", weight: 4 },
          { item: "silkDoily", weight: 1 },
        ],
      },
    ],
  });
});

test("#238's three hide creatures stand and pay their hide; only the Tarn Ox is docile", () => {
  for (const [kind, health, hide, meat] of [
    ["tarnOx", 200, "tarnHide", "rawTarnOx"],
    ["bristleback", 1400, "bristleHide", "rawBristleback"],
    ["cinderhorn", 2600, "cinderHide", "rawCinderhorn"],
  ] as const) {
    expect(ENEMIES[kind]).toMatchObject({
      health,
      wanderChance: 0,
      loot: [
        { category: "material", chance: 1, items: [{ item: hide }] },
        { category: "material", chance: 1, items: [{ item: meat }] },
        { category: "curio" },
      ],
    });
    expect(ENEMIES[kind].noticeTiles).toBeUndefined();
  }
  expect(ENEMIES.tarnOx).toMatchObject({ hitChance: 0, docile: true });
});

test("a Bristleback and a Cinderhorn fight back at their hide band's strength (#297)", () => {
  expect(ENEMIES.bristleback).toMatchObject({
    health: 1400,
    hitChance: 0.4,
    maxDamage: 300,
    wanderChance: 0,
    leashTiles: 2,
  });
  expect(ENEMIES.cinderhorn).toMatchObject({
    health: 2600,
    hitChance: 0.5,
    maxDamage: 450,
    wanderChance: 0,
    leashTiles: 2,
  });
  expect(ENEMIES.bristleback.noticeTiles).toBeUndefined();
  expect(ENEMIES.cinderhorn.noticeTiles).toBeUndefined();
  expect(ENEMIES.bristleback.docile).toBeUndefined();
  expect(ENEMIES.cinderhorn.docile).toBeUndefined();
});

test("a Skeleton's numbers are spec §5's, and otherwise a Spider's", () => {
  expect(ENEMIES.skeleton).toEqual({
    level: 12,
    elitePieces: ["sword", "shield", "helmet"],
    health: 2400,
    hitChance: 0.55,
    accuracy: 0,
    style: "melee",
    maxDamage: 500,
    swingIntervalTicks: 8,
    firstSwingDelayTicks: 4,
    returnTicks: 200,
    wanderChance: 0.1,
    wanderTiles: 3,
    noticeTiles: 3,
    leashTiles: 4,
    bone: { item: "bones", chance: 2 / 3 },
    loot: [
      { category: "material", chance: 0.25, items: [{ item: "emberbone" }] },
      {
        category: "curio",
        chance: 0.1,
        items: [
          { item: "looseTooth", weight: 6 },
          { item: "rustedKey", weight: 3 },
          { item: "funnyBone", weight: 1 },
        ],
      },
      {
        category: "coin",
        chance: 1 / 3,
        items: [{ item: "coins", count: [5, 15] }],
      },
    ],
  });
});

test("a Scree Ram is a band-30 hide beast that waits to be hit, chases 2 tiles and leaves hide, cuts, bones and curios (#390)", () => {
  expect(ENEMIES.screeRam).toMatchObject({
    level: 30,
    beast: true,
    elitePieces: ["gloves", "boots", "cape"],
    health: 4200,
    wanderChance: 0,
    wanderTiles: 0,
    leashTiles: 2,
    bone: { item: "heavyBones" },
    loot: [
      { category: "material", chance: 1, items: [{ item: "screeHide" }] },
      { category: "material", chance: 1, items: [{ item: "rawScreeRam" }] },
      { category: "curio" },
    ],
  });
  expect(ENEMIES.screeRam.noticeTiles).toBeUndefined();
  expect(ENEMIES.screeRam.docile).toBeUndefined();
  expect(AREA_TIER_LEVEL.screeRam).toBe(30);
});

test.each(["outlaw", "outlawArcher"] as const)(
  "an %s is a band-30 armed person that attacks on sight and leaves food, gear below the tier, coins and curios (#395)",
  (kind) => {
    const stats = ENEMIES[kind];
    expect(stats.level).toBe(30);
    expect(stats.beast).toBeUndefined();
    expect(stats.noticeTiles).toBeGreaterThanOrEqual(5);
    expect(AREA_TIER_LEVEL[kind]).toBe(30);
    const categories = stats.loot.map(({ category }) => category).sort();
    expect(categories).toEqual(["coin", "curio", "gear", "material"]);
    const food = stats.loot.find(({ category }) => category === "material")!;
    for (const { item } of food.items) expect(item).toMatch(/^cooked/);
    expect(stats.bone).toBeDefined();
  },
);

test("most outlaws fight in melee and the archer shoots with a bow from five tiles", () => {
  expect(ENEMIES.outlaw).toMatchObject({ style: "melee" });
  expect(ENEMIES.outlaw.reachTiles).toBeUndefined();
  expect(ENEMIES.outlawArcher).toMatchObject({
    style: "ranged",
    reachTiles: 5,
  });
});
