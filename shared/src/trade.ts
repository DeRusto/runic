import { QUEST_ITEMS } from "./items.ts";

/** An exact item id and the count offered. A change with count zero means it was withdrawn. */
export type TradeOfferEntry = { item: string; count: number };

/** How long a trade request waits for an answer: 30 seconds at the 300 ms tick (#455). */
export const TRADE_REQUEST_TICKS = 100;
/** How far apart two players may be, in tiles with a diagonal step counting one, to ask or answer a trade. */
export const TRADE_RANGE_TILES = 4;

/** What a trade needs to know of one player, from the server's world. */
export type TradeSide = {
  /** Alive, not busy and not crossing: the World's can-act check. */
  canAct: boolean;
  inCombatLock: boolean;
  trading: boolean;
};

/** Why `/trade` can't name a player: its usage, an unknown account, oneself or someone offline; or undefined. */
export function tradeNameRefusal(
  name: string,
  target: { username: string; self: boolean; online: boolean } | undefined,
): string | undefined {
  if (!name) return "Usage: /trade <name>";
  if (!target) return `There is no account named ${name}.`;
  if (target.self) return "You can't trade with yourself.";
  if (!target.online) return `${target.username} is not online.`;
}

/**
 * Why a request or an answer between two players can't go ahead, or undefined. Each check
 * names the player it is about, so the asker can tell whose fault it is.
 */
export function tradeRefusal(
  me: TradeSide,
  them: TradeSide & { username: string },
  distanceTiles: number,
): string | undefined {
  if (distanceTiles > TRADE_RANGE_TILES)
    return `${them.username} is too far away to trade with.`;
  if (me.inCombatLock) return "You can't trade while in combat.";
  if (them.inCombatLock) return `${them.username} is in combat.`;
  if (!me.canAct) return "You can't trade right now.";
  if (!them.canAct) return `${them.username} can't trade right now.`;
  if (me.trading) return "You are already trading.";
  if (them.trading) return `${them.username} is already trading.`;
}

/** Why the item cannot be offered, or undefined if it can be traded. */
export function tradeItemRefusal(item: string) {
  if (QUEST_ITEMS.has(item)) return "You can't trade a quest item.";
}
