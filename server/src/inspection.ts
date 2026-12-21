import { createEndpoint } from "@colyseus/core";
import {
  gearCountField,
  GEAR_SLOTS,
  isStackingGearSlot,
  SKILLS,
  type Inspection,
  type InspectedDuel,
  type InspectedTrade,
  type PlayerInspection,
} from "@runic/shared";
import { desc, eq, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { accountNamed } from "./accounts.ts";
import { requireAdmin, worldRoom } from "./adminRoutes.ts";
import { db } from "./db.ts";
import { accounts, duels, trades } from "./schema.ts";
import { readSave, type PlayerSave } from "./saves.ts";

/** Parallel item and count arrays as slots; a filled slot with no count is a stack of 1. */
const slotsOf = (items: string[] = [], counts: number[] = []) =>
  items.map((item, slot) => (item ? { item, count: counts[slot] || 1 } : null));

/** A live save or a stored one, in the one shape the dashboard draws. */
export function inspectionOf(save: PlayerSave): PlayerInspection {
  const gear = GEAR_SLOTS.map((slot) => {
    const item = save[slot] ?? "";
    const count = isStackingGearSlot(slot)
      ? save[gearCountField(slot)] || 1
      : 1;
    return [slot, item ? { item, count } : null];
  });
  return {
    x: save.x,
    y: save.y,
    health: save.health,
    skills: Object.fromEntries(
      SKILLS.map(([name, field]) => [name, save[field] ?? 0]),
    ),
    gear: Object.fromEntries(gear) as PlayerInspection["gear"],
    inventory: slotsOf(save.inventory, save.inventoryCounts),
    bank: slotsOf(save.bank, save.bankCounts),
  };
}

/** The admin drawer shows at most this many completed trades (#460). */
const RECENT_TRADE_LIMIT = 20;

function recentTradesOf(accountId: number): InspectedTrade[] {
  const isFirstSide = eq(trades.accountId, accountId);
  const partnerId = sql`case when ${isFirstSide} then ${trades.otherAccountId} else ${trades.accountId} end`;
  return db
    .select({
      tradedAt: trades.tradedAt,
      accountId: trades.accountId,
      partner: accounts.username,
      offer: trades.offer,
      otherOffer: trades.otherOffer,
    })
    .from(trades)
    .innerJoin(accounts, eq(accounts.id, partnerId))
    .where(or(isFirstSide, eq(trades.otherAccountId, accountId)))
    .orderBy(desc(trades.tradedAt), desc(trades.id))
    .limit(RECENT_TRADE_LIMIT)
    .all()
    .map(({ tradedAt, accountId: firstSide, partner, offer, otherOffer }) => ({
      tradedAt: tradedAt.toISOString(),
      partner,
      gave: firstSide === accountId ? offer : otherOffer,
      received: firstSide === accountId ? otherOffer : offer,
    }));
}

/** The admin drawer shows at most this many finished duels (#482). */
const RECENT_DUEL_LIMIT = 20;

function recentDuelsOf(accountId: number): InspectedDuel[] {
  const isFirstSide = eq(duels.accountId, accountId);
  const partnerId = sql`case when ${isFirstSide} then ${duels.opponentAccountId} else ${duels.accountId} end`;
  const winners = alias(accounts, "winners");
  return db
    .select({
      endedAt: duels.endedAt,
      accountId: duels.accountId,
      opponent: accounts.username,
      stake: duels.stake,
      opponentStake: duels.opponentStake,
      options: duels.options,
      result: duels.result,
      winner: winners.username,
    })
    .from(duels)
    .innerJoin(accounts, eq(accounts.id, partnerId))
    .leftJoin(winners, eq(winners.id, duels.winnerAccountId))
    .where(or(isFirstSide, eq(duels.opponentAccountId, accountId)))
    .orderBy(desc(duels.endedAt), desc(duels.id))
    .limit(RECENT_DUEL_LIMIT)
    .all()
    .map(({ endedAt, accountId: firstSide, ...duel }) => {
      const ownSide = firstSide === accountId;
      return {
        ...duel,
        endedAt: endedAt.toISOString(),
        stake: ownSide ? duel.stake : duel.opponentStake,
        opponentStake: ownSide ? duel.opponentStake : duel.stake,
      };
    });
}

const inspect = createEndpoint(
  "/api/admin/inspect",
  {
    method: "GET",
    use: [requireAdmin],
    query: z.object({ username: z.string() }),
  },
  async (ctx): Promise<Inspection> => {
    const account = accountNamed(ctx.query.username);
    if (!account)
      throw ctx.error(404, {
        message: `No account named ${ctx.query.username}`,
      });
    // Live state needs no save, so an online player's numbers are never a poll behind the game.
    const live = (await worldRoom())?.liveSaveOf(account.username);
    const save = live ?? readSave(account.id);
    return {
      live: live !== undefined,
      player: save ? inspectionOf(save) : null,
      recentTrades: recentTradesOf(account.id),
      recentDuels: recentDuelsOf(account.id),
    };
  },
);

/** The drawer's read-only `/api/admin/*` endpoint; it lists `requireAdmin` in `use`. */
export const inspectionEndpoints = { inspect };
