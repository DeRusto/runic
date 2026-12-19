/**
 * What right-clicking another player offers, in menu order, with each option's refusal. Attack
 * goes to the server, which applies the Wilderness level gap (#472); Duel's rules are its
 * command's (#476).
 */
export const PLAYER_OPTIONS = {
  Trade: undefined,
  Follow: undefined,
  Attack: undefined,
  Examine: undefined,
  Message: undefined,
  Duel: undefined,
} as const;
export type PlayerOption = keyof typeof PLAYER_OPTIONS;

/** Why a player menu option does nothing, or undefined for one that goes ahead. */
export const playerOptionRefusal = (option: PlayerOption): string | undefined =>
  PLAYER_OPTIONS[option];
