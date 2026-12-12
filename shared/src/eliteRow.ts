import type { LootWon } from "./combat.ts";
import { ENEMIES, type EnemyKind } from "./enemies.ts";
import { GEAR, gearOf } from "./gear.ts";
import { TIERS, type Tier } from "./region.ts";
import { improvedItem } from "./virtues.ts";

/** The chance each damager of an elite gets a piece from its elite row (#377). */
export const ELITE_ROW_CHANCE = 1 / 4;
/** The tenths of a percent an elite row piece comes out improved; one in five of those is rare (#377). */
export const ELITE_ROW_IMPROVED_PER_MILLE = 400;

/** A kind of gear an enemy's elite row can give, resolved to an item at the row's tier. Arrows are never one (#377). */
export type ElitePiece =
  | "sword"
  | "bow"
  | "shield"
  | "helmet"
  | "chestplate"
  | "leggings"
  | "gloves"
  | "boots"
  | "cape"
  | "amulet"
  | "ring";

/** What an enemy that sets no pieces of its own gives: swords, bows, body armour and helmets (#377). */
export const DEFAULT_ELITE_PIECES: readonly ElitePiece[] = [
  "sword",
  "bow",
  "chestplate",
  "helmet",
];

/** A metal tier's gate level: the level its sword asks for, as every tier has one. */
const gateOf = (tier: Tier) => gearOf(`${tier}Sword`)!.level;

/** The elite row's tier: the highest metal tier whose gate is at or below `level` (#377). */
export const eliteTierOf = (level: number): Tier =>
  TIERS.filter((tier) => gateOf(tier) <= level).at(-1) ?? TIERS[0];

/** The bow whose gate matches the tier's, if its wood has one (#228). */
const bowAt = (tier: Tier) =>
  [...GEAR].find(
    ([item, { level }]) => item.endsWith("Bow") && level === gateOf(tier),
  )?.[0];

/** The items one piece can be at a tier: none when the tier has no such piece, and a cape of any of the three Virtues. */
export function pieceItemsAt(piece: ElitePiece, tier: Tier): string[] {
  if (piece === "bow") {
    const bow = bowAt(tier);
    return bow ? [bow] : [];
  }
  const names =
    piece === "cape"
      ? ["MightCape", "FortitudeCape", "AvoidanceCape"]
      : [piece.charAt(0).toUpperCase() + piece.slice(1)];
  return names.map((name) => `${tier}${name}`).filter((item) => GEAR.has(item));
}

/** An enemy's elite row: for each of its pieces that its tier has, the items it can be. */
export function eliteItemsOf(kind: EnemyKind): string[][] {
  const { level, elitePieces = DEFAULT_ELITE_PIECES } = ENEMIES[kind];
  const tier = eliteTierOf(level);
  return elitePieces
    .map((piece) => pieceItemsAt(piece, tier))
    .filter((items) => items.length > 0);
}

/** One of `options` at equal odds; no roll when there is only one. */
const pickEvenly = <T>(options: readonly T[], random: () => number) =>
  options.length === 1
    ? options[0]!
    : options[Math.floor(random() * options.length)]!;

/**
 * What each damager of an elite wins from its elite row, on top of its ordinary loot (#377): each
 * rolls the row's chance, then a piece at equal odds, then which of its items, then whether it is
 * improved. A beast's piece is marked as a hoard.
 */
export function rollEliteRow(
  kind: EnemyKind,
  damagers: Iterable<string>,
  random: () => number,
): LootWon[] {
  const pieces = eliteItemsOf(kind);
  const won: LootWon[] = [];
  if (pieces.length === 0) return won;
  for (const player of damagers) {
    if (random() >= ELITE_ROW_CHANCE) continue;
    const item = pickEvenly(pickEvenly(pieces, random), random);
    won.push({
      player,
      item: improvedItem(item, ELITE_ROW_IMPROVED_PER_MILLE, random),
      count: 1,
      ...(ENEMIES[kind].beast && { hoard: true }),
    });
  }
  return won;
}
