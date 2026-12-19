import { loadRegion } from "@runic/shared";
import type { Simulation } from "./simulation.ts";

/** One Tiled placement on a test arena: a pen, an enemy home or the like. */
export type TestPlacement = {
  type: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  point?: true;
  properties?: { name: string; value: string }[];
};

export const ARENA_RESPAWN = { x: 3, y: 5 };

/** Open grass whose east part is the Duel Arena's grounds, holding `pens` and any other placements. */
export function arenaWith(pens: TestPlacement[]) {
  const width = 14;
  const height = 7;
  const map = {
    width,
    height,
    tilewidth: 1,
    tileheight: 1,
    tilesets: [{ firstgid: 1 }],
    layers: [
      { name: "ground", data: Array(width * height).fill(1) },
      { name: "features", data: Array(width * height).fill(0) },
      {
        name: "placements",
        objects: [
          { type: "respawn", ...ARENA_RESPAWN },
          { type: "arenaGate", x: 2, y: 5, point: true },
          ...pens,
          { type: "duelArena", x: 2, y: 0, width: 12, height: 7 },
        ],
      },
    ],
  };
  const tileset = {
    tiles: [{ id: 0, properties: [{ name: "ground", value: "grass" }] }],
  };
  return loadRegion(JSON.stringify(map), JSON.stringify(tileset)).tiles;
}

/** Asks, answers and accepts both screens with no stakes, so `a` and `b` fight in a pen. */
export function startDuel(sim: Simulation, a: string, b: string) {
  sim.trade(a, b, "duel");
  sim.trade(b, a, "duel");
  sim.tick();
  for (const revision of [0, 1]) {
    sim.acceptTrade(a, revision);
    sim.acceptTrade(b, revision);
  }
}
