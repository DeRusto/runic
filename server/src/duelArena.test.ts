import { loadRegion } from "@runic/shared";
import { expect, test } from "vitest";
import { newSave } from "./playerSave.ts";
import { Simulation } from "./simulation.ts";

const gate = { x: 1, y: 2 };
const insidePen = { x: 4, y: 2 };
const aroundPen = { x: 6, y: 2 };

/** Open ground with one square pen and room to walk around all four sides. */
function arena() {
  const width = 8;
  const height = 5;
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
          { type: "respawn", x: 0, y: 2 },
          { type: "arenaGate", ...gate, point: true },
          { type: "duelPen", x: 3, y: 1, width: 3, height: 3 },
          { type: "duelArena", x: 1, y: 0, width: 6, height: 5 },
        ],
      },
    ],
  };
  const tileset = {
    tiles: [{ id: 0, properties: [{ name: "ground", value: "grass" }] }],
  };
  const { tiles } = loadRegion(JSON.stringify(map), JSON.stringify(tileset));
  return new Simulation(tiles, () => 0);
}

test("players can walk to the Arena gate and around a Duel pen, but cannot walk inside", () => {
  const sim = arena();
  sim.addPlayer("visitor");
  const walkTo = (destination: { x: number; y: number }) => {
    sim.queueWalk("visitor", destination);
    for (let tick = 0; tick < 30; tick++) sim.tick();
    return sim.saveOf("visitor");
  };

  expect(walkTo(gate)).toMatchObject(gate);
  expect(walkTo(insidePen)).toMatchObject({ x: 2, y: 2 });
  expect(walkTo(aroundPen)).toMatchObject(aroundPen);
});

test("a player saved inside a Duel pen logs in at the Arena gate with their progress", () => {
  const sim = arena();
  sim.addPlayer("returning", { ...newSave(insidePen), attackXp: 250 });
  expect(sim.saveOf("returning")).toMatchObject({ ...gate, attackXp: 250 });
});
