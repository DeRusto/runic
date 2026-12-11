import { describe, expect, test } from "vitest";
import {
  BARTER_LIST_LENGTH,
  BARTER_SWAPS,
  barterRefusal,
  drawBarterList,
  givesCurrentTier,
  JORY_STAY_TICKS,
  JORY_STOPS,
} from "./barter.ts";
import { TICK_MS } from "./index.ts";
import { ITEMS } from "./items.ts";

describe("Jory's round", () => {
  test("has two stops, the village square then Pickstead, until the Saltfen adds a third", () => {
    expect(JORY_STOPS).toEqual(["villageSquare", "pickstead"]);
  });

  test("takes about 20 minutes, with the same stay at each stop", () => {
    const roundMs = JORY_STAY_TICKS * JORY_STOPS.length * TICK_MS;
    expect(roundMs).toBe(20 * 60 * 1000);
  });
});

describe("the barter swaps", () => {
  test("each swaps one item for another, with no coins on either side", () => {
    for (const { give, get } of BARTER_SWAPS) {
      expect(give.item).not.toBe("coins");
      expect(get.item).not.toBe("coins");
      expect(give.item).not.toBe(get.item);
      expect(Object.hasOwn(ITEMS, give.item)).toBe(true);
      expect(Object.hasOwn(ITEMS, get.item)).toBe(true);
      expect(give.count).toBeGreaterThan(0);
      expect(get.count).toBeGreaterThan(0);
    }
  });

  test("never give a current-tier bar or piece of gear", () => {
    expect(BARTER_SWAPS.some(({ get }) => givesCurrentTier(get.item))).toBe(
      false,
    );
  });

  test("are more than one list's worth, so the lists can differ", () => {
    expect(BARTER_SWAPS.length).toBeGreaterThan(BARTER_LIST_LENGTH);
  });
});

describe("the current-tier rule", () => {
  test.each(["emberiteBar", "brightemberSword", "duskiteChestplate"])(
    "counts %s as current-tier",
    (item) => expect(givesCurrentTier(item)).toBe(true),
  );

  test("counts an improved current-tier piece too", () => {
    expect(givesCurrentTier("duskiteSword:uncommon:might")).toBe(true);
  });

  test.each(["steelBar", "ironSword", "emberiteOre", "rope", "duskiteOre"])(
    "lets %s through",
    (item) => expect(givesCurrentTier(item)).toBe(false),
  );
});

describe("drawing a barter list", () => {
  test("draws a short list of different swaps from the pool", () => {
    const list = drawBarterList(() => 0);
    expect(list).toHaveLength(BARTER_LIST_LENGTH);
    expect(new Set(list).size).toBe(BARTER_LIST_LENGTH);
    for (const swap of list) expect(BARTER_SWAPS).toContain(swap);
  });

  test("draws a different list from a different roll", () => {
    expect(drawBarterList(() => 0)).not.toEqual(drawBarterList(() => 0.99));
  });
});

describe("refusing a swap", () => {
  const swap = {
    give: { item: "oakLog", count: 5 },
    get: { item: "rope", count: 1 },
  } as const;
  const holding = (items: string[], counts: number[]) => ({
    inventory: items,
    inventoryCounts: counts,
  });

  test("refuses a player who holds too few of the item Jory asks for", () => {
    expect(barterRefusal(swap, holding(["oakLog"], [4]))).toBe(
      "You need 5 × Oak log for that swap.",
    );
  });

  test("lets a player who holds enough make it", () => {
    expect(barterRefusal(swap, holding(["oakLog"], [5]))).toBeUndefined();
  });
});
