import { eq, inArray } from "drizzle-orm";
import { db } from "./db.ts";
import { duelStakes, duels, players, trades } from "./schema.ts";

/** Columns with a default may be left out, and a save leaves alone any it doesn't name. */
export type PlayerSave = Omit<typeof players.$inferInsert, "accountId">;

export function readSave(accountId: number): PlayerSave | undefined {
  return db
    .select()
    .from(players)
    .where(eq(players.accountId, accountId))
    .get();
}

export function writeSave(
  accountId: number,
  save: PlayerSave,
  connection: Pick<typeof db, "insert"> = db,
) {
  connection
    .insert(players)
    .values({ accountId, ...save })
    .onConflictDoUpdate({ target: players.accountId, set: save })
    .run();
}

/** Commits both player saves and their trade log entry together. */
export function writeTrade(
  trade: typeof trades.$inferInsert,
  mine: PlayerSave,
  theirs: PlayerSave,
) {
  db.transaction((tx) => {
    writeSave(trade.accountId, mine, tx);
    writeSave(trade.otherAccountId, theirs, tx);
    tx.insert(trades).values(trade).run();
  });
}

type DuelStakeSave = { held: typeof duelStakes.$inferSelect; save: PlayerSave };

/** Writes both saves and stakes in one transaction. False means an entrant already has a held stake. */
export function writeDuelStakes(entrants: [DuelStakeSave, DuelStakeSave]) {
  return db.transaction((tx) => {
    const accounts = entrants.map(({ held }) => held.accountId);
    const unsettled = tx
      .select({ accountId: duelStakes.accountId })
      .from(duelStakes)
      .where(inArray(duelStakes.accountId, accounts))
      .get();
    if (unsettled) return false;
    for (const { held, save } of entrants) writeSave(held.accountId, save, tx);
    tx.insert(duelStakes)
      .values(entrants.map(({ held }) => held))
      .run();
    return true;
  });
}

/**
 * Commits a finished duel: both saves with the payout, its log row, and the deletion of both
 * held stakes, in one transaction (#478).
 */
export function writeDuelEnd(
  duel: typeof duels.$inferInsert,
  mine: PlayerSave,
  theirs: PlayerSave,
) {
  db.transaction((tx) => {
    writeSave(duel.accountId, mine, tx);
    writeSave(duel.opponentAccountId, theirs, tx);
    tx.insert(duels).values(duel).run();
    tx.delete(duelStakes)
      .where(
        inArray(duelStakes.accountId, [duel.accountId, duel.opponentAccountId]),
      )
      .run();
  });
}
