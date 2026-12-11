import { BUSHES } from "./herblaw.ts";
import {
  heldCount,
  removeItems,
  slotFor,
  type HasInventory,
  type ItemId,
  type Virtue,
} from "./items.ts";
import { levelFor } from "./skills.ts";

/** Mixing pays this multiple of the plant's pick experience, as cooking pays over the catch (#222). */
export const MIX_XP_PER_PICK = 1.5;

/** What one potion does and what it's mixed from (#222). */
export type Potion = {
  /** What its buff is called on the buff line. */
  buffName: string;
  /** The Virtues its buff carries while it lasts, each with its size in that Virtue's unit (#393). */
  effects: Partial<Record<Virtue, number>>;
  /** What the plant mixes into: a vial for a plain potion, or the plain potion a strong one strengthens (#397). */
  base: ItemId;
  /** The plant one `base` mixes with to make it. */
  plant: ItemId;
  /** The Herblaw level needed to mix it: the plant's pick gate. */
  level: number;
  /** What mixing one pays, in Herblaw experience: `MIX_XP_PER_PICK` of the plant's pick. */
  xp: number;
};

/** A Virtue potion's buff runs this many ticks, or two minutes (#222). */
export const POTION_BUFF_TICKS = 400;
/** A Might potion adds this much to the minimum and maximum hit while its buff lasts (#222). */
export const MIGHT_POTION_HIT = 100;
/** A Fortitude potion raises max health this percent while its buff lasts (#222). */
export const FORTITUDE_POTION_PERCENT = 25;
/** An Avoidance potion gives this many Avoidance points while its buff lasts: 10 tenths of gear.ts's scale (#222). */
export const AVOIDANCE_POTION_POINTS = 1;

/** A strong potion gives more than its plain form and less than the Bloodthorn potion's, in the same units (#397). */
export const STRONG_MIGHT_POTION_HIT = 200;
export const STRONG_FORTITUDE_POTION_PERCENT = 40;
export const STRONG_AVOIDANCE_POTION_POINTS = 2;

/** The Bloodthorn potion gives all three Virtues at once, each above every safe potion's (#393). */
export const BLOODTHORN_POTION_HIT = 300;
export const BLOODTHORN_POTION_PERCENT = 50;
export const BLOODTHORN_POTION_POINTS = 3;

/** The Virtue potions, by id (#222). The base herb makes no potion: it's Cooking material. */
export const POTIONS = {
  mightPotion: {
    buffName: "Might",
    effects: { might: MIGHT_POTION_HIT },
    base: "vial",
    plant: "dewpetal",
    level: 5,
    xp: MIX_XP_PER_PICK * BUSHES.dewpetalBush.xp,
  },
  fortitudePotion: {
    buffName: "Fortitude",
    effects: { fortitude: FORTITUDE_POTION_PERCENT },
    base: "vial",
    plant: "nightbloom",
    level: 15,
    xp: MIX_XP_PER_PICK * BUSHES.nightbloomBush.xp,
  },
  avoidancePotion: {
    buffName: "Avoidance",
    effects: { avoidance: AVOIDANCE_POTION_POINTS },
    base: "vial",
    plant: "emberbloom",
    level: 20,
    xp: MIX_XP_PER_PICK * BUSHES.emberbloomBush.xp,
  },
  /** The Wilderness herb's potion (#393), mixed at the herb's deep-band pick gate. */
  bloodthornPotion: {
    buffName: "Bloodthorn",
    effects: {
      might: BLOODTHORN_POTION_HIT,
      fortitude: BLOODTHORN_POTION_PERCENT,
      avoidance: BLOODTHORN_POTION_POINTS,
    },
    base: "vial",
    plant: "bloodthorn",
    level: 35,
    xp: MIX_XP_PER_PICK * BUSHES.bloodthornBush.xp,
  },
  /** The three strong potions (#397): a plain potion mixed with the Saltfen's Brinewort, at its pick gate. */
  strongMightPotion: {
    buffName: "Strong Might",
    effects: { might: STRONG_MIGHT_POTION_HIT },
    base: "mightPotion",
    plant: "brinewort",
    level: 30,
    xp: MIX_XP_PER_PICK * BUSHES.brinewortBush.xp,
  },
  strongFortitudePotion: {
    buffName: "Strong Fortitude",
    effects: { fortitude: STRONG_FORTITUDE_POTION_PERCENT },
    base: "fortitudePotion",
    plant: "brinewort",
    level: 30,
    xp: MIX_XP_PER_PICK * BUSHES.brinewortBush.xp,
  },
  strongAvoidancePotion: {
    buffName: "Strong Avoidance",
    effects: { avoidance: STRONG_AVOIDANCE_POTION_POINTS },
    base: "avoidancePotion",
    plant: "brinewort",
    level: 30,
    xp: MIX_XP_PER_PICK * BUSHES.brinewortBush.xp,
  },
} as const satisfies Record<string, Potion>;
export type PotionId = keyof typeof POTIONS;
const POTION_IDS = Object.keys(POTIONS) as PotionId[];

/** How much of `virtue` this potion's buff gives, or 0 if it carries none (#393). */
export const potionEffect = (potion: PotionId, virtue: Virtue): number =>
  (POTIONS[potion].effects as Partial<Record<Virtue, number>>)[virtue] ?? 0;

/** The potion with this base id, or undefined if it isn't one. */
export const potionOf = (item: string) =>
  POTION_IDS.find((potion) => potion === item);

/** The potion made from this plant mixed into this base (a vial, or a plain potion for a strong one), or undefined if none is (#397). */
export const potionMixedFrom = (plant: string, base: string) =>
  POTION_IDS.find(
    (potion) =>
      POTIONS[potion].plant === plant && POTIONS[potion].base === base,
  );

/** The finished potions among `held` items that this plant strengthens: a vial is a base too, but not a finished potion (#397). */
export const strengthenableFrom = (plant: string, held: readonly string[]) =>
  [...new Set(held)].filter(
    (item) => potionOf(item) && potionMixedFrom(plant, item),
  );

/** The potion mixed from this plant and a vial, or undefined if the plant makes none: the Brinewort only strengthens (#397). */
export const potionFromPlant = (plant: string) =>
  potionMixedFrom(plant, "vial");

/** Why mixing `potion` can't go through, or undefined if it can: the making engine's lines, gated on Herblaw (#222). Mixing is instant, so the potion's room is checked too. */
export function mixRefusal(
  potion: PotionId,
  player: HasInventory & { herblawXp: number },
) {
  const { level, plant, base } = POTIONS[potion];
  if (levelFor(player.herblawXp) < level) return `Needs Herblaw ${level}`;
  const costs: [ItemId, number][] = [
    [base, 1],
    [plant, 1],
  ];
  const items = [...player.inventory];
  const counts = [...player.inventoryCounts];
  if (costs.some(([cost, count]) => heldCount(items, counts, cost) < count))
    return "Not enough materials";
  // The mixing takes the base and the plant, so the potion's room is counted without them.
  for (const [cost, count] of costs) removeItems(items, counts, cost, count);
  return slotFor(potion, { inventory: items, inventoryCounts: counts }) < 0
    ? "Your inventory is full."
    : undefined;
}
