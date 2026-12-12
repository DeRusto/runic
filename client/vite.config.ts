import { fileURLToPath } from "node:url";
import { SERVER_PORT } from "@runic/shared";
import { defineConfig } from "vite";

const target = `http://127.0.0.1:${SERVER_PORT}`;

export default defineConfig({
  build: {
    rollupOptions: {
      // The admin dashboard is a second page, served at /admin/ beside the game.
      input: {
        game: fileURLToPath(new URL("index.html", import.meta.url)),
        admin: fileURLToPath(new URL("admin/index.html", import.meta.url)),
      },
    },
  },
  server: {
    proxy: {
      "/matchmake": target,
      "/api": target,
      // The room socket is /<processId>/<roomId>?<query>, with no fixed prefix.
      "^/[\\w-]+/[\\w-]+\\?": { target, ws: true },
    },
  },
});
