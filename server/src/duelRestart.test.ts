import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  BANK_SLOTS,
  INVENTORY_SLOTS,
  parseRegion,
  type TradeOfferEntry,
} from "@runic/shared";
import { sql } from "drizzle-orm";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { db, openDatabase } from "./db.ts";
import { newSave } from "./playerSave.ts";
import { readSave, writeDuelStakes, type PlayerSave } from "./saves.ts";
import { accounts, duelStakes } from "./schema.ts";
import { startServer } from "./server.ts";
import { Simulation } from "./simulation.ts";
import { arenaWith } from "./testArena.ts";
import { freePort } from "./testToken.ts";

const TILES = arenaWith([{ type: "duelPen", x: 4, y: 0, width: 4, height: 3 }]);
const PEN = { x: 5, y: 1 };
const GATE = { x: 2, y: 5 };
let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "runic-duel-restart-"));
  vi.stubEnv("DATABASE_PATH", join(folder, "game.db"));
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(folder, { recursive: true, force: true });
});

/** Persists the same two saves and held rows as a duel in progress. */
async function leaveStakes(
  one: { save: PlayerSave; stake: TradeOfferEntry[] },
  two: { save: PlayerSave; stake: TradeOfferEntry[] },
) {
  const database = await openDatabase();
  try {
    const [a, b] = ["Ann", "Bob"].map(
      (username) =>
        db
          .insert(accounts)
          .values({
            username,
            usernameLower: username.toLowerCase(),
            passwordHash: "unused",
          })
          .returning({ id: accounts.id })
          .get().id,
    );
    expect(
      writeDuelStakes([
        {
          save: one.save,
          held: { accountId: a!, opponentAccountId: b!, stake: one.stake },
        },
        {
          save: two.save,
          held: { accountId: b!, opponentAccountId: a!, stake: two.stake },
        },
      ]),
    ).toBe(true);
    return [a!, b!] as const;
  } finally {
    await database.shutdown();
  }
}

async function afterRestart(check: () => void) {
  const server = await startServer(await freePort());
  try {
    check();
  } finally {
    await server.gracefullyShutdown(false);
  }
}

test("a restart returns each held stake exactly once and loads both duellists at the gate", async () => {
  const [a, b] = await leaveStakes(
    { save: newSave(PEN), stake: [{ item: "herb", count: 3 }] },
    { save: newSave(PEN), stake: [{ item: "coins", count: 50 }] },
  );

  const check = () => {
    const sim = new Simulation(TILES, () => 0);
    sim.addPlayer("a", readSave(a), "Ann");
    sim.addPlayer("b", readSave(b), "Bob");
    expect(sim.saveOf("a")).toMatchObject(GATE);
    expect(sim.saveOf("b")).toMatchObject(GATE);
    expect(sim.saveOf("a")?.inventory.slice(0, 2)).toEqual(["herb", ""]);
    expect(sim.saveOf("a")?.inventoryCounts?.[0]).toBe(3);
    expect(sim.saveOf("b")?.inventory.slice(0, 2)).toEqual(["coins", ""]);
    expect(sim.saveOf("b")?.inventoryCounts?.[0]).toBe(50);
    expect(db.select().from(duelStakes).all()).toEqual([]);
  };
  await afterRestart(check);
  await afterRestart(check);
});

test("a refund tops up inventory first and puts the rest in the bank", async () => {
  const save = newSave(PEN);
  save.inventory = Array<string>(INVENTORY_SLOTS).fill("copperSword");
  save.inventory[0] = "berry";
  const [a] = await leaveStakes(
    {
      save,
      stake: [
        { item: "berry", count: 2 },
        { item: "herb", count: 4 },
      ],
    },
    { save: newSave(PEN), stake: [] },
  );
  await afterRestart(() => {
    const sim = new Simulation(TILES, () => 0);
    sim.addPlayer("a", readSave(a));
    expect(sim.saveOf("a")?.inventoryCounts?.slice(0, 2)).toEqual([3, 1]);
    expect(sim.saveOf("a")?.bank?.slice(0, 2)).toEqual(["herb", ""]);
    expect(sim.saveOf("a")?.bankCounts?.[0]).toBe(4);
  });
});

test("a full bank makes a refunded stack available after a withdrawal opens a slot", async () => {
  const save = newSave(PEN);
  save.inventory = Array<string>(INVENTORY_SLOTS).fill("copperSword");
  save.bank = Array<string>(BANK_SLOTS).fill("copperSword");
  save.bankCounts = Array<number>(BANK_SLOTS).fill(1);
  // Another interrupted duel already left herbs waiting at this bank.
  save.bank.push("herb");
  save.bankCounts.push(3);
  const [a] = await leaveStakes(
    {
      save,
      stake: [
        { item: "herb", count: 4 },
        { item: "berry", count: 2 },
      ],
    },
    { save: newSave(PEN), stake: [] },
  );
  await afterRestart(() => {
    const saved = readSave(a)!;
    saved.inventory[1] = "herb";
    saved.inventoryCounts![1] = 2;
    const sim = new Simulation(parseRegion("TTTTT\nTR.$T\nTTTTT"), () => 0);
    sim.addPlayer("a", { ...saved, x: 2, y: 1 });
    sim.queueVisit("a", "aldous", "openBank");
    sim.tick();
    sim.deposit("a", 1, 2);
    expect(sim.saveOf("a")?.inventoryCounts?.[1]).toBe(2);
    expect(sim.events).toContainEqual({
      type: "told",
      player: "a",
      line: "Your bank is full.",
    });
    sim.queueDrop("a", 0, 1);
    sim.tick();
    sim.withdraw("a", 0, 1);
    const updated = sim.saveOf("a");
    expect(updated?.bank?.[0]).toBe("herb");
    expect(updated?.bankCounts?.[0]).toBe(7);
    expect(updated?.bank?.slice(BANK_SLOTS)).toEqual(["berry"]);
    expect(updated?.bankCounts?.slice(BANK_SLOTS)).toEqual([2]);
  });
});

test("a failed refund leaves both saves and held stakes intact for the next startup", async () => {
  const save = newSave(PEN);
  const [a, b] = await leaveStakes(
    { save, stake: [{ item: "herb", count: 3 }] },
    { save, stake: [{ item: "coins", count: 50 }] },
  );
  const database = await openDatabase();
  try {
    db.run(
      sql.raw(`CREATE TRIGGER reject_refund BEFORE UPDATE ON players
      WHEN NEW.account_id = ${b} BEGIN SELECT RAISE(ABORT, 'refund rejected'); END`),
    );
  } finally {
    await database.shutdown();
  }

  const port = await freePort();
  await expect(startServer(port)).rejects.toThrow(/refund rejected/);
  const retry = await openDatabase();
  try {
    expect(readSave(a)?.inventory).toEqual(save.inventory);
    expect(readSave(b)?.inventory).toEqual(save.inventory);
    expect(db.select().from(duelStakes).all()).toHaveLength(2);
    db.run(sql`DROP TRIGGER reject_refund`);
  } finally {
    await retry.shutdown();
  }
  await afterRestart(() => {
    expect(readSave(a)?.inventory[0]).toBe("herb");
    expect(readSave(b)?.inventory[0]).toBe("coins");
  });
});
