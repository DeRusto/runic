import { eq } from "drizzle-orm";
import { db } from "./db.ts";
import { players, trades } from "./schema.ts";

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
