/**
 * What right-clicking another player offers, in menu order, with each option's refusal. Attack
 * is refused everywhere until Phase 12 lifts it where its rules allow (Phase 4 map); Duel's
 * rules are its command's (#476).
 */
export const PLAYER_OPTIONS = {
  Trade: undefined,
  Follow: undefined,
  Attack: "You can't attack here.",
  Examine: undefined,
  Message: undefined,
  Duel: undefined,
} as const;
export type PlayerOption = keyof typeof PLAYER_OPTIONS;

/** Why a player menu option does nothing, or undefined for one that goes ahead. */
export const playerOptionRefusal = (option: PlayerOption): string | undefined =>
  PLAYER_OPTIONS[option];
