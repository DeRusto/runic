/** How many ticks a landed Skeleton Mage hit holds a player in place (#335). */
export const MAGE_HOLD_TICKS = 6;

/** What a held player is told when a click needs a step (#335). */
export const HELD_LINE = "You are held and can't move.";

/** Why a step on `tick` is refused: the held line while a hold covers it, or undefined. `heldUntilTick` is the last tick the hold covers, undefined for none (#335). */
export const heldRefusal = (
  { heldUntilTick }: { heldUntilTick?: number },
  tick: number,
) =>
  heldUntilTick !== undefined && tick <= heldUntilTick ? HELD_LINE : undefined;
