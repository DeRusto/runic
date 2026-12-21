import { COMBAT_LOCK_SECONDS, EMPTY_SLOT } from "./index.ts";
import { ITEMS, addItems, itemParts } from "./items.ts";

/** How many slots each player's bank has (village spec §6). */
export const BANK_SLOTS = 96;

/**
 * The bank slot a deposit of `item` goes in. Whatever stacks in the inventory (materials, food,
 * coins) keeps one uncapped slot in the bank, and gear takes a slot per piece (village spec §6).
 * Refunds waiting behind the regular slots are excluded. -1 means full.
 */
export function bankSlotFor(item: string, bank: Iterable<string>) {
  const slots = [...bank].slice(0, BANK_SLOTS);
  const own = ITEMS[itemParts(item).base].stack > 1 ? slots.indexOf(item) : -1;
  return own >= 0 ? own : slots.indexOf(EMPTY_SLOT);
}

type Slots = { items: string[]; counts: number[] };

/**
 * Puts `count` of `item` into the inventory with `addItems`, then what doesn't fit into the bank,
 * and returns how many fit in neither. Mutates both, so a live player or a proposed save works.
 */
export function addItemsOrBank(
  inventory: Slots,
  bank: Slots,
  item: string,
  count: number,
) {
  let left = addItems(inventory.items, inventory.counts, item, count);
  const stacks = ITEMS[itemParts(item).base].stack > 1;
  while (left) {
    const slot = bankSlotFor(item, bank.items);
    if (slot < 0) break;
    const put = stacks ? left : 1;
    bank.items[slot] = item;
    bank.counts[slot]! += put;
    left -= put;
  }
  return left;
}

/** Why a deposit of `item` is refused, or undefined if it goes in. It stays in the inventory. */
export const depositRefusal = (item: string, bank: Iterable<string>) =>
  bankSlotFor(item, bank) < 0 ? "Your bank is full." : undefined;

/** Deposits and withdrawals wait out the combat lock, which only the server knows. */
export const bankRefusal = (locked: boolean) =>
  locked
    ? `You can't use the bank until ${COMBAT_LOCK_SECONDS} seconds after a fight.`
    : undefined;
