import {
  AVOIDANCE_TENTHS_PER_POINT,
  canBeImproved,
  GEAR,
  GEAR_SLOTS,
  type GearSlot,
} from "./gear.ts";
import { itemParts, VIRTUES, type Virtue } from "./items.ts";
import { TIERS } from "./region.ts";

/** Woods match their metal gates (#228). Saltback is the Leatherworking step above Duskite (#398). */
const NON_METAL_TIERS = {
  birch: 1,
  oak: 3,
  charwood: 5,
  greypine: 7,
  saltback: 8,
} as const;

/** Each Virtue's unit, its size on an uncommon Copper piece (spec §3), and what the Gear tab says it does at a size (spec §5). Fortitude is in health, Might in the sword bonus's units, and Avoidance in tenths of a point. */
const VIRTUE_EFFECTS: Record<
  Virtue,
  { unit: number; does: (size: number) => string }
> = {
  fortitude: { unit: 20, does: (size) => `Adds ${size} to your max health.` },
  might: {
    unit: 3,
    does: (size) => `Adds ${size} to your minimum and maximum hit.`,
  },
  avoidance: {
    unit: 1,
    does: (tenths) =>
      `Takes ${tenths / AVOIDANCE_TENTHS_PER_POINT} points off an enemy's chance to hit you.`,
  },
};

/**
 * #217's ½-uncommon Virtue ladder for capes, as whole units by tier, lowest first: a common
 * cape carries its Virtue at half the size spec §3's units give an uncommon one (Fortitude
 * 20×tier, Might 3×tier, Avoidance tier tenths), an uncommon one at full, and a rare one at
 * double. Might's half rounds down and Avoidance's up, because a cape never carries less
 * than 1 tenth — which is also all an uncommon Copper cape carries, so common and uncommon
 * meet at 1 there; at every other Virtue and tier common is strictly below uncommon.
 */
const CAPE_COMMON_VIRTUES: Record<
  Virtue,
  readonly number[] & { length: (typeof TIERS)["length"] }
> = {
  fortitude: [10, 20, 30, 40, 50, 60, 70],
  might: [1, 3, 4, 6, 7, 9, 10],
  avoidance: [1, 1, 2, 2, 3, 3, 4],
};

/** The Virtue a cape's recipe names, from its base id, or undefined for any other piece (#217). */
const capeVirtue = (base: string) =>
  base.match(/(Might|Fortitude|Avoidance)Cape$/)?.[1]?.toLowerCase() as
    Virtue | undefined;

/** A base id's tier number from its material prefix, 0 for an unknown tier. */
function tierOf(base: string) {
  const nonMetal = Object.entries(NON_METAL_TIERS).find(([name]) =>
    base.startsWith(name),
  );
  return nonMetal?.[1] ?? TIERS.findIndex((name) => base.startsWith(name)) + 1;
}

/**
 * Every Virtue `item` carries, with its size. A cape carries the one its recipe names at every
 * Quality, on the ½-uncommon ladder above (#217). An improved piece, a cape included, also
 * carries the Virtue it rolled: its unit times the tier, doubled when rare (spec §3).
 */
function virtuesOn(item: string): [Virtue, number][] {
  const { base, quality, virtue } = itemParts(item);
  const tier = tierOf(base);
  const rolledSize = (rolled: Virtue) =>
    VIRTUE_EFFECTS[rolled].unit * tier * (quality === "rare" ? 2 : 1);
  const virtues: [Virtue, number][] = [];
  const named = capeVirtue(base);
  if (named)
    virtues.push([
      named,
      quality === "common"
        ? CAPE_COMMON_VIRTUES[named][tier - 1]!
        : rolledSize(named),
    ]);
  // Rolling the cape's own Virtue makes it one bigger Virtue, not two lines of the same.
  if (virtue && virtue === named) virtues[0]![1] += rolledSize(virtue);
  else if (virtue) virtues.push([virtue, rolledSize(virtue)]);
  return virtues;
}

/** The total of one Virtue over every worn piece, as armour adds up, in that Virtue's unit. */
export const virtueOf = (
  player: Partial<Record<GearSlot, string>>,
  virtue: Virtue,
) =>
  GEAR_SLOTS.reduce(
    (total, slot) =>
      virtuesOn(player[slot] ?? "").reduce(
        (sum, [carried, size]) => sum + (carried === virtue ? size : 0),
        total,
      ),
    0,
  );

/** What the Gear tab says `item`'s Virtues do, after its base stat, or undefined for a piece with none (spec §5). */
export function virtueDoes(item: string) {
  const lines = virtuesOn(item).map(([virtue, size]) =>
    VIRTUE_EFFECTS[virtue].does(size),
  );
  return lines.length ? lines.join(" ") : undefined;
}

/** The tenths of Avoidance a gossamer cloak adds to its cape (§217, tunable at build). */
export const GOSSAMER_AVOIDANCE_TENTHS = 2;

/** The tenths of Avoidance `item`'s reagent variant adds, 0 for a plain id (#217). */
export const variantAvoidanceTenths = (item: string) =>
  itemParts(item).variant === "gossamer" ? GOSSAMER_AVOIDANCE_TENTHS : 0;

/** The total of every worn piece's reagent variant's Avoidance, in tenths of a point (#217). */
export const variantAvoidanceOf = (player: Partial<Record<GearSlot, string>>) =>
  GEAR_SLOTS.reduce(
    (total, slot) => total + variantAvoidanceTenths(player[slot] ?? ""),
    0,
  );

/** What the Gear tab says `item`'s reagent variant adds, or undefined for a plain one (#217). */
export function variantDoes(item: string) {
  const tenths = variantAvoidanceTenths(item);
  return tenths ? VIRTUE_EFFECTS.avoidance.does(tenths) : undefined;
}

/** The id of `cape`'s gossamer cloak: the cape's full id with the `gossamer` variant on the end, which keeps its Quality and Virtue (#217, ADR 0004). */
export const gossamerItem = (cape: string) => `${cape}:gossamer`;

/** The cape `item`'s gossamer cloak was made from, without the variant, or undefined if it isn't one (ADR 0004). */
export const capeOfGossamer = (item: string) =>
  itemParts(item).variant === "gossamer"
    ? item.split(":").slice(0, -1).join(":")
    : undefined;

/** One improved item in five is rare; the rest are uncommon (spec §3). */
export const RARE_SHARE_OF_IMPROVED = 1 / 5;

/**
 * The id of one `item` that rolls improvement at `perMille` tenths of a percent: gear rolls whether it is improved, then rare, then its Virtue (spec §2).
 * Anything that can't be improved, ammo included, comes back plain and takes no roll.
 */
export function improvedItem(
  item: string,
  perMille: number,
  random: () => number,
): string {
  if (!canBeImproved(item)) return item;
  if (random() >= perMille / 1000) return item;
  const quality = random() < RARE_SHARE_OF_IMPROVED ? "rare" : "uncommon";
  const virtue = VIRTUES[Math.floor(random() * VIRTUES.length)];
  return `${item}:${quality}:${virtue}`;
}
