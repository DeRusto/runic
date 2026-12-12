import { AVOIDANCE_TENTHS_PER_POINT } from "./gear.ts";
import { BUSHES } from "./herblaw.ts";
import { INVENTORY_SLOTS, EMPTY_SLOT, xpForLevel } from "./index.ts";
import {
  AVOIDANCE_POTION_POINTS,
  FORTITUDE_POTION_PERCENT,
  mixRefusal,
  MIGHT_POTION_HIT,
  MIX_XP_PER_PICK,
  potionFromPlant,
  potionMixedFrom,
  strengthenableFrom,
  potionOf,
  POTIONS,
  POTION_BUFF_TICKS,
  potionEffect,
} from "./potions.ts";
import { describe, expect, it, test } from "vitest";

/** A whole inventory from the first slots given, as [item, count] pairs. */
function holding(...stacks: [string, number][]) {
  const inventory = Array<string>(INVENTORY_SLOTS).fill(EMPTY_SLOT);
  const inventoryCounts = Array<number>(INVENTORY_SLOTS).fill(0);
  stacks.forEach(([item, count], i) => {
    inventory[i] = item;
    inventoryCounts[i] = count;
  });
  return { inventory, inventoryCounts };
}

/** A player with Herblaw `level` and these stacks. */
const mixer = (level: number, ...stacks: [string, number][]) => ({
  herblawXp: xpForLevel(level),
  ...holding(...stacks),
});

describe("POTIONS", () => {
  it.each([
    ["mightPotion", "might", "dewpetal", 5],
    ["fortitudePotion", "fortitude", "nightbloom", 15],
    ["avoidancePotion", "avoidance", "emberbloom", 20],
  ] as const)(
    "%s carries %s, mixed from %s at Herblaw %i",
    (potion, virtue, plant, level) => {
      expect(Object.keys(POTIONS[potion].effects)).toEqual([virtue]);
      expect(POTIONS[potion].plant).toBe(plant);
      expect(POTIONS[potion].level).toBe(BUSHES[`${plant}Bush`].level);
      expect(potionFromPlant(plant)).toBe(potion);
      expect(potionOf(potion)).toBe(potion);
    },
  );

  it("pays 1.5 of its plant's pick experience: 18, 45 and 75 (#222)", () => {
    expect(POTIONS.mightPotion.xp).toBe(
      MIX_XP_PER_PICK * BUSHES.dewpetalBush.xp,
    );
    expect(POTIONS.fortitudePotion.xp).toBe(
      MIX_XP_PER_PICK * BUSHES.nightbloomBush.xp,
    );
    expect(POTIONS.avoidancePotion.xp).toBe(
      MIX_XP_PER_PICK * BUSHES.emberbloomBush.xp,
    );
    expect(POTIONS.mightPotion.xp).toBe(18);
    expect(POTIONS.fortitudePotion.xp).toBe(45);
    expect(POTIONS.avoidancePotion.xp).toBe(75);
  });

  it("leaves the base herb out: the range cooks it, nothing mixes it (#222)", () => {
    expect(potionFromPlant("herb")).toBeUndefined();
    expect(potionOf("herb")).toBeUndefined();
  });

  test("the buff runs two minutes, and its sizes are whole points of their units (#222)", () => {
    expect(POTION_BUFF_TICKS).toBe(400);
    expect(MIGHT_POTION_HIT).toBe(100);
    expect(FORTITUDE_POTION_PERCENT).toBe(25);
    // A whole point: 10 tenths of gear.ts's Avoidance scale.
    expect(AVOIDANCE_POTION_POINTS * AVOIDANCE_TENTHS_PER_POINT).toBe(10);
  });
});

describe("the Bloodthorn potion (#393)", () => {
  const safe = ["mightPotion", "fortitudePotion", "avoidancePotion"] as const;

  it("is mixed from the Bloodthorn at its Herblaw 35 pick gate", () => {
    expect(BUSHES.bloodthornBush).toMatchObject({
      level: 35,
      item: "bloodthorn",
    });
    expect(POTIONS.bloodthornPotion.plant).toBe("bloodthorn");
    expect(POTIONS.bloodthornPotion.level).toBe(35);
    expect(potionFromPlant("bloodthorn")).toBe("bloodthornPotion");
    expect(POTIONS.bloodthornPotion.xp).toBe(
      MIX_XP_PER_PICK * BUSHES.bloodthornBush.xp,
    );
  });

  it.each(["might", "fortitude", "avoidance"] as const)(
    "gives more %s than any safe potion",
    (virtue) => {
      const best = Math.max(...safe.map((p) => potionEffect(p, virtue)));
      expect(potionEffect("bloodthornPotion", virtue)).toBeGreaterThan(best);
    },
  );

  test("is refused below Herblaw 35", () => {
    const player = mixer(34, ["vial", 1], ["bloodthorn", 1]);
    expect(mixRefusal("bloodthornPotion", player)).toBe("Needs Herblaw 35");
    expect(
      mixRefusal("bloodthornPotion", { ...player, herblawXp: xpForLevel(35) }),
    ).toBeUndefined();
  });
});

describe("mixRefusal", () => {
  test("a plant's pick gate gates it, as the making panel reads the level", () => {
    const player = mixer(4, ["vial", 1], ["dewpetal", 1]);
    expect(mixRefusal("mightPotion", player)).toBe("Needs Herblaw 5");
    expect(
      mixRefusal("mightPotion", { ...player, herblawXp: xpForLevel(5) }),
    ).toBeUndefined();
  });

  test("the vial or the plant missing is not enough materials", () => {
    const player = { herblawXp: xpForLevel(5), ...holding(["dewpetal", 1]) };
    expect(mixRefusal("mightPotion", player)).toBe("Not enough materials");
    expect(
      mixRefusal("mightPotion", {
        herblawXp: xpForLevel(5),
        ...holding(["vial", 1]),
      }),
    ).toBe("Not enough materials");
  });

  test("a full inventory refuses unless the mixing frees a slot", () => {
    const full = Array.from(
      { length: INVENTORY_SLOTS - 2 },
      () => ["berry", 20] as [string, number],
    );
    // Stacks of both costs keep their slots, so no room opens for the potion.
    const noRoom = {
      herblawXp: xpForLevel(5),
      ...holding(...full, ["vial", 2], ["dewpetal", 2]),
    };
    expect(mixRefusal("mightPotion", noRoom)).toBe("Your inventory is full.");
    // A lone plant frees its slot, so the potion takes it.
    const frees = [...full];
    frees[0] = ["dewpetal", 1];
    const player = {
      herblawXp: xpForLevel(5),
      ...holding(...frees, ["vial", 1]),
    };
    expect(mixRefusal("mightPotion", player)).toBeUndefined();
  });

  test("a lone vial can also free the last slot", () => {
    const stacks = Array.from(
      { length: INVENTORY_SLOTS - 1 },
      () => ["berry", 20] as [string, number],
    );
    stacks[0] = ["vial", 1];
    const player = {
      herblawXp: xpForLevel(15),
      ...holding(...stacks, ["nightbloom", 2]),
    };
    expect(mixRefusal("fortitudePotion", player)).toBeUndefined();
  });
});

describe("the strong potions (#397)", () => {
  const plain = ["mightPotion", "fortitudePotion", "avoidancePotion"] as const;
  const strong = {
    mightPotion: "strongMightPotion",
    fortitudePotion: "strongFortitudePotion",
    avoidancePotion: "strongAvoidancePotion",
  } as const;

  it("is mixed from the Brinewort, which needs Herblaw 30 to pick", () => {
    expect(BUSHES.brinewortBush).toMatchObject({
      level: 30,
      item: "brinewort",
    });
  });

  it.each(plain)("makes %s's strong form from one Brinewort", (base) => {
    expect(potionMixedFrom("brinewort", base)).toBe(strong[base]);
    expect(POTIONS[strong[base]].level).toBe(30);
    expect(POTIONS[strong[base]].xp).toBe(
      MIX_XP_PER_PICK * BUSHES.brinewortBush.xp,
    );
  });

  it("is not mixed into by a vial: the Brinewort alone makes no potion", () => {
    expect(potionFromPlant("brinewort")).toBeUndefined();
    expect(potionMixedFrom("brinewort", "vial")).toBeUndefined();
    expect(potionMixedFrom("dewpetal", "vial")).toBe("mightPotion");
    expect(potionMixedFrom("dewpetal", "mightPotion")).toBeUndefined();
  });

  it.each(plain)(
    "%s's strong form gives more than it, and less than the Bloodthorn potion",
    (base) => {
      const virtue = Object.keys(POTIONS[base].effects)[0] as
        "might" | "fortitude" | "avoidance";
      const size = potionEffect(strong[base], virtue);
      expect(size).toBeGreaterThan(potionEffect(base, virtue));
      expect(size).toBeLessThan(potionEffect("bloodthornPotion", virtue));
      expect(Object.keys(POTIONS[strong[base]].effects)).toEqual([virtue]);
    },
  );

  it("offers a Brinewort only the finished potions held, never the vial", () => {
    expect(
      strengthenableFrom("brinewort", [
        "vial",
        "mightPotion",
        "mightPotion",
        "strongMightPotion",
        "berry",
        "avoidancePotion",
      ]),
    ).toEqual(["mightPotion", "avoidancePotion"]);
    expect(strengthenableFrom("dewpetal", ["vial", "mightPotion"])).toEqual([]);
  });

  it("is refused below Herblaw 30, without a plain potion or without a Brinewort", () => {
    const needs = (level: number, ...stacks: [string, number][]) =>
      mixRefusal("strongMightPotion", mixer(level, ...stacks));
    expect(needs(29, ["mightPotion", 1], ["brinewort", 1])).toBe(
      "Needs Herblaw 30",
    );
    expect(needs(30, ["vial", 1], ["brinewort", 1])).toBe(
      "Not enough materials",
    );
    expect(needs(30, ["mightPotion", 1])).toBe("Not enough materials");
    expect(needs(30, ["mightPotion", 1], ["brinewort", 1])).toBeUndefined();
  });
});
