import { describe, expect, it, test } from "vitest";
import { EMPTY_SLOT, INVENTORY_SLOTS } from "./index.ts";
import { COINS, ITEMS } from "./items.ts";
import {
  dealRefusal,
  dealTotals,
  sellRefusal,
  STARTING_STOCK,
  storePaysFor,
  valueOf,
  type Deal,
} from "./generalStore.ts";

describe("value", () => {
  test("a raw item has its hand-set value, the cheapest sellable one 3", () => {
    expect(valueOf("berry")).toBe(3);
    expect(valueOf("copperOre")).toBe(3);
    expect(valueOf("ironOre")).toBe(8);
  });

  test.each([
    ["spicedFenwingSkewers", 8],
    ["tarnOxAndOnionStew", 6],
    ["spiderLegBroth", 12],
    ["bristlebackRoastWithCarrots", 14],
    ["spicedCinderhornHotpot", 22],
  ])(
    "buying the ingredients for %s costs more than the meal returns on average",
    (meal, ingredientCost) => {
      expect(valueOf(meal)).toBe(ingredientCost);
      const ordinary = storePaysFor(valueOf(meal));
      const delicious = storePaysFor(valueOf(`${meal}:delicious`));
      // At most one in five successful meals is Delicious, even at high Cooking.
      expect((4 * ordinary + delicious) / 5).toBeLessThan(ingredientCost);
    },
  );

  test("a bar is worth its ores, and gear its bars", () => {
    expect(valueOf("bronzeBar")).toBe(6);
    expect(valueOf("steelBar")).toBe(12);
    expect(valueOf("bronzeChestplate")).toBe(30);
  });

  test("the crafted utilities are worth their materials (#225)", () => {
    expect(valueOf("spiderSilk")).toBe(10);
    expect(valueOf("rope")).toBe(20);
    expect(valueOf("torch")).toBe(23); // Two silk's rope plus a birch log.
    expect(valueOf("vial")).toBe(3); // The store's value stays the low-level one.
  });

  test("Fletching's stock is hand-set, because a make gives a batch of ten (#228)", () => {
    expect(valueOf("arrowShaft")).toBe(2);
    expect(valueOf("feather")).toBe(3); // The store's to sell, like the vial.
    expect(valueOf("copperArrowhead")).toBe(2);
    expect(valueOf("emberiteArrowhead")).toBe(10);
    // An arrow outprices its shaft, head and feather.
    expect(valueOf("copperArrow")).toBe(12);
    expect(valueOf("bronzeArrow")).toBe(16);
    expect(valueOf("ironArrow")).toBe(20);
    expect(valueOf("steelArrow")).toBe(26);
    expect(valueOf("emberiteArrow")).toBe(40);
    // A bow is worth its wood and the rope, like the utilities.
    expect(valueOf("birchBow")).toBe(23);
    expect(valueOf("oakBow")).toBe(26);
    expect(valueOf("charwoodBow")).toBe(32);
  });

  test("a staff is worth its wood and gem, as a bow is worth its wood and rope, rising by tier (Magic spec §2)", () => {
    expect(valueOf("birchStaff")).toBe(3);
    expect(valueOf("oakStaff")).toBe(31);
    expect(valueOf("charwoodStaff")).toBe(62);
  });

  test("the store pays 8 for a focus rune and 24 for a fury rune and stocks neither (Magic spec §4)", () => {
    expect(storePaysFor(valueOf("focusRune"))).toBe(8);
    expect(storePaysFor(valueOf("furyRune"))).toBe(24);
    expect(STARTING_STOCK).not.toHaveProperty("focusRune");
    expect(STARTING_STOCK).not.toHaveProperty("furyRune");
  });

  test("a throwing knife is worth two bars, the Emberbone's cost included at Emberite (#228)", () => {
    expect(valueOf("copperThrowingKnife")).toBe(6);
    expect(valueOf("bronzeThrowingKnife")).toBe(12);
    expect(valueOf("ironThrowingKnife")).toBe(16);
    expect(valueOf("steelThrowingKnife")).toBe(24);
    expect(valueOf("emberiteThrowingKnife")).toBe(60);
  });

  test("#238's hides are hand-set, and the pieces they make are worth their hides", () => {
    expect(valueOf("tarnHide")).toBe(4);
    expect(valueOf("bristleHide")).toBe(12);
    expect(valueOf("cinderHide")).toBe(30);
    expect(valueOf("copperGloves")).toBe(8);
    expect(valueOf("bronzeGloves")).toBe(12);
    expect(valueOf("ironBoots")).toBe(24);
    expect(valueOf("emberiteGloves")).toBe(70); // Two cinderHide and the Emberbone.
    // A bar, and a tier-matched gem from Iron up.
    expect(valueOf("copperAmulet")).toBe(3);
    expect(valueOf("bronzeRing")).toBe(6);
    expect(valueOf("ironAmulet")).toBe(33);
    expect(valueOf("steelRing")).toBe(62);
    expect(valueOf("emberiteAmulet")).toBe(120);
  });

  test("a cape has a hand-set value by tier, and a gossamer cloak is its cape plus the silk (#217)", () => {
    expect(valueOf("copperMightCape")).toBe(20);
    expect(valueOf("emberiteFortitudeCape")).toBe(90);
    expect(valueOf("copperMightCape:gossamer")).toBe(30);
    expect(valueOf("copperMightCape:uncommon:fortitude:gossamer")).toBe(50);
    expect(valueOf("bronzeFortitudeCape:gossamer")).toBe(45);
  });

  test("uncommon is worth twice its common version, and rare four times", () => {
    expect(valueOf("ironSword")).toBe(24);
    expect(valueOf("ironSword:uncommon:might")).toBe(48);
    expect(valueOf("ironSword:rare:fortitude")).toBe(96);
  });

  test("every item but coins has a value, and an item with none is an error, not trash", () => {
    for (const item of Object.keys(ITEMS))
      if (item !== COINS) expect(valueOf(item)).toBeGreaterThan(0);
    expect(valueOf(COINS)).toBe(0);
    expect(() => valueOf("mysteryOre")).toThrow("mysteryOre");
  });

  test("the store pays 40% of value rounded down, never under 1 coin, and nothing for trash", () => {
    expect(storePaysFor(valueOf("ironSword"))).toBe(9);
    expect(storePaysFor(valueOf("berry"))).toBe(1);
    expect(storePaysFor(1)).toBe(1);
    expect(storePaysFor(0)).toBe(0);
  });
});

/** An inventory from `[item, count]` pairs, the rest empty. */
const inventoryOf = (...held: [string, number][]) => ({
  inventory: [
    ...held.map(([item]) => item),
    ...Array<string>(INVENTORY_SLOTS - held.length).fill(EMPTY_SLOT),
  ],
  inventoryCounts: [
    ...held.map(([, count]) => count),
    ...Array<number>(INVENTORY_SLOTS - held.length).fill(0),
  ],
});
const SHELF = { shelf: ["berry", "copperOre"], shelfCounts: [20, 5] };
const deal = (deal: Partial<Deal>): Deal => ({ buy: [], sell: [], ...deal });

describe("a deal", () => {
  test("adds up what the player pays and gets, a sale of several paying the one-item price times the count", () => {
    expect(
      dealTotals(
        deal({
          buy: [{ item: "berry", count: 2 }],
          sell: [{ item: "ironSword", count: 3 }],
        }),
      ),
    ).toEqual({ pay: 6, get: 27 });
  });

  test("can buy with the coins its own sales bring", () => {
    const player = inventoryOf(["copperOre", 5]);
    const sellAndBuy = deal({
      sell: [{ item: "copperOre", count: 5 }],
      buy: [{ item: "berry", count: 1 }],
    });
    expect(dealRefusal(sellAndBuy, player, SHELF)).toBeUndefined();
  });

  test("is refused for want of coins, saying how many more", () => {
    const player = inventoryOf([COINS, 4]);
    expect(
      dealRefusal(deal({ buy: [{ item: "berry", count: 2 }] }), player, SHELF),
    ).toBe("You need 2 more coins.");
    expect(
      dealRefusal(
        deal({ buy: [{ item: "berry", count: 2 }] }),
        inventoryOf([COINS, 5]),
        SHELF,
      ),
    ).toBe("You need 1 more coin.");
  });

  test("is refused when what it buys won't fit", () => {
    const full = inventoryOf(
      [COINS, 100],
      ...Array<[string, number]>(INVENTORY_SLOTS - 1).fill(["tin", 20]),
    );
    expect(
      dealRefusal(deal({ buy: [{ item: "berry", count: 1 }] }), full, SHELF),
    ).toBe("You don't have room for all that.");
  });

  test("is refused for Marta's own parcel on the sell tray, so the delivery can't be sold off", () => {
    const player = inventoryOf(["parcel", 1]);
    expect(
      dealRefusal(
        deal({ sell: [{ item: "parcel", count: 1 }] }),
        player,
        SHELF,
      ),
    ).toBe("Marta won't buy back her own parcel.");
  });

  test("is refused for coins on the sell tray, or more than the player holds", () => {
    const player = inventoryOf([COINS, 10], ["tin", 2]);
    expect(
      dealRefusal(deal({ sell: [{ item: COINS, count: 1 }] }), player, SHELF),
    ).toBe("The store doesn't buy coins.");
    expect(
      dealRefusal(deal({ sell: [{ item: "tin", count: 3 }] }), player, SHELF),
    ).toBe("You don't have that many to sell.");
  });

  test("is refused when the shelf no longer has what it buys", () => {
    const player = inventoryOf([COINS, 100]);
    expect(
      dealRefusal(
        deal({ buy: [{ item: "copperOre", count: 6 }] }),
        player,
        SHELF,
      ),
    ).toBe("The store doesn't have that many left.");
  });
});

describe("Wenna's cider (#389)", () => {
  it("should be refused by the store, since only Wenna sells it", () => {
    expect(sellRefusal("cider")).toMatch(/cider/);
  });
});
