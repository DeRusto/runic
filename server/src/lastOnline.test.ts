import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@colyseus/sdk";
import { WORLD_ROOM } from "@runic/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { accountNamed, setAdmin } from "./accounts.ts";
import { db } from "./db.ts";
import { accounts } from "./schema.ts";
import { startServer } from "./server.ts";
import { freePort, testToken } from "./testToken.ts";

const PORT = await freePort();
const dir = mkdtempSync(join(tmpdir(), "runic-last-online-"));
let server: Awaited<ReturnType<typeof startServer>>;

beforeAll(async () => {
  vi.stubEnv("DATABASE_PATH", join(dir, "test.db"));
  server = await startServer(PORT);
});
afterAll(async () => {
  await server.gracefullyShutdown(false);
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

const lastOnlineOf = (username: string) =>
  db
    .select({ at: accounts.lastOnlineAt })
    .from(accounts)
    .where(eq(accounts.id, accountNamed(username)!.id))
    .get()!.at;

async function joinAs(username: string) {
  const client = new Client(`http://localhost:${PORT}`);
  client.auth.token = await testToken(PORT, username);
  const room = await client.join(WORLD_ROOM);
  await vi.waitFor(() =>
    expect((room.state as any).players?.get(room.sessionId)).toBeDefined(),
  );
  return room;
}

test("an account that has never joined the world has no last-online time", async () => {
  await testToken(PORT, "Never");
  expect(lastOnlineOf("Never")).toBeNull();
});

test("joining the world sets the last-online time to now", async () => {
  const before = Date.now();
  const room = await joinAs("Joiner");
  const at = lastOnlineOf("Joiner")!;
  expect(at.getTime()).toBeGreaterThanOrEqual(before);
  expect(at.getTime()).toBeLessThanOrEqual(Date.now());
  await room.leave();
});

test("leaving the world sets the last-online time again", async () => {
  const room = await joinAs("Leaver");
  const id = accountNamed("Leaver")!.id;
  db.update(accounts)
    .set({ lastOnlineAt: new Date(1000) })
    .where(eq(accounts.id, id))
    .run();
  await room.leave();
  await vi.waitFor(() =>
    expect(lastOnlineOf("Leaver")!.getTime()).toBeGreaterThan(1000),
  );
});

test("the admin account list carries each account's last-online time, null when there is none", async () => {
  const token = await testToken(PORT, "Lister");
  setAdmin("Lister", true);
  await testToken(PORT, "Silent");
  db.update(accounts)
    .set({ lastOnlineAt: new Date("2026-01-02T03:04:05.000Z") })
    .where(eq(accounts.id, accountNamed("Lister")!.id))
    .run();
  const res = await fetch(`http://localhost:${PORT}/api/admin/accounts`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const rows = (await res.json()) as {
    username: string;
    lastOnlineAt: string | null;
  }[];
  const byName = Object.fromEntries(rows.map((r) => [r.username, r]));
  expect(byName.Lister!.lastOnlineAt).toBe("2026-01-02T03:04:05.000Z");
  expect(byName.Silent!.lastOnlineAt).toBeNull();
});
