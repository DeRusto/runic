import type { GearSlot } from "./gear.ts";
import type { DuelOptions } from "./duel.ts";
import type { TradeOfferEntry } from "./trade.ts";

/** One filled slot as the admin dashboard shows it, or null for an empty one. */
export type InspectedSlot = { item: string; count: number } | null;

/** What the admin dashboard shows of a player: live while they are online, else their last save. */
export type PlayerInspection = {
  x: number;
  y: number;
  /** In hundredths of a Hitpoints level, as the simulation keeps it. */
  health: number;
  /** Experience by skill name, in `SKILLS` order. */
  skills: Record<string, number>;
  /** What each gear slot holds, with the count a stacking slot carries. */
  gear: Record<GearSlot, InspectedSlot>;
  inventory: InspectedSlot[];
  bank: InspectedSlot[];
};

/** A completed trade as seen from the inspected player's side. */
export type InspectedTrade = {
  /** When the trade completed, as an ISO timestamp. */
  tradedAt: string;
  partner: string;
  gave: TradeOfferEntry[];
  received: TradeOfferEntry[];
};

/** A finished duel as seen from the inspected player's side. */
export type InspectedDuel = {
  /** When the duel ended, as an ISO timestamp. */
  endedAt: string;
  opponent: string;
  /** What the inspected player staked. */
  stake: TradeOfferEntry[];
  opponentStake: TradeOfferEntry[];
  options: DuelOptions;
  result: "win" | "draw" | "forfeit" | "voided";
  /** The winner's username, or null for a draw or a voided duel. */
  winner: string | null;
};

/** What the inspection route returns. Accounts that have never played have no player state. */
export type Inspection = {
  live: boolean;
  player: PlayerInspection | null;
  recentTrades: InspectedTrade[];
  recentDuels: InspectedDuel[];
};
