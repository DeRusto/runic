import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@colyseus/sdk";
import { WORLD_ROOM } from "@runic/shared";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { setAdmin } from "./accounts.ts";
import { logAdminCommand } from "./adminRoutes.ts";
import { startServer } from "./server.ts";
import { freePort, testToken } from "./testToken.ts";

const PORT = await freePort();
const dir = mkdtempSync(join(tmpdir(), "runic-admin-"));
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

const online = (token?: string) =>
  fetch(`http://localhost:${PORT}/api/admin/online`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

/** A token for a new account that the admin CLI has granted admin. */
async function adminToken(username: string) {
  const token = await testToken(PORT, username);
  setAdmin(username, true);
  return token;
}

test("the online list refuses a missing or bad token", async () => {
  expect((await online()).status).toBe(401);
  expect((await online("garbage")).status).toBe(401);
});

test("the online list refuses an account that is not an admin", async () => {
  expect((await online(await testToken(PORT, "Plain"))).status).toBe(403);
});

test("an admin sees every online player", async () => {
  const token = await adminToken("Boss");
  const client = new Client(`http://localhost:${PORT}`);
  client.auth.token = await testToken(PORT, "Walker");
  const room = await client.join(WORLD_ROOM);

  const res = await online(token);
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual([{ username: "Walker", dropped: false }]);
  await room.leave();
});

test("the Bearer scheme is read in any case and with extra spaces", async () => {
  const token = await adminToken("Spacey");
  const res = await fetch(`http://localhost:${PORT}/api/admin/online`, {
    headers: { authorization: `bearer   ${token}  ` },
  });
  expect(res.status).toBe(200);
});

test("revoking admin refuses the next request from the same token", async () => {
  const token = await adminToken("Former");
  expect((await online(token)).status).toBe(200);
  setAdmin("Former", false);
  expect((await online(token)).status).toBe(403);
});

test("an admin command writes one log line naming the admin, command and target", () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  logAdminCommand("Boss", "kick", "Walker");
  expect(log).toHaveBeenCalledOnce();
  expect(log.mock.calls[0]![0]).toMatch(
    /^\[admin\] \d{4}-\d\d-\d\dT[\d:.]+Z Boss kick Walker$/,
  );
  log.mockRestore();
});
