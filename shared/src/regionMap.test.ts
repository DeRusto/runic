import { describe, expect, it } from "vitest";
import { parseRegion, respawnTile } from "./region.ts";
import { loadRegion } from "./regionMap.ts";

const property = (name: string, value: unknown) => ({ name, value });
const TILESET = {
  tiles: [
    { id: 0, properties: [property("ground", "grass")] },
    { id: 1, properties: [property("ground", "path")] },
    {
      id: 2,
      properties: [property("prop", "tree"), property("blocks", true)],
    },
    { id: 3, properties: [property("prop", "tuft")] },
    {
      id: 4,
      properties: [property("vein", "copper"), property("blocks", true)],
    },
    { id: 5, properties: [property("ground", "water")] },
  ],
};
const at = (x: number, y: number) => ({ x: x * 16, y: y * 16 });
const respawn = { type: "respawn", ...at(0, 0) };
const wildernessBand = (name: string, x: number, y: number) => ({
  type: "wildernessBand",
  name,
  ...at(x, y),
  width: 16,
  height: 16,
});

/** A 3×2 region: path then grass, with a tree, a tuft and a vein. gids are local ids + 1. */
const mapWith = (changes: object = {}, objects: object[] = [respawn]) => ({
  width: 3,
  height: 2,
  tilewidth: 16,
  tileheight: 16,
  tilesets: [{ firstgid: 1, source: "region.tsj" }],
  layers: [
    { name: "ground", data: [2, 1, 1, 1, 1, 1] },
    { name: "features", data: [0, 3, 4, 5, 0, 0] },
    { name: "placements", objects },
  ],
  ...changes,
});
const load = (map: object, tileset: object = TILESET) =>
  loadRegion(JSON.stringify(map), JSON.stringify(tileset));
const pool = (
  active: number,
  size = { width: 32, height: 16 },
  kind = "iron",
) => ({
  type: "sitePool",
  ...at(1, 1),
  ...size,
  properties: [
    property("site", "vein"),
    property("kind", kind),
    property("active", active),
  ],
});
const fishingPool = {
  type: "sitePool",
  ...at(0, 1),
  width: 48,
  height: 16,
  properties: [
    property("site", "fishingSpot"),
    property("kind", "shore"),
    property("active", 1),
  ],
};
const spot = (x: number, y: number, name?: string) => ({
  type: "siteSpot",
  ...at(x, y),
  point: true,
  ...(name && { name }),
});
/** `base`'s layers, with the layer called `name` holding `data` instead. */
const withLayer = (name: string, data: unknown, base = mapWith()) => ({
  layers: base.layers.map((l) => (l.name === name ? { name, data } : l)),
});
/** The 3×2 region with water (gid 6) in the middle of the bottom row, unless `ground` says otherwise, and `objects` placed. */
const lake = (objects: object[], ground = [2, 1, 1, 1, 6, 1]) =>
  mapWith(withLayer("ground", ground, mapWith({}, objects)));

describe("Duel Arena placements", () => {
  const grounds = {
    type: "duelArena",
    ...at(0, 0),
    width: 80,
    height: 64,
  };
  const pen = { type: "duelPen", ...at(1, 1), width: 64, height: 48 };
  const gate = { type: "arenaGate", ...at(2, 0), point: true };
  const arena = (objects: object[], gateGround = 1) =>
    mapWith({
      width: 5,
      height: 4,
      layers: [
        { name: "ground", data: [1, 1, gateGround, ...Array(17).fill(1)] },
        { name: "features", data: Array(20).fill(0) },
        { name: "placements", objects: [respawn, ...objects] },
      ],
    });

  it("marks the grounds, pen floor and fences, and the walkable gate", () => {
    const { tiles } = load(arena([pen, gate, grounds]));
    expect(tiles[0]![2]).toMatchObject({
      duelArena: true,
      arenaGate: true,
      blocks: false,
    });
    expect(tiles[2]![2]).toMatchObject({
      duelArena: true,
      duelPen: 1,
      blocks: false,
    });
    expect(tiles[1]![1]).toMatchObject({
      duelArena: true,
      duelPen: 1,
      duelFence: true,
      blocks: true,
    });
  });

  it("refuses a pen without separate tiles for both duellists", () => {
    expect(() => load(arena([grounds, { ...pen, width: 48 }, gate]))).toThrow(
      "a duel pen needs two floor tiles",
    );
  });

  it("refuses a pen with only part of its rectangle inside the grounds", () => {
    expect(() => load(arena([{ ...grounds, width: 48 }, pen, gate]))).toThrow(
      "a duel pen is outside the Duel Arena",
    );
  });

  it("refuses Wilderness anywhere on the grounds, even when the band comes last", () => {
    expect(() =>
      load(arena([grounds, pen, gate, wildernessBand("deep", 4, 3)])),
    ).toThrow("the Duel Arena overlaps the Wilderness");
  });

  it("refuses a gate on unwalkable ground", () => {
    expect(() => load(arena([grounds, pen, gate], 6))).toThrow(
      '"arenaGate" stands on a blocking tile',
    );
  });

  it.each(["ridgeStile", "balanceBeam"])(
    "refuses a %s landing inside a duel pen",
    (name) => {
      const obstacle = { type: "obstacle", name, ...at(0, 2) };
      expect(() => load(arena([grounds, pen, gate, obstacle]))).toThrow(
        "lands inside a duel pen",
      );
    },
  );

  it("requires exactly one gate on the grounds", () => {
    expect(() => load(arena([grounds, pen]))).toThrow("exactly one arena gate");
    expect(() =>
      load(arena([grounds, pen, gate, { ...gate, ...at(3, 0) }])),
    ).toThrow("exactly one arena gate");
    expect(() =>
      load(arena([{ ...grounds, ...at(0, 1), height: 48 }, pen, gate])),
    ).toThrow("the arena gate is outside the Duel Arena");
  });
});

describe("loadRegion", () => {
  it.each([
    { pack: undefined, band: "shallow", message: "needs a pack name" },
    { pack: "west", band: "shallow", message: "needs 3 homes" },
  ])("refuses a Briarwolf home that $message", ({ pack, band, message }) => {
    const home = {
      type: "enemyHome",
      ...at(1, 1),
      properties: [property("enemy", "briarwolf"), property("pack", pack)],
    };
    expect(() =>
      load(mapWith({}, [respawn, home, wildernessBand(band, 1, 1)])),
    ).toThrow(message);
  });

  it("refuses a pack name on the home of an enemy that does not live in packs", () => {
    const home = {
      type: "enemyHome",
      ...at(1, 1),
      properties: [property("enemy", "spider"), property("pack", "west")],
    };
    expect(() =>
      load(mapWith({}, [respawn, home, wildernessBand("shallow", 1, 1)])),
    ).toThrow('"spider" does not live in packs');
  });

  it("paints Wilderness bands over existing ground and features", () => {
    const { tiles } = load(
      mapWith({}, [
        respawn,
        { ...wildernessBand("shallow", 1, 0), width: 32 },
        wildernessBand("deep", 1, 1),
      ]),
    );
    expect(tiles.map((row) => row.map((tile) => tile.wilderness))).toEqual([
      [undefined, "shallow", "shallow"],
      [undefined, "deep", undefined],
    ]);
    expect(tiles[0]![1]).toMatchObject({ prop: "tree", blocks: true });
  });

  it.each([
    [wildernessBand("middle", 2, 0), "unknown Wilderness band"],
    [{ ...wildernessBand("deep", 2, 0), width: 32 }, "on the grid"],
    [{ ...wildernessBand("deep", 2, 0), height: 8 }, "on the grid"],
    [wildernessBand("deep", 1, 0), "Wilderness bands overlap"],
  ])("refuses an invalid Wilderness band rectangle (%j)", (band, message) => {
    expect(() =>
      load(mapWith({}, [respawn, wildernessBand("shallow", 1, 0), band])),
    ).toThrow(message);
  });

  it.each([
    ["stall", "fish", "two fish stalls"],
    ["strongbox", "boneyard", "two boneyard strongboxes"],
  ])("refuses two of the same %s kind", (feature, kind, message) => {
    const tileset = {
      tiles: [
        ...TILESET.tiles,
        {
          id: 6,
          properties: [property(feature, kind), property("blocks", true)],
        },
      ],
    };
    const map = mapWith(withLayer("features", [0, 7, 0, 0, 7, 0]));
    expect(() => load(map, tileset)).toThrow(message);
  });

  it("merges ground, features and placements into one tile each", () => {
    const { tiles } = load(
      mapWith({}, [
        respawn,
        {
          type: "enemyHome",
          ...at(1, 1),
          properties: [property("enemy", "spider")],
        },
        { type: "npc", name: "marta", ...at(2, 1) },
      ]),
    );
    expect(tiles).toEqual([
      [
        { ground: "path", respawn: true, blocks: false },
        { ground: "grass", prop: "tree", blocks: true },
        { ground: "grass", prop: "tuft", blocks: false },
      ],
      [
        { ground: "grass", vein: "copper", blocks: true },
        { ground: "grass", enemy: "spider", blocks: false },
        { ground: "grass", villager: "marta", blocks: true },
      ],
    ]);
  });

  it("marks one of Jory's stops on plain ground he blocks only while there (#391)", () => {
    const { tiles } = load(
      mapWith({}, [respawn, { type: "stop", name: "pickstead", ...at(1, 1) }]),
    );
    expect(tiles[1]![1]).toEqual({
      ground: "grass",
      stop: "pickstead",
      blocks: false,
    });
  });

  it("stands a mark on its tile, where it blocks like a villager (#250)", () => {
    const { tiles } = load(
      mapWith({}, [respawn, { type: "mark", name: "drunk", ...at(1, 1) }]),
    );
    expect(tiles[1]![1]).toEqual({
      ground: "grass",
      mark: "drunk",
      blocks: true,
    });
    expect(tiles[1]![1]).toEqual(parseRegion("U")[0]![0]);
  });

  it("loads what the grid shorthand parses, so test fixtures mean the same", () => {
    const { tiles } = load(mapWith());
    expect(tiles[0]![0]).toEqual(parseRegion("R")[0]![0]);
    expect(tiles[0]![1]).toEqual(parseRegion("T")[0]![0]);
    expect(tiles[1]![0]).toEqual(parseRegion("c")[0]![0]);
    expect(respawnTile(tiles)).toEqual({ x: 0, y: 0 });
  });

  it("reads a site pool and its spots, which stay plain ground", () => {
    const { tiles, pools } = load(
      mapWith({}, [respawn, pool(1), spot(1, 1), spot(2, 1)]),
    );
    expect(pools).toEqual([
      {
        skill: "mining",
        kind: "iron",
        active: 1,
        spots: [
          { x: 1, y: 1 },
          { x: 2, y: 1 },
        ],
      },
    ]);
    expect(tiles[1]![1]).toEqual({ ground: "grass", blocks: false });
  });

  it("makes water block, and puts a fishing spot on it", () => {
    const { tiles, pools } = load(lake([respawn, fishingPool, spot(1, 1)]));
    expect(tiles[1]![1]).toEqual({ ground: "water", blocks: true });
    expect(pools[0]).toMatchObject({
      skill: "fishing",
      spots: [{ x: 1, y: 1 }],
    });
  });

  it("puts a spot inside overlapping pools in the pool its name gives", () => {
    const { pools } = load(
      mapWith({}, [
        respawn,
        pool(1),
        pool(1, undefined, "copper"),
        spot(1, 1, "copper"),
        spot(2, 1, "iron"),
      ]),
    );
    expect(pools.map(({ kind, spots }) => ({ kind, spots }))).toEqual([
      { kind: "iron", spots: [{ x: 2, y: 1 }] },
      { kind: "copper", spots: [{ x: 1, y: 1 }] },
    ]);
  });

  it("reports no pools for a map without any", () => {
    expect(load(mapWith()).pools).toEqual([]);
  });

  it.each([
    [
      "an unknown layer",
      mapWith({ layers: [...mapWith().layers, { name: "notes" }] }),
      "notes",
    ],
    [
      "a second tileset",
      mapWith({ tilesets: [{ firstgid: 1 }, { firstgid: 9 }] }),
      "one tileset",
    ],
    [
      "two layers with one name",
      mapWith({ layers: [...mapWith().layers, mapWith().layers[1]] }),
      'exactly one "features"',
    ],
    [
      "a moved tile layer",
      mapWith({
        layers: mapWith().layers.map((l) =>
          l.name === "features" ? { ...l, offsetx: 16 } : l,
        ),
      }),
      "offset",
    ],
    [
      "a moved object layer",
      mapWith({
        layers: mapWith().layers.map((l) =>
          l.name === "placements" ? { ...l, offsety: 16 } : l,
        ),
      }),
      "offset",
    ],
    [
      "a missing layer",
      mapWith({ layers: mapWith().layers.slice(1) }),
      "ground",
    ],
    ["a compressed layer", mapWith(withLayer("ground", "eJw=")), "ground"],
    ["a short layer", mapWith(withLayer("features", [0])), "features"],
    [
      "a gap in the ground",
      mapWith(withLayer("ground", [0, 1, 1, 1, 1, 1])),
      "no ground at 0,0",
    ],
    [
      "a feature on the ground layer",
      mapWith(withLayer("ground", [3, 1, 1, 1, 1, 1])),
      "no ground at 0,0",
    ],
    [
      "ground on the features layer",
      mapWith(withLayer("features", [1, 0, 0, 0, 0, 0])),
      "ground tile",
    ],
    [
      "a tile the tileset lacks",
      mapWith(withLayer("features", [99, 0, 0, 0, 0, 0])),
      "0,0",
    ],
    [
      "a flipped tile",
      mapWith(withLayer("features", [0x80000003, 0, 0, 0, 0, 0])),
      "flipped",
    ],
    ["no respawn", mapWith({}, []), "one respawn"],
    [
      "two respawns",
      mapWith({}, [respawn, { type: "respawn", ...at(1, 1) }]),
      "one respawn",
    ],
    [
      "an unknown class",
      mapWith({}, [respawn, { type: "chest", ...at(1, 1) }]),
      "chest",
    ],
    [
      "an unknown enemy",
      mapWith({}, [
        respawn,
        {
          type: "enemyHome",
          ...at(1, 1),
          properties: [property("enemy", "dragon")],
        },
      ]),
      "dragon",
    ],
    [
      "an unknown NPC",
      mapWith({}, [respawn, { type: "npc", name: "Bob", ...at(1, 1) }]),
      "Bob",
    ],
    [
      "an unknown stop of Jory's",
      mapWith({}, [respawn, { type: "stop", name: "harbour", ...at(1, 1) }]),
      "harbour",
    ],
    [
      "a second stop of the same name",
      mapWith({}, [
        respawn,
        { type: "stop", name: "pickstead", ...at(1, 1) },
        { type: "stop", name: "pickstead", ...at(2, 1) },
      ]),
      "two pickstead stops",
    ],
    [
      "Jory standing as an NPC, off his round",
      mapWith({}, [respawn, { type: "npc", name: "jory", ...at(1, 1) }]),
      "stops",
    ],
    [
      "an unknown mark",
      mapWith({}, [respawn, { type: "mark", name: "Bob", ...at(1, 1) }]),
      "Bob",
    ],
    [
      "a placement off the grid",
      mapWith({}, [respawn, { type: "respawn", x: 20, y: 16 }]),
      "off the grid",
    ],
    [
      "a placement outside the map",
      mapWith({}, [{ type: "respawn", ...at(9, 9) }]),
      "off the grid",
    ],
    [
      "a placement on a blocking tile",
      mapWith({}, [{ type: "respawn", ...at(1, 0) }]),
      "blocking",
    ],
    [
      "two placements on one tile",
      mapWith({}, [respawn, { type: "npc", name: "odo", ...at(0, 0) }]),
      "share",
    ],
    [
      "a spot outside every pool",
      mapWith({}, [
        respawn,
        pool(1, { width: 16, height: 16 }),
        spot(1, 1),
        spot(2, 1),
      ]),
      "outside every pool",
    ],
    [
      "a spot inside two pools",
      mapWith({}, [respawn, pool(1), pool(1), spot(1, 1)]),
      "inside two pools",
    ],
    [
      "a spot that names a pool it isn't inside",
      mapWith({}, [respawn, pool(1), spot(1, 1, "copper")]),
      "isn't inside a copper pool",
    ],
    [
      "a pool with fewer spots than it keeps active",
      mapWith({}, [respawn, pool(3), spot(1, 1), spot(2, 1)]),
      "fewer spots",
    ],
    [
      "a pool of an unknown site",
      mapWith({}, [
        respawn,
        {
          ...pool(1),
          properties: [
            property("site", "altar"),
            property("kind", "stone"),
            property("active", 1),
          ],
        },
        spot(1, 1),
      ]),
      "altar",
    ],
    [
      "a pool of an unknown kind",
      mapWith({}, [
        respawn,
        {
          ...pool(1),
          properties: [
            property("site", "vein"),
            property("kind", "gold"),
            property("active", 1),
          ],
        },
        spot(1, 1),
      ]),
      "gold",
    ],
    [
      "a pool of a site that never pools",
      mapWith({}, [
        respawn,
        {
          ...pool(1),
          properties: [
            property("site", "tree"),
            property("kind", "birch"),
            property("active", 1),
          ],
        },
        spot(1, 1),
      ]),
      "trees don't pool",
    ],
    [
      "a pool that keeps no site active",
      mapWith({}, [respawn, pool(0), spot(1, 1)]),
      "active",
    ],
    [
      "a fishing spot on land",
      lake([respawn, fishingPool, spot(2, 1)]),
      "a fishing spot at 2,1 must be on water",
    ],
    [
      "a fishing spot with no land beside it to fish from",
      lake([respawn, fishingPool, spot(1, 1)], [2, 1, 1, 1, 6, 6]),
      "a fishing spot at 1,1 has no walkable tile beside it",
    ],
    [
      "a vein spot on water",
      lake([respawn, { ...pool(1), ...at(0, 1), width: 48 }, spot(1, 1)]),
      "blocking",
    ],
    [
      "a spot on a blocking tile",
      mapWith({}, [
        respawn,
        { ...pool(1), ...at(0, 0), width: 48 },
        spot(1, 0),
      ]),
      "blocking",
    ],
  ])("refuses %s", (_, map, message) => {
    expect(() => load(map)).toThrow(message);
  });

  it.each([
    [
      "an unknown property",
      { tiles: [{ id: 0, properties: [property("colour", "red")] }] },
      "colour",
    ],
    [
      "an unknown ground",
      { tiles: [{ id: 0, properties: [property("ground", "lava")] }] },
      "lava",
    ],
    [
      "an unknown prop",
      { tiles: [{ id: 0, properties: [property("prop", "statue")] }] },
      "statue",
    ],
    [
      "a tile that's two kinds of thing",
      {
        tiles: [
          {
            id: 0,
            properties: [
              property("bush", "berryBush"),
              property("vein", "copper"),
            ],
          },
        ],
      },
      "more than one kind",
    ],
    [
      "a ground tile that blocks",
      {
        tiles: [
          {
            id: 0,
            properties: [property("ground", "grass"), property("blocks", true)],
          },
        ],
      },
      "can't block",
    ],
    [
      "a blocks that isn't a yes or no",
      { tiles: [{ id: 0, properties: [property("blocks", "yes")] }] },
      "blocks",
    ],
  ])("refuses a tileset with %s", (_, tileset, message) => {
    expect(() => load(mapWith(), tileset)).toThrow(message);
  });
});

describe("obstacle placements", () => {
  const beam = { type: "obstacle", name: "balanceBeam", ...at(0, 1) };
  it("loads the start of an obstacle with a clear landing", () => {
    const map = mapWith({}, [respawn, beam]);
    const { tiles } = load({
      ...map,
      ...withLayer("features", [0, 3, 4, 0, 0, 0], map),
    });
    expect(tiles[1]![0]!.obstacle).toBe("balanceBeam");
    expect(tiles[1]![2]!.blocks).toBe(false);
  });
  it("refuses a landing on a blocked tile", () => {
    const map = mapWith({}, [respawn, beam]);
    expect(() =>
      load({ ...map, ...withLayer("features", [0, 3, 4, 0, 0, 5], map) }),
    ).toThrow("balanceBeam needs a clear landing");
  });
  it("refuses an unknown obstacle", () => {
    const map = mapWith({}, [respawn, { ...beam, name: "unknown" }]);
    expect(() =>
      load({ ...map, ...withLayer("features", [0, 3, 4, 0, 0, 0], map) }),
    ).toThrow('unknown obstacle "unknown"');
  });

  it.each([
    [
      "a landing outside the map",
      [{ ...beam, ...at(1, 1) }],
      [0, 3, 4, 0, 0, 0],
      "balanceBeam needs a clear landing",
    ],
    [
      "a second obstacle with the same name",
      [beam, { ...beam, ...at(1, 1) }],
      [0, 3, 4, 0, 0, 0],
      "two balanceBeam obstacles",
    ],
    [
      "a start on a blocking tile",
      [beam],
      [0, 3, 4, 5, 0, 0],
      '"balanceBeam" stands on a blocking tile',
    ],
  ] as const)("refuses %s", (_, obstacles, features, message) => {
    const map = mapWith({}, [respawn, ...obstacles]);
    expect(() =>
      load({ ...map, ...withLayer("features", features, map) }),
    ).toThrow(message);
  });
});

describe("shortcut placements", () => {
  const stile = { type: "obstacle", name: "ridgeStile", ...at(0, 1) };
  const clear = (map: ReturnType<typeof mapWith>) => ({
    ...map,
    ...withLayer("features", [0, 3, 4, 0, 0, 0], map),
  });
  it("marks a shortcut's far end, so it can be crossed back", () => {
    const { tiles } = load(clear(mapWith({}, [respawn, stile])));
    expect(tiles[1]![0]!.obstacle).toBe("ridgeStile");
    expect(tiles[1]![2]!.obstacleEnd).toBe("ridgeStile");
  });
  it("leaves a course obstacle's landing unmarked: it is crossed one way", () => {
    const beam = { type: "obstacle", name: "balanceBeam", ...at(0, 1) };
    const { tiles } = load(clear(mapWith({}, [respawn, beam])));
    expect(tiles[1]![2]!.obstacleEnd).toBeUndefined();
  });
  it("refuses a shortcut whose far end is another obstacle's start", () => {
    const stones = { type: "obstacle", name: "steppingStones", ...at(2, 1) };
    expect(() => load(clear(mapWith({}, [respawn, stile, stones])))).toThrow(
      "ridgeStile ends on another obstacle at 2,1",
    );
  });
});

it("loads a burial mound as a blocking feature", () => {
  const tileset = {
    tiles: [
      ...TILESET.tiles,
      {
        id: 6,
        properties: [property("prop", "burialMound"), property("blocks", true)],
      },
    ],
  };
  const { tiles } = load(
    mapWith(withLayer("features", [0, 7, 0, 0, 0, 0])),
    tileset,
  );
  expect(tiles[0]![1]).toMatchObject({ prop: "burialMound", blocks: true });
});
