import type { WildernessBand } from "./region.ts";

/** The most two players' combat levels may differ for them to fight in the Wilderness (#451). */
export const WILDERNESS_LEVEL_GAP = 8;
/** The Wilderness level gap when both players stand in the deep band (#451). */
export const DEEP_WILDERNESS_LEVEL_GAP = 15;

/** One side of a Wilderness fight: their combat level and the band of the tile they stand on, none outside the Wilderness. */
export type WildernessFighter = Readonly<{
  combatLevel: number;
  band: WildernessBand | undefined;
}>;

/** Why `attacker` may not fight `target` in the Wilderness, or undefined when they may. */
export function wildernessAttackRefusal(
  attacker: WildernessFighter,
  target: WildernessFighter,
): string | undefined {
  if (!attacker.band || !target.band) return "You can't attack here.";
  const limit =
    attacker.band === "deep" && target.band === "deep"
      ? DEEP_WILDERNESS_LEVEL_GAP
      : WILDERNESS_LEVEL_GAP;
  const gap = Math.abs(attacker.combatLevel - target.combatLevel);
  if (gap > limit)
    return `Your combat level differs from theirs by ${gap}; the limit here is ${limit}.`;
}
