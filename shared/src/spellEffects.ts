import type { CombatSpell } from "./magic.ts";

export type SpellElement = "air" | "water" | "earth" | "fire";

/** Strength is Accuracy points for air, ticks for water and earth, and damage percent for fire. */
export type SpellEffect = {
  element: SpellElement;
  strength: number;
  durationTicks: number;
};

/** An effect runs up to, but does not include, its end tick. */
export type ActiveSpellEffect = SpellEffect & { endTick: number };

/** Ticks between burn hits (Magic spec §8). */
export const BURN_INTERVAL_TICKS = 2;
const BURN_HITS = 3;
const BURN_DURATION_TICKS = BURN_INTERVAL_TICKS * BURN_HITS;

/** One burn hit's damage before capping it at the target's remaining health. */
export const burnDamage = (castDamage: number, percent: number) =>
  Math.max(1, Math.round((castDamage * percent) / 100));

// Magic spec §8.
const EFFECTS: Partial<Record<CombatSpell, SpellEffect>> = {
  airDart: { element: "air", strength: 5, durationTicks: 20 },
  airSurge: { element: "air", strength: 10, durationTicks: 20 },
  waterDart: { element: "water", strength: 4, durationTicks: 4 },
  waterSurge: { element: "water", strength: 8, durationTicks: 8 },
  earthDart: { element: "earth", strength: 6, durationTicks: 6 },
  earthSurge: { element: "earth", strength: 12, durationTicks: 12 },
  fireDart: {
    element: "fire",
    strength: 10,
    durationTicks: BURN_DURATION_TICKS,
  },
  fireSurge: {
    element: "fire",
    strength: 20,
    durationTicks: BURN_DURATION_TICKS,
  },
};

export const effectOf = (spell: CombatSpell) => EFFECTS[spell];

/** Restarts the same element's strongest running effect at startTick. */
export function refreshEffect(
  incoming: SpellEffect,
  current: ActiveSpellEffect | undefined,
  tick: number,
  startTick = tick,
): ActiveSpellEffect {
  const effect =
    current && tick < current.endTick && current.strength > incoming.strength
      ? current
      : incoming;
  return { ...effect, endTick: startTick + effect.durationTicks };
}
