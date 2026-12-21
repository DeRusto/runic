import { fileURLToPath } from "node:url";
import { createRouter, matchMaker, Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { WORLD_ROOM } from "@runic/shared";
import express from "express";
import { accountEndpoints } from "./accounts.ts";
import { adminEndpoints } from "./adminRoutes.ts";
import { adminServerEndpoints } from "./adminServerRoutes.ts";
import { inspectionEndpoints } from "./inspection.ts";
import { openDatabase } from "./db.ts";
import { createRestart } from "./restart.ts";
import { returnHeldDuelStakes } from "./saves.ts";
import { WorldRoom } from "./WorldRoom.ts";

const BUILT_CLIENT = fileURLToPath(
  new URL("../../client/dist", import.meta.url),
);

export async function startServer(port: number, builtClient = BUILT_CLIENT) {
  for (const name of ["JWT_SECRET", "INVITE_CODE"]) {
    if (!process.env[name]) throw new Error(`${name} must be set`);
  }
  const database = await openDatabase();
  try {
    returnHeldDuelStakes();
  } catch (error) {
    await database.shutdown();
    throw error;
  }
  const server = new Server({
    transport: new WebSocketTransport(),
    greet: false,
    // Router endpoints are tried first, so this only sees what /api and /matchmake don't take.
    express: (app) => void app.use(express.static(builtClient)),
  });
  // Exits once saved, for the host to start the same build again.
  const restart = createRestart(() => server.gracefullyShutdown(true));
  server.router = createRouter({
    ...accountEndpoints,
    ...adminEndpoints,
    ...adminServerEndpoints(restart),
    ...inspectionEndpoints,
  });
  server.onShutdown(() => {
    // A shutdown that comes another way first must not leave a countdown that exits later.
    restart.cancel();
    return database.shutdown();
  });
  server.define(WORLD_ROOM, WorldRoom);
  // A failed start closes whatever it opened, so a caller can retry cleanly.
  try {
    await server.listen(port);
  } catch (error) {
    await database.shutdown();
    throw error;
  }
  try {
    await matchMaker.createRoom(WORLD_ROOM, {});
  } catch (error) {
    // Closes the listener and, through onShutdown, the database.
    await server.gracefullyShutdown(false);
    throw error;
  }
  return server;
}
