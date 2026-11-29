import { FOOD_HEALS } from "./herblaw.ts";
import { itemParts } from "./items.ts";
import { isCombatSpell } from "./magic.ts";
import { potionOf } from "./potions.ts";
import { isPrayer } from "./prayers.ts";
import { isUtilitySpell } from "./utilitySpells.ts";

/** Number keys in bar order (Magic spec §11). */
export const ABILITY_KEYS = "1234567890";

/** A food or potion's base id, including when the bag holds a Delicious fish. */
export function abilityItemKind(item: string) {
  const { base } = itemParts(item);
  return FOOD_HEALS.has(base) || potionOf(base) ? base : undefined;
}

const isAbilityEntry = (entry: unknown): entry is string =>
  isCombatSpell(entry) ||
  isUtilitySpell(entry) ||
  isPrayer(entry) ||
  (typeof entry === "string" && abilityItemKind(entry) === entry);

/** Copies a save into ten slots, with "" for absent or unknown entries. */
export function abilitySlotsOf(saved: readonly unknown[] = []): string[] {
  return Array.from(ABILITY_KEYS, (_, slot) => {
    const entry = saved[slot];
    return isAbilityEntry(entry) ? entry : "";
  });
}

type AbilityBarEdit =
  | { slot: number; entry: string }
  | { slot: number; from: number }
  | { slot: number };

const isAbilitySlot = (slot: unknown): slot is number =>
  typeof slot === "number" &&
  Number.isInteger(slot) &&
  slot >= 0 &&
  slot < ABILITY_KEYS.length;

/** Validates an untrusted placement, swap or clear before it can touch the bar. */
export function abilityBarEditOf(intent: unknown): AbilityBarEdit | undefined {
  if (!intent || typeof intent !== "object" || !("slot" in intent))
    return undefined;
  const { slot } = intent;
  if (!isAbilitySlot(slot)) return undefined;
  if ("from" in intent)
    return !("entry" in intent) && isAbilitySlot(intent.from)
      ? { slot, from: intent.from }
      : undefined;
  if ("entry" in intent)
    return isAbilityEntry(intent.entry)
      ? { slot, entry: intent.entry }
      : undefined;
  return { slot };
}

/** The first occupied slot with this kind, or -1, and the total across all stacks. */
export function abilityItemSupply(
  bag: { inventory: Iterable<string>; inventoryCounts: Iterable<number> },
  kind: string,
) {
  const counts = [...bag.inventoryCounts];
  let first = -1;
  let count = 0;
  let slot = 0;
  for (const item of bag.inventory) {
    const held = counts[slot] ?? 0;
    if (held > 0 && itemParts(item).base === kind) {
      if (first === -1) first = slot;
      count += held;
    }
    slot++;
  }
  return { first, count };
}
