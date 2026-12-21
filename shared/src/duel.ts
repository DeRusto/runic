/** The rules two duellists can agree in the Duel window, by key, with the label each shows (#452). */
export const DUEL_OPTIONS = {
  noFood: "No food",
  noPotions: "No potions",
  noPrayer: "No prayer",
  noMagic: "No magic",
  noRanged: "No ranged",
  noGearChanges: "No gear changes",
} as const;
export type DuelOption = keyof typeof DUEL_OPTIONS;
/** Which duel options are on. Every option starts off, so a duel is unrestricted unless both agree. */
export type DuelOptions = Record<DuelOption, boolean>;

const DUEL_OPTION_LINES: Record<DuelOption, string> = {
  noFood: "You can't eat in this duel.",
  noPotions: "You can't drink potions in this duel.",
  noPrayer: "You can't turn on prayers in this duel.",
  noMagic: "You can't use magic in this duel.",
  noRanged: "You can't use ranged attacks in this duel.",
  noGearChanges: "You can't change gear in this duel.",
};

/** The refusal for a restricted action, if the player agreed to that option. */
export function duelOptionRefusal(
  options: DuelOptions | undefined,
  option: DuelOption,
) {
  if (options?.[option]) return DUEL_OPTION_LINES[option];
}

/** A duel's options with every one off. */
export const noDuelOptions = (): DuelOptions => ({
  noFood: false,
  noPotions: false,
  noPrayer: false,
  noMagic: false,
  noRanged: false,
  noGearChanges: false,
});

/** Whether a value off the network names a duel option. */
export const isDuelOption = (value: unknown): value is DuelOption =>
  typeof value === "string" && Object.hasOwn(DUEL_OPTIONS, value);

/** Why two players can't start a duel request or answer one here, or undefined (#470). */
export function duelArenaRefusal(
  bothOnGrounds: boolean,
  penFree: boolean,
): string | undefined {
  if (!bothOnGrounds) return "You can only duel at the Duel Arena.";
  if (!penFree) return "The arena is full.";
}

/** Why `/forfeit` does nothing, or undefined while in a duel (#479). */
export function forfeitRefusal(inDuel: boolean): string | undefined {
  if (!inDuel) return "You're not in a duel.";
}
