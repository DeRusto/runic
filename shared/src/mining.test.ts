import { describe, expect, it } from "vitest";
import { attemptChance, gatherRefusal } from "./gathering.ts";
import { VEINS } from "./mining.ts";
import { xpForLevel } from "./skills.ts";

const MINER = {
  tools: ["pickaxe"],
  herblawXp: 0,
  miningXp: 0,
  inventory: ["", ""],
  inventoryCounts: [0, 0],
};

describe("VEINS", () => {
  it("holds each tier's numbers from spec §5, with #232's essence find last", () => {
    const essence = { chance: 0.2, item: "strangeMaterial" };
    expect(VEINS).toEqual({
      copper: {
        level: 1,
        holds: 3,
        regrowTicks: 400,
        xp: 6,
        doubleChance: 0.3,
        item: "copperOre",
        finds: [{ chance: 1 / 3, item: "tin" }, essence],
      },
      iron: {
        level: 10,
        holds: 3,
        regrowTicks: 500,
        xp: 18,
        doubleChance: 0.25,
        item: "ironOre",
        finds: [
          { chance: 1 / 6, item: "tin" },
          { chance: 1 / 2, item: "coal" },
          essence,
        ],
      },
      emberite: {
        level: 20,
        holds: 3,
        regrowTicks: 600,
        xp: 30,
        doubleChance: 0.2,
        item: "emberiteOre",
        finds: [
          {
            chance: 1 / 20,
            split: [
              { item: "ashstone", share: 0.7 },
              { item: "cinderglass", share: 0.25 },
              { item: "heartflame", share: 0.05 },
            ],
          },
          essence,
        ],
      },
      duskite: {
        level: 30,
        holds: 3,
        regrowTicks: 700,
        xp: 45,
        doubleChance: 0.15,
        item: "duskiteOre",
        finds: [
          { chance: 1 / 2, item: "bluestone" },
          {
            chance: 1 / 20,
            split: [
              { item: "murkstone", share: 0.7 },
              { item: "gloamglass", share: 0.25 },
              { item: "nightheart", share: 0.05 },
            ],
          },
          essence,
        ],
      },
      essence: {
        level: 25,
        holds: 3,
        regrowTicks: 600,
        xp: 20,
        doubleChance: 0.2,
        item: "strangeMaterial",
      },
    });
  });
});

describe("gatherRefusal on an essence rock", () => {
  it("counts room for rune essence once the player identifies it", () => {
    const full = {
      ...MINER,
      miningXp: xpForLevel(25),
      inventory: ["runeEssence"],
      inventoryCounts: [3],
    };
    expect(gatherRefusal("mining", "essence", 3, full)).toBe(
      "Your inventory is full.",
    );
    expect(
      gatherRefusal("mining", "essence", 3, {
        ...full,
        identifiesEssence: true,
      }),
    ).toBeUndefined();
  });
});

describe("attemptChance on veins", () => {
  it.each([
    ["copper", 1, 0.5],
    ["copper", 2, 0.52],
    ["copper", 26, 1],
    ["copper", 99, 1],
    ["iron", 10, 0.5],
    ["iron", 11, 0.52],
    ["emberite", 20, 0.5],
    ["emberite", 45, 1],
  ] as const)("%s at level %i is %f", (tier, level, chance) => {
    expect(attemptChance(VEINS[tier].level, level)).toBeCloseTo(chance);
    expect(attemptChance(VEINS[tier].level, level)).toBeLessThanOrEqual(1);
  });
});

describe("gatherRefusal on veins", () => {
  it("lets a player with a pickaxe, the level and room mine", () => {
    expect(gatherRefusal("mining", "copper", 3, MINER)).toBeUndefined();
  });

  it("refuses a player with no pickaxe, pointing to the Blacksmith", () => {
    expect(
      gatherRefusal("mining", "copper", 3, { ...MINER, tools: ["hammer"] }),
    ).toBe("You need a pickaxe. The Blacksmith will give you one.");
  });

  it("refuses a Mining level below the tier's gate", () => {
    expect(
      gatherRefusal("mining", "iron", 3, { ...MINER, miningXp: xpForLevel(9) }),
    ).toBe("You need Mining 10 to mine this.");
    expect(
      gatherRefusal("mining", "iron", 3, {
        ...MINER,
        miningXp: xpForLevel(10),
      }),
    ).toBeUndefined();
  });

  it("refuses a run-out vein", () => {
    expect(gatherRefusal("mining", "copper", 0, MINER)).toBe(
      "This vein has run out.",
    );
  });

  it("refuses when there's no room for that ore, but not when a stack has room", () => {
    const full = { ...MINER, inventory: ["herb"], inventoryCounts: [20] };
    expect(gatherRefusal("mining", "copper", 3, full)).toBe(
      "Your inventory is full.",
    );
    expect(
      gatherRefusal("mining", "copper", 3, {
        ...MINER,
        inventory: ["copperOre"],
        inventoryCounts: [19],
      }),
    ).toBeUndefined();
  });
});

describe("the Duskite vein", () => {
  it("needs Mining 30 and gives bluestone half the time, a gem 1 in 20 and the essence find", () => {
    expect(VEINS.duskite).toMatchObject({ level: 30, item: "duskiteOre" });
    expect(VEINS.duskite.finds).toEqual([
      { chance: 1 / 2, item: "bluestone" },
      {
        chance: 1 / 20,
        split: [
          { item: "murkstone", share: 0.7 },
          { item: "gloamglass", share: 0.25 },
          { item: "nightheart", share: 0.05 },
        ],
      },
      { chance: 0.2, item: "strangeMaterial" },
    ]);
  });

  it("refuses a miner below Mining 30", () => {
    const below = { ...MINER, miningXp: xpForLevel(29) };
    expect(gatherRefusal("mining", "duskite", 3, below)).toBe(
      "You need Mining 30 to mine this.",
    );
  });
});
