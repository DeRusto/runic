import { expect, test } from "vitest";
import { BANK_SLOTS, addItemsOrBank } from "./bank.ts";
import { EMPTY_SLOT, INVENTORY_SLOTS } from "./index.ts";

const slots = (length: number, item = EMPTY_SLOT, count = 0) => ({
  items: Array<string>(length).fill(item),
  counts: Array<number>(length).fill(count),
});

test("items go into the inventory first and leave the bank alone when they fit", () => {
  const inventory = slots(INVENTORY_SLOTS);
  const bank = slots(BANK_SLOTS);
  expect(addItemsOrBank(inventory, bank, "herb", 3)).toBe(0);
  expect(inventory.items[0]).toBe("herb");
  expect(inventory.counts[0]).toBe(3);
  expect(bank.items.every((item) => item === EMPTY_SLOT)).toBe(true);
});

test("what doesn't fit the inventory goes to the bank, gear one piece per slot", () => {
  const inventory = slots(INVENTORY_SLOTS, "berry", 1);
  inventory.items[0] = EMPTY_SLOT;
  inventory.counts[0] = 0;
  const bank = slots(BANK_SLOTS);
  bank.items[0] = "coins";
  bank.counts[0] = 10;
  expect(addItemsOrBank(inventory, bank, "copperSword", 3)).toBe(0);
  expect(inventory.items[0]).toBe("copperSword");
  expect(bank.items.slice(0, 4)).toEqual([
    "coins",
    "copperSword",
    "copperSword",
    EMPTY_SLOT,
  ]);
  expect(bank.counts.slice(0, 3)).toEqual([10, 1, 1]);

  expect(addItemsOrBank(inventory, bank, "coins", 5)).toBe(0);
  expect(bank.counts[0]).toBe(15);
});

test("returns what fits in neither the inventory nor the bank", () => {
  const inventory = slots(INVENTORY_SLOTS, "berry", 1);
  const bank = slots(BANK_SLOTS, "herb", 1);
  bank.items[5] = EMPTY_SLOT;
  bank.counts[5] = 0;
  expect(addItemsOrBank(inventory, bank, "copperSword", 2)).toBe(1);
  expect(bank.items[5]).toBe("copperSword");
});
