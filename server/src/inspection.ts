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
import { alias, type AnySQLiteColumn } from "drizzle-orm/sqlite-core";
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

/** The admin drawer shows at most this many completed trades (#460) and finished duels (#482). */
const RECENT_LIMIT = 20;

/**
 * For a log row with two accounts, the filter for rows that involve `accountId` and the id of the
 * other account, whichever side `accountId` is on.
 */
function twoPartyRows(
  firstColumn: AnySQLiteColumn,
  secondColumn: AnySQLiteColumn,
  accountId: number,
) {
  const isFirstSide = eq(firstColumn, accountId);
  return {
    involvesAccount: or(isFirstSide, eq(secondColumn, accountId)),
    partnerId: sql`case when ${isFirstSide} then ${secondColumn} else ${firstColumn} end`,
  };
}

/** The inspected player's side first: `[theirs, partner's]` from a row's `[first, second]`. */
const ownSideFirst = <T>(
  firstSideAccountId: number,
  accountId: number,
  [first, second]: [T, T],
): [T, T] =>
  firstSideAccountId === accountId ? [first, second] : [second, first];

function recentTradesOf(accountId: number): InspectedTrade[] {
  const { involvesAccount, partnerId } = twoPartyRows(
    trades.accountId,
    trades.otherAccountId,
    accountId,
  );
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
    .where(involvesAccount)
    .orderBy(desc(trades.tradedAt), desc(trades.id))
    .limit(RECENT_LIMIT)
    .all()
    .map(({ tradedAt, accountId: firstSide, partner, offer, otherOffer }) => {
      const [gave, received] = ownSideFirst(firstSide, accountId, [
        offer,
        otherOffer,
      ]);
      return { tradedAt: tradedAt.toISOString(), partner, gave, received };
    });
}

function recentDuelsOf(accountId: number): InspectedDuel[] {
  const { involvesAccount, partnerId } = twoPartyRows(
    duels.accountId,
    duels.opponentAccountId,
    accountId,
  );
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
    .where(involvesAccount)
    .orderBy(desc(duels.endedAt), desc(duels.id))
    .limit(RECENT_LIMIT)
    .all()
    .map(({ endedAt, accountId: firstSide, stake, opponentStake, ...duel }) => {
      const [own, theirs] = ownSideFirst(firstSide, accountId, [
        stake,
        opponentStake,
      ]);
      return {
        ...duel,
        endedAt: endedAt.toISOString(),
        stake: own,
        opponentStake: theirs,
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
