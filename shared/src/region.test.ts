import { readFileSync } from "node:fs";
import { describe, expect, it, test } from "vitest";
import {
  crossingFrom,
  DAMAGED_MOUND,
  ENEMIES,
  OBSTACLES,
  loadRegion,
  TREES as TREES_TABLE,
  neighbours,
  parseRegion,
  tileHash,
  tilesApart,
  isTall,
  type TileKind,
  hollowTeleportTile,
  villageTeleportTile,
} from "./index.ts";

const read = (name: string) =>
  readFileSync(new URL(`../../maps/${name}`, import.meta.url), "utf8");
const { tiles: region, pools } = loadRegion(
  read("region.tmj"),
  read("region.tsj"),
);
const blocks = (x: number, y: number) => region[y]![x]!.blocks;
const key = (x: number, y: number) => `${x},${y}`;
const wildernessAt = (x: number, y: number) => region[y]?.[x]?.wilderness;
const outsideWilderness = ([x, y]: readonly [number, number]) =>
  !wildernessAt(x, y);

/** The field painted north of the Boneyard for #302. */
const inCairns = ([x, y]: readonly [number, number]) =>
  x >= 69 && x <= 90 && y >= 3 && y <= 13;

/**
 * The fewest steps to every tile a player can walk to from (x, y): 8 ways, no cutting
 * past blocked corners (spec §4). A diagonal takes as long as a straight step.
 */
function stepsFrom(
  [startX, startY]: readonly [number, number],
  isBlocked = blocks,
) {
  const steps = new Map([[key(startX, startY), 0]]);
  const queue = [[startX, startY] as const];
  for (const [x, y] of queue) {
    for (const dx of [-1, 0, 1]) {
      for (const dy of [-1, 0, 1]) {
        const nx = x + dx;
        const ny = y + dy;
        if (steps.has(key(nx, ny)) || isBlocked(nx, ny)) continue;
        if (isBlocked(nx, y) || isBlocked(x, ny)) continue;
        steps.set(key(nx, ny), steps.get(key(x, y))! + 1);
        queue.push([nx, ny]);
      }
    }
  }
  return steps;
}

/** The kinds of tile these tests ask about. */
const IS = {
  respawn: (tile) => !!tile.respawn,
  thicket: (tile) => tile.ground === "thicket",
  berryBush: (tile) => tile.bush === "berryBush",
  dewpetalBush: (tile) => tile.bush === "dewpetalBush",
  herbBush: (tile) => tile.bush === "herbBush",
  nightbloomBush: (tile) => tile.bush === "nightbloomBush",
  emberbloomBush: (tile) => tile.bush === "emberbloomBush",
  bloodthornBush: (tile) => tile.bush === "bloodthornBush",
  brinewortBush: (tile) => tile.bush === "brinewortBush",
  fenwing: (tile) => tile.enemy === "fenwing",
  cairnWarden: (tile) => tile.enemy === "cairnWarden",
  burialMound: (tile) => tile.prop === "burialMound",
  gorger: (tile) => tile.enemy === "gorger",
  thornling: (tile) => tile.enemy === "thornling",
  spider: (tile) => tile.enemy === "spider",
  skeleton: (tile) => tile.enemy === "skeleton",
  skeletonMage: (tile) => tile.enemy === "skeletonMage",
  imp: (tile) => tile.enemy === "imp",
  tarnOx: (tile) => tile.enemy === "tarnOx",
  bristleback: (tile) => tile.enemy === "bristleback",
  cinderhorn: (tile) => tile.enemy === "cinderhorn",
  briarwolf: (tile) => tile.enemy === "briarwolf",
  outlaw: (tile) => tile.enemy === "outlaw",
  outlawArcher: (tile) => tile.enemy === "outlawArcher",
  saltback: (tile) => tile.enemy === "saltback",
  copper: (tile) => tile.vein === "copper",
  iron: (tile) => tile.vein === "iron",
  emberite: (tile) => tile.vein === "emberite",
  duskite: (tile) => tile.vein === "duskite",
  essence: (tile) => tile.vein === "essence",
  birch: (tile) => tile.tree === "birch",
  oak: (tile) => tile.tree === "oak",
  charwood: (tile) => tile.tree === "charwood",
  greypine: (tile) => tile.tree === "greypine",
  forester: (tile) => tile.villager === "bram",
  fisher: (tile) => tile.villager === "tamsin",
  shrineKeeper: (tile) => tile.villager === "shrineKeeper",
  runekeeper: (tile) => tile.villager === "hollis",
  foreman: (tile) => tile.villager === "brannoc",
  barkeep: (tile) => tile.villager === "wenna",
  eelFisher: (tile) => tile.villager === "maelis",
  water: (tile) => tile.ground === "water",
  sea: (tile) => tile.ground === "sea",
  path: (tile) => tile.ground === "path",
  moss: (tile) => tile.ground === "moss",
  furnace: (tile) => tile.station === "furnace",
  anvil: (tile) => tile.station === "anvil",
  range: (tile) => tile.station === "range",
  workbench: (tile) => tile.station === "workbench",
  altar: (tile) => tile.station === "altar",
  villageShrine: (tile) => tile.station === "villageShrine",
  cairnsShrine: (tile) => tile.station === "cairnsShrine",
  well: (tile) => tile.prop === "well",
  blacksmith: (tile) => tile.villager === "odo",
  villager: (tile) => !!tile.villager,
  mark: (tile) => !!tile.mark,
  joryStop: (tile) => !!tile.stop,
  boneyardStrongbox: (tile) => tile.strongbox === "boneyard",
  hollowStrongbox: (tile) => tile.strongbox === "hollow",
  house: (tile) => !!tile.house,
  duelArena: (tile) => !!tile.duelArena,
  duelPen: (tile) => tile.duelPen !== undefined,
  arenaGate: (tile) => !!tile.arenaGate,
  shallow: (tile) => tile.wilderness === "shallow",
  deep: (tile) => tile.wilderness === "deep",
} satisfies Record<string, (tile: TileKind) => boolean>;

function tilesOf(...kinds: (keyof typeof IS)[]) {
  return region.flatMap((row, y) =>
    row.flatMap((tile, x) =>
      kinds.some((kind) => IS[kind](tile)) ? [[x, y] as const] : [],
    ),
  );
}
const isHouse = (x: number, y: number) => !!region[y]?.[x]?.house;
/** Every spot of the pools of these kinds. */
const spotsOf = (...kinds: string[]) =>
  pools
    .filter(({ kind }) => kinds.includes(kind))
    .flatMap(({ spots }) => spots.map(({ x, y }) => [x, y] as const));

/** The tiles one legal step from a tile that may itself block, with the same corner rule (spec §4, D1). */
const tilesNextTo = ([x, y]: readonly [number, number]) =>
  [-1, 0, 1].flatMap((dx) =>
    [-1, 0, 1].flatMap((dy) =>
      (dx || dy) &&
      !blocks(x + dx, y + dy) &&
      (!dx || !dy || (!blocks(x + dx, y) && !blocks(x, y + dy)))
        ? [[x + dx, y + dy] as const]
        : [],
    ),
  );

/** The fewest steps in `from` to stand next to any spot of `kind`. */
const nearestSteps = (kind: string, from: Map<string, number>) =>
  Math.min(
    ...spotsOf(kind).flatMap((spot) =>
      tilesNextTo(spot).map(([x, y]) => from.get(key(x, y)) ?? Infinity),
    ),
  );

const key2 = ([x, y]: readonly [number, number]) => key(x, y);
const asTile = ([x, y]: readonly [number, number]) => ({ x, y });
const VEINS = ["copper", "iron", "emberite", "duskite"] as const;
const BUSHES = [
  "berryBush",
  "dewpetalBush",
  "herbBush",
  "nightbloomBush",
  "emberbloomBush",
  "bloodthornBush",
  "brinewortBush",
] as const;
const STATIONS_AND_BLACKSMITH = [
  "furnace",
  "anvil",
  "workbench",
  "blacksmith",
] as const;
const TREES = ["birch", "oak", "charwood", "greypine"] as const;

describe("the region", () => {
  const respawn = tilesOf("respawn")[0]!;
  const reachable = stepsFrom(respawn);
  /** Every tile reachable on foot or by crossing a shortcut from either end (Agility spec §3). */
  const reachableByShortcut = new Set(reachable.keys());
  for (let grew = true; grew;) {
    grew = false;
    region.forEach((row, y) =>
      row.forEach((tile, x) => {
        const crossing = crossingFrom(tile, { x, y });
        if (!crossing || !OBSTACLES[crossing.obstacle].shortcut) return;
        const { landing } = crossing;
        if (!reachableByShortcut.has(key(x, y))) return;
        if (reachableByShortcut.has(key(landing.x, landing.y))) return;
        for (const at of stepsFrom([landing.x, landing.y]).keys())
          reachableByShortcut.add(at);
        grew = true;
      }),
    );
  }
  /** A pool is open when a player can walk next to one of its spots, and a pocket's when only a shortcut leads there. */
  const isOpen = ({ spots }: (typeof pools)[number]) =>
    spots.some(({ x, y }) =>
      tilesNextTo([x, y]).some(([nx, ny]) => reachable.has(key(nx, ny))),
    );
  /** Every tile a player can walk to from the respawn tile without setting foot on ashen ground. */
  const withoutAshen = stepsFrom(
    respawn,
    (x, y) => blocks(x, y) || region[y]![x]!.ground === "ashen",
  );

  it("grows east past column 128 and keeps existing landmarks at their coordinates (#396)", () => {
    const width = region[0]!.length;
    expect(region).toHaveLength(96);
    expect(width).toBeGreaterThan(128);
    expect(region.every((row) => row.length === width)).toBe(true);
    expect(region[40]![20]!.stop).toBe("villageSquare");
    expect(region[77]![101]!.stop).toBe("pickstead");
  });

  it.each([
    ["respawn", 1],
    ["spider", 8],
    ["skeleton", 6],
    ["skeletonMage", 4],
    ["imp", 3],
    ["tarnOx", 4],
    ["bristleback", 4],
    ["cinderhorn", 3],
    ["furnace", 8],
    ["anvil", 2],
    ["range", 4],
    ["workbench", 2],
    ["altar", 4],
    ["blacksmith", 1],
    ["forester", 1],
    ["fisher", 1],
    ["villager", 10],
    ["mark", 1],
    ["joryStop", 3],
  ] as const)("has the right number of %s", (kind, count) => {
    expect(tilesOf(kind)).toHaveLength(count);
  });

  it.each([
    ["copper", "mining", 9, 18],
    ["iron", "mining", 6, 12],
    ["emberite", "mining", 5, 9],
    ["duskite", "mining", 5, 9],
    ["essence", "mining", 5, 9],
    ["berryBush", "herblaw", 12, 24],
    ["dewpetalBush", "herblaw", 5, 8],
    ["herbBush", "herblaw", 6, 12],
    ["nightbloomBush", "herblaw", 4, 8],
    ["emberbloomBush", "herblaw", 3, 8],
  ] as const)(
    "keeps %s outside the Wilderness in one open %s pool, %i active of %i spots, and none fixed",
    (kind, skill, active, spots) => {
      expect(
        pools
          .filter(
            (pool) =>
              pool.kind === kind &&
              pool.spots.every(({ x, y }) => !wildernessAt(x, y)) &&
              isOpen(pool),
          )
          .map((pool) => [pool.skill, pool.active, pool.spots.length]),
      ).toEqual([[skill, active, spots]]);
      expect(tilesOf(kind)).toEqual([]);
    },
  );

  describe("the Wilderness (#392)", () => {
    it("places reachable Briarwolf homes in three packs of three in the shallow band", () => {
      const packs = new Map<string, number>();
      for (const [x, y] of tilesOf("briarwolf")) {
        const { enemyPack, wilderness } = region[y]![x]!;
        expect(wilderness).toBe("shallow");
        expect(reachable.has(key(x, y))).toBe(true);
        expect(enemyPack).toBeTruthy();
        packs.set(enemyPack!, (packs.get(enemyPack!) ?? 0) + 1);
      }
      expect([...packs.values()]).toEqual([3, 3, 3]);
    });

    describe("the outlaws and their ruined camp (#395)", () => {
      const CAMP = { left: 10, right: 17, top: 84, bottom: 87 };
      const inCamp = ([x, y]: readonly [number, number]) =>
        x >= CAMP.left && x <= CAMP.right && y >= CAMP.top && y <= CAMP.bottom;

      it("gathers six outlaws and two archers in the deep band, all reachable and inside the camp", () => {
        const outlaws = tilesOf("outlaw");
        const archers = tilesOf("outlawArcher");
        expect([outlaws.length, archers.length]).toEqual([6, 2]);
        for (const [x, y] of [...outlaws, ...archers]) {
          expect(wildernessAt(x, y)).toBe("deep");
          expect(reachable.has(key(x, y))).toBe(true);
          expect(inCamp([x, y])).toBe(true);
          expect(region[y]![x]!.enemyPack).toBeUndefined();
        }
      });

      it("keeps the camp to ruined scenery: no villager, station, stall or bank", () => {
        const camp: TileKind[] = [];
        for (let y = CAMP.top; y <= CAMP.bottom; y++)
          for (let x = CAMP.left; x <= CAMP.right; x++)
            camp.push(region[y]![x]!);
        expect(
          camp.filter((tile) => tile.prop === "column").length,
        ).toBeGreaterThanOrEqual(5);
        expect(
          camp.filter((tile) => tile.prop === "crate" || tile.prop === "barrel")
            .length,
        ).toBeGreaterThanOrEqual(3);
        for (const tile of camp) {
          expect(tile.villager).toBeUndefined();
          expect(tile.station).toBeUndefined();
          expect(tile.stall).toBeUndefined();
          expect(tile.strongbox).toBeUndefined();
        }
      });
    });

    it.each([
      ["shallow", 71],
      ["deep", 83],
    ] as const)("paints the %s band across the south-west", (band, top) => {
      expect(tilesOf(band)).toEqual(
        Array.from({ length: 12 }, (_, dy) =>
          Array.from({ length: 32 }, (_, dx) => [2 + dx, top + dy]),
        ).flat(),
      );
    });

    it("closes the border with walkable standing stones and reaches it through the town gate", () => {
      const edge = tilesOf("shallow", "deep").filter(([x, y]) =>
        neighbours({ x, y }).some(({ x, y }) => !wildernessAt(x, y)),
      );
      expect(edge).toHaveLength(2 * 32 + 2 * (24 - 2));
      expect(
        edge.filter(
          ([x, y]) => region[y]![x]!.prop !== "standingStone" || blocks(x, y),
        ),
      ).toEqual([]);
      expect(reachable.has(key(18, 70))).toBe(true);
      expect(reachable.has(key(18, 71))).toBe(true);
      expect(reachable.has(key(19, 89))).toBe(true);
    });

    it("grows the Bloodthorn only in the deep band, in one pool of 2 active spots out of 4, all reachable", () => {
      const bloodthorn = pools.filter(({ kind }) => kind === "bloodthornBush");
      expect(
        bloodthorn.map(({ skill, active, spots }) => [
          skill,
          active,
          spots.length,
        ]),
      ).toEqual([["herblaw", 2, 4]]);
      const spots = spotsOf("bloodthornBush");
      expect(spots.filter(([x, y]) => wildernessAt(x, y) !== "deep")).toEqual(
        [],
      );
      const spotKeys = new Set(spots.map(key2));
      const approaches = stepsFrom(
        respawn,
        (x, y) => blocks(x, y) || spotKeys.has(key(x, y)),
      );
      expect(
        spots.filter(
          (tile) =>
            !tilesNextTo(tile).some((side) => approaches.has(key2(side))),
        ),
      ).toEqual([]);
    });

    it.each([
      ["shallow", "emberite", "charwood"],
      ["deep", "duskite", "greypine"],
    ] as const)(
      "packs accessible %s-band veins and trees into the Wilderness",
      (band, vein, tree) => {
        const within = ([x, y]: readonly [number, number]) =>
          wildernessAt(x, y) === band;
        const veins = pools.filter(
          ({ kind, spots }) =>
            kind === vein &&
            spots.every(({ x, y }) => wildernessAt(x, y) === band),
        );
        expect(
          veins.map(({ skill, active, spots }) => [
            skill,
            active,
            spots.length,
          ]),
        ).toEqual([["mining", 8, 12]]);
        const trees = tilesOf(tree).filter(within);
        expect(trees).toHaveLength(10);

        const spots = spotsOf(vein).filter(within);
        const spotKeys = new Set(spots.map(key2));
        const approaches = stepsFrom(
          respawn,
          (x, y) => blocks(x, y) || spotKeys.has(key(x, y)),
        );
        expect(
          [...trees, ...spots].filter(
            (tile) =>
              !tilesNextTo(tile).some(
                (side) => within(side) && approaches.has(key2(side)),
              ),
          ),
        ).toEqual([]);
      },
    );
  });

  describe("the Duel Arena (#475)", () => {
    it("places four fenced pens on the grounds between the Wilderness and the Grimfells", () => {
      const grounds = tilesOf("duelArena");
      expect(grounds.length).toBeGreaterThan(0);
      expect(grounds.every(outsideWilderness)).toBe(true);
      expect(grounds.every(([x]) => x > 33 && x < 95)).toBe(true);

      const floorByPen = new Map<number, (readonly [number, number])[]>();
      for (const [x, y] of tilesOf("duelPen")) {
        const { duelPen, duelFence, duelArena } = region[y]![x]!;
        expect(duelArena).toBe(true);
        expect(blocks(x, y)).toBe(!!duelFence);
        const floor = floorByPen.get(duelPen!) ?? [];
        if (!duelFence) floor.push([x, y]);
        floorByPen.set(duelPen!, floor);
      }
      expect(floorByPen.size).toBe(4);
      for (const floor of floorByPen.values()) {
        expect(floor.length).toBeGreaterThan(1);
        expect(stepsFrom(floor[0]!).size).toBe(floor.length);
      }
    });

    it("lets a player walk from the village to the Arena gate without entering the Wilderness", () => {
      const gates = tilesOf("arenaGate");
      expect(gates).toHaveLength(1);
      const [gateX, gateY] = gates[0]!;
      expect(region[gateY]![gateX]).toMatchObject({
        duelArena: true,
        blocks: false,
      });
      const occupied = new Set(
        pools.flatMap(({ spots }) => spots.map(({ x, y }) => key(x, y))),
      );
      const withoutWilderness = stepsFrom(
        respawn,
        (x, y) =>
          region[y]?.[x]?.blocks !== false ||
          !!wildernessAt(x, y) ||
          occupied.has(key(x, y)),
      );
      expect(withoutWilderness.has(key(gateX, gateY))).toBe(true);
      for (const [x, y] of tilesOf("duelArena")) {
        if (blocks(x, y)) continue;
        expect(withoutWilderness.has(key(x, y))).toBe(!region[y]![x]!.duelPen);
      }
    });
  });

  describe("the Grimfells (#386)", () => {
    /** The painted hills: about 32×24 tiles in the south-east corner of the south third. */
    const GRIMFELLS = { left: 95, right: 126, top: 71, bottom: 94 };
    const inGrimfells = ([x, y]: readonly [number, number]) =>
      x >= GRIMFELLS.left &&
      x <= GRIMFELLS.right &&
      y >= GRIMFELLS.top &&
      y <= GRIMFELLS.bottom;
    /** Any pool's spot may hold a vein or bush that blocks, so the walk can't count on crossing one. */
    const poolSpots = new Set(
      pools.flatMap(({ spots }) => spots.map(({ x, y }) => key(x, y))),
    );
    const withoutWilderness = stepsFrom(
      respawn,
      (x, y) =>
        blocks(x, y) || !!wildernessAt(x, y) || poolSpots.has(key(x, y)),
    );

    it("keeps every Duskite vein spot on the hills, in one pool of Mining 30 veins", () => {
      expect(
        spotsOf("duskite")
          .filter(outsideWilderness)
          .filter((spot) => !inGrimfells(spot)),
      ).toEqual([]);
      expect(
        pools
          .filter(
            (pool) =>
              pool.kind === "duskite" &&
              pool.spots.every(({ x, y }) => inGrimfells([x, y])),
          )
          .map((p) => p.skill),
      ).toEqual(["mining"]);
    });

    it("lets a player walk from the respawn tile next to every Duskite vein spot without entering the Wilderness", () => {
      expect(
        spotsOf("duskite")
          .filter(inGrimfells)
          .filter(
            (spot) =>
              !tilesNextTo(spot).some(([x, y]) =>
                withoutWilderness.has(key(x, y)),
              ),
          ),
      ).toEqual([]);
    });

    it("reaches the hills' far corner on foot from the respawn tile", () => {
      expect(withoutWilderness.has(key(GRIMFELLS.right - 1, 93))).toBe(true);
    });

    describe("Pickstead (#389)", () => {
      /** Pickstead's room: the clear ground at x 97–108, y 72–79. */
      const inPickstead = ([x, y]: readonly [number, number]) =>
        x >= 97 && x <= 108 && y >= 72 && y <= 79;
      const stands = ["furnace", "anvil", "foreman", "barkeep"] as const;

      it.each(stands)("has its %s inside the room", (kind) => {
        // The furnace is drawn on a 2×2 footprint; every other kind is one tile.
        expect(tilesOf(kind).filter(inPickstead)).toHaveLength(
          kind === "furnace" ? 4 : 1,
        );
      });

      it("builds Wenna's stall as a counter of barrels and a crate on the tiles in front of her", () => {
        const [wx, wy] = tilesOf("barkeep")[0]!;
        expect([105, 106, 107].map((x) => region[wy + 1]![x]!.prop)).toEqual([
          "barrel",
          "crate",
          "barrel",
        ]);
        expect(wx).toBe(106);
      });

      it("lets a player walk from the respawn tile next to the furnace, the anvil, Brannoc and Wenna without entering the Wilderness", () => {
        expect(
          tilesOf(...stands)
            .filter(inPickstead)
            .filter(
              (tile) =>
                !tilesNextTo(tile).some(([x, y]) =>
                  withoutWilderness.has(key(x, y)),
                ),
            ),
        ).toEqual([]);
      });
    });

    it("stands every Greypine tree on the hills, at least five of them", () => {
      const safeTrees = tilesOf("greypine").filter(outsideWilderness);
      expect(safeTrees.length).toBeGreaterThanOrEqual(5);
      expect(safeTrees.filter((tree) => !inGrimfells(tree))).toEqual([]);
    });

    it("lets a player walk from the respawn tile next to every Greypine tree without entering the Wilderness", () => {
      expect(
        tilesOf("greypine")
          .filter(inGrimfells)
          .filter(
            (tree) =>
              !tilesNextTo(tree).some(([x, y]) =>
                withoutWilderness.has(key(x, y)),
              ),
          ),
      ).toEqual([]);
    });

    it("looks like hills: thicket slopes and bare scree, with rock outcrops", () => {
      const tiles = region
        .slice(GRIMFELLS.top, GRIMFELLS.bottom + 1)
        .flatMap((row) => row.slice(GRIMFELLS.left, GRIMFELLS.right + 1));
      expect(tiles).toHaveLength(32 * 24);
      const share = (match: (tile: TileKind) => boolean) =>
        tiles.filter(match).length / tiles.length;
      expect(share((tile) => tile.ground === "thicket")).toBeGreaterThan(0.3);
      expect(share((tile) => tile.ground === "ashen")).toBeGreaterThan(0.15);
      expect(share((tile) => tile.prop === "rock")).toBeGreaterThan(0.03);
    });
  });

  it("puts one small pool in each pocket a shortcut opens", () => {
    expect(
      pools
        .filter((pool) => !isOpen(pool))
        .map((pool) => [pool.kind, pool.active, pool.spots.length]),
    ).toEqual([
      ["essence", 2, 3],
      ["nightbloomBush", 1, 3],
      ["emberbloomBush", 1, 2],
    ]);
  });

  it("has an outer ring of blocks", () => {
    const east = region[0]!.length - 1;
    const south = region.length - 1;
    for (let x = 0; x <= east; x++) {
      expect([blocks(x, 0), blocks(x, south)]).toEqual([true, true]);
    }
    for (let y = 0; y <= south; y++) {
      expect([blocks(0, y), blocks(east, y)]).toEqual([true, true]);
    }
  });

  it("lets a player walk from the respawn tile to every enemy home", () => {
    expect(
      tilesOf("spider", "skeleton").filter(
        ([x, y]) => !reachable.has(key(x, y)),
      ),
    ).toEqual([]);
  });

  it("lets a player walk, or cross a shortcut, next to every spot, station and villager", () => {
    expect(
      [
        ...tilesOf(
          ...STATIONS_AND_BLACKSMITH,
          "range",
          "villager",
          "mark",
          ...TREES,
        ),
        ...spotsOf(...VEINS, "essence", ...BUSHES, "shore"),
      ].filter(
        (tile) =>
          !tilesNextTo(tile).some(([x, y]) =>
            reachableByShortcut.has(key(x, y)),
          ),
      ),
    ).toEqual([]);
    // A walk to a station ends next to any of its tiles, so the altar's walled-in obelisk tile is fine.
    expect(
      tilesOf("altar").some((tile) =>
        tilesNextTo(tile).some(([x, y]) => reachable.has(key(x, y))),
      ),
    ).toBe(true);
  });

  describe("houses", () => {
    const seen = new Set<string>();
    const houses = tilesOf("house").flatMap(([x, y]) => {
      if (seen.has(key(x, y))) return [];
      const tiles: [number, number][] = [[x, y]];
      seen.add(key(x, y));
      for (const [tx, ty] of tiles) {
        for (const [nx, ny] of [
          [tx + 1, ty],
          [tx - 1, ty],
          [tx, ty + 1],
          [tx, ty - 1],
        ] as const) {
          if (!isHouse(nx, ny) || seen.has(key(nx, ny))) continue;
          seen.add(key(nx, ny));
          tiles.push([nx, ny]);
        }
      }
      return [tiles];
    });

    it("are rectangles 2 tiles deep, as houseParts draws them", () => {
      expect(houses.length).toBeGreaterThan(0);
      for (const tiles of houses) {
        const xs = new Set(tiles.map(([x]) => x)).size;
        const ys = new Set(tiles.map(([, y]) => y)).size;
        expect(tiles).toHaveLength(xs * ys);
        expect(Math.min(xs, ys)).toBe(2);
      }
    });

    it("each have one door, off the corners, that a player can walk up to", () => {
      for (const tiles of houses) {
        const doors = tiles.filter(([x, y]) => region[y]![x]!.house === "door");
        expect(doors).toHaveLength(1);
        const [x, y] = doors[0]!;
        const outside = [
          [x + 1, y],
          [x - 1, y],
          [x, y + 1],
          [x, y - 1],
        ].filter(([nx, ny]) => !isHouse(nx!, ny!));
        expect(outside).toHaveLength(1);
        expect(reachable.has(key(outside[0]![0]!, outside[0]![1]!))).toBe(true);
      }
    });
  });

  it("keeps every Skeleton's reach off everything a player must be safe at", () => {
    const tooNear = (safe: (readonly [number, number])[], reach: number) =>
      tilesOf("skeleton").flatMap((home) =>
        safe.filter((tile) => tilesApart(asTile(home), asTile(tile)) <= reach),
      );
    expect(
      tooNear(
        [
          ...tilesOf(
            "respawn",
            "thicket",
            "forester",
            "birch",
            ...STATIONS_AND_BLACKSMITH,
          ),
          ...spotsOf(...VEINS),
        ],
        10,
      ),
    ).toEqual([]);
    expect(tooNear(tilesOf("spider"), 15)).toEqual([]);
  });

  it("grows every bush spot in the Thicket, with no two side by side, so bushes never wall one another in", () => {
    const spots = spotsOf(...BUSHES);
    expect(spots.filter(([x, y]) => !IS.thicket(region[y]![x]!))).toEqual([]);
    expect(
      spots.filter((spot, i) =>
        spots.some(
          (other, j) => i !== j && tilesApart(asTile(spot), asTile(other)) < 2,
        ),
      ),
    ).toEqual([]);
  });

  it("puts the nearest berry spot nearer the village than the nearest herb spot", () => {
    expect(nearestSteps("berryBush", reachable)).toBeLessThan(
      nearestSteps("herbBush", reachable),
    );
  });

  it("puts the potion plants deeper into the Thicket by their pick gate (#222)", () => {
    const nearest = (kind: string) => nearestSteps(kind, reachable);
    expect(nearest("berryBush")).toBeLessThan(nearest("dewpetalBush"));
    expect(nearest("dewpetalBush")).toBeLessThan(nearest("nightbloomBush"));
    expect(nearest("nightbloomBush")).toBeLessThan(nearest("emberbloomBush"));
  });

  it("paints the Lake in the north-west, and makes every water tile at its bank a spot of one fishing pool, 3 active", () => {
    const water = tilesOf("water");
    expect(water.length).toBeGreaterThan(0);
    for (const [x, y] of water) {
      expect([x >= 5 && x <= 27, y >= 2 && y <= 12]).toEqual([true, true]);
    }
    const bank = water.filter((tile) => tilesNextTo(tile).length > 0);
    expect(
      pools
        .filter((pool) => pool.skill === "fishing" && pool.kind === "shore")
        .map((pool) => [pool.kind, pool.active]),
    ).toEqual([["shore", 3]]);
    expect(spotsOf("shore").map(key2).sort()).toEqual(bank.map(key2).sort());
  });

  describe("the Saltfen (#396)", () => {
    const sea = tilesOf("sea");
    const inSaltfen = ([x]: readonly [number, number]) => x >= 128;

    it("paints the sea only east of column 127, and it blocks walking", () => {
      expect(sea.length).toBeGreaterThan(0);
      expect(sea.every(inSaltfen)).toBe(true);
      expect(sea.every(([x, y]) => blocks(x, y))).toBe(true);
    });

    it("makes every sea bank tile a spot of one sea pool, 6 active", () => {
      const bank = sea.filter(
        ([x, y]) =>
          x < 159 && y > 0 && y < 95 && tilesNextTo([x, y]).length > 0,
      );
      expect(bank.length).toBeGreaterThan(6);
      expect(
        pools.filter((pool) => pool.kind === "sea").map((pool) => pool.active),
      ).toEqual([6]);
      expect(spotsOf("sea").map(key2).sort()).toEqual(bank.map(key2).sort());
    });

    it("reaches every sea spot's bank through the existing south gate without entering the Wilderness", () => {
      const banks = spotsOf("sea").map(tilesNextTo);
      const dryRoute = stepsFrom(
        respawn,
        (x, y) => blocks(x, y) || !!wildernessAt(x, y),
      );
      expect(
        banks.every((bank) => bank.some((tile) => dryRoute.has(key2(tile)))),
      ).toBe(true);

      const gateShut = stepsFrom(
        respawn,
        (x, y) => blocks(x, y) || (y === 63 && (x === 18 || x === 19)),
      );
      expect(banks.flat().some((tile) => gateShut.has(key2(tile)))).toBe(false);
    });

    it("places Saltbacks on dry Saltfen tiles reachable without the Wilderness (#398)", () => {
      const homes = tilesOf("saltback");
      expect(homes).toHaveLength(3);
      const safeRoute = stepsFrom(
        respawn,
        (x, y) => blocks(x, y) || !!wildernessAt(x, y),
      );
      for (const [x, y] of homes) {
        expect(x).toBeGreaterThanOrEqual(128);
        expect(y).toBeGreaterThanOrEqual(52);
        expect(y).toBeLessThanOrEqual(83);
        expect(region[y]![x]!.ground).not.toBe("sea");
        expect(safeRoute.has(key(x, y))).toBe(true);
      }
    });

    it("grows the Brinewort only in the marsh, in one pool of 3 active spots out of 6, all reachable without the Wilderness (#397)", () => {
      const brinewort = pools.filter(({ kind }) => kind === "brinewortBush");
      expect(
        brinewort.map(({ skill, active, spots }) => [
          skill,
          active,
          spots.length,
        ]),
      ).toEqual([["herblaw", 3, 6]]);
      const spots = spotsOf("brinewortBush");
      expect(spots.every(inSaltfen)).toBe(true);
      const spotKeys = new Set(spots.map(key2));
      const approaches = stepsFrom(
        respawn,
        (x, y) =>
          blocks(x, y) || !!wildernessAt(x, y) || spotKeys.has(key(x, y)),
      );
      expect(
        spots.filter(
          (tile) =>
            !tilesNextTo(tile).some((side) => approaches.has(key2(side))),
        ),
      ).toEqual([]);
    });

    it("holds about 32×32 tiles of marsh, level with or north of the Grimfells", () => {
      const land = region.flatMap((row, y) =>
        row.flatMap((tile, x) =>
          x >= 128 && !tile.blocks ? [[x, y] as const] : [],
        ),
      );
      const ys = land.map(([, y]) => y);
      const height = Math.max(...ys) - Math.min(...ys) + 1;
      expect(height).toBeGreaterThanOrEqual(28);
      expect(height).toBeLessThanOrEqual(36);
      expect(Math.max(...ys)).toBeLessThan(95);
      expect(Math.min(...ys)).toBeLessThan(71);
    });
  });

  it("homes four Fenwings on walkable Lake shore beside the Tarn Oxen", () => {
    const homes = tilesOf("fenwing");
    const water = tilesOf("water").map(asTile);
    const oxen = tilesOf("tarnOx").map(asTile);
    expect(homes).toHaveLength(4);
    for (const [x, y] of homes) {
      expect(region[y]![x]).toMatchObject({ ground: "grass", blocks: false });
      expect(reachable.has(key(x, y))).toBe(true);
      expect(water.some((tile) => tilesApart(tile, { x, y }) === 1)).toBe(true);
      expect(oxen.some((tile) => tilesApart(tile, { x, y }) <= 3)).toBe(true);
    }
  });

  it("stands the Fisher on the bank where a path reaches the shore", () => {
    const fisher = asTile(tilesOf("fisher")[0]!);
    const near = (kind: keyof typeof IS) =>
      tilesOf(kind).some((tile) => tilesApart(asTile(tile), fisher) <= 1);
    expect([near("water"), near("path")]).toEqual([true, true]);
  });

  it("puts the nearest fishing spot 30 to 35 steps from the respawn tile", () => {
    const nearest = nearestSteps("shore", reachable);
    expect([nearest >= 30, nearest <= 35]).toEqual([true, true]);
  });

  it.each([
    ["birch", 1],
    ["oak", 10],
    ["charwood", 20],
    ["greypine", 30],
  ] as const)("places fixed %s trees, Woodcutting %i", (kind, level) => {
    expect(tilesOf(kind).length).toBeGreaterThanOrEqual(3);
    expect(pools.filter((pool) => pool.kind === kind)).toEqual([]);
    expect(TREES_TABLE[kind].level).toBe(level);
  });

  it("puts Birch beside the Forester, Oak in the east field and the Charwood outside the Wilderness in the Boneyard", () => {
    const forester = asTile(tilesOf("forester")[0]!);
    const thicketNear = (x: number, y: number) =>
      tilesOf("thicket").some(
        (tile) => tilesApart(asTile(tile), { x, y }) <= 1,
      );
    expect(thicketNear(forester.x, forester.y)).toBe(true);
    for (const [x, y] of tilesOf("birch")) {
      expect(thicketNear(x, y)).toBe(true);
      expect(tilesApart({ x, y }, forester)).toBeLessThanOrEqual(8);
    }
    for (const [x, y] of tilesOf("oak")) {
      expect([x >= 64, y <= 28]).toEqual([true, true]);
    }
    for (const [x, y] of tilesOf("charwood").filter(outsideWilderness))
      expect(region[y]![x]!.ground).toBe("ashen");
  });

  it("reaches Charwood outside the Wilderness only through the Boneyard", () => {
    expect(
      tilesOf("charwood")
        .filter(outsideWilderness)
        .filter((tree) =>
          tilesNextTo(tree).some(([x, y]) => withoutAshen.has(key(x, y))),
        ),
    ).toEqual([]);
  });

  it("reaches Emberite outside the Wilderness only through the Boneyard", () => {
    expect(
      spotsOf("emberite")
        .filter(outsideWilderness)
        .filter((spot) =>
          [spot, ...tilesNextTo(spot)].some(([x, y]) =>
            withoutAshen.has(key(x, y)),
          ),
        ),
    ).toEqual([]);
  });

  it("puts the nearest Copper spot nearer the Smithy than the nearest Iron spot, and that nearer than the nearest Emberite spot", () => {
    const fromSmithy = stepsFrom(tilesNextTo(tilesOf("furnace")[0]!)[0]!);
    const nearest = (kind: (typeof VEINS)[number]) =>
      nearestSteps(kind, fromSmithy);
    expect(nearest("copper")).toBeLessThan(nearest("iron"));
    expect(nearest("iron")).toBeLessThan(nearest("emberite"));
  });

  it.each([
    ["marta", 11, 41],
    ["aldous", 26, 41],
  ] as const)("stands %s at %i,%i", (villager, x, y) => {
    expect(region[y]![x]!.villager).toBe(villager);
  });

  it("stands the drunk outside the inn, beside its door (#250)", () => {
    expect(region[44]![12]!.mark).toBe("drunk");
    expect(region[45]![10]!.house).toBe("door");
    expect(region[45]![12]!.station).toBe("range");
  });

  it("puts Jory's first stop in the village square, on its cobbles (#251, #391)", () => {
    expect(region[40]![20]).toMatchObject({
      stop: "villageSquare",
      ground: "cobble",
      blocks: false,
    });
  });

  it("puts Jory's second stop inside Pickstead, on its cobbles (#391)", () => {
    expect(region[77]![101]).toMatchObject({
      stop: "pickstead",
      ground: "cobble",
      blocks: false,
    });
  });

  describe("Brackwater (#399)", () => {
    const inBrackwater = ([x, y]: readonly [number, number]) =>
      x >= 143 && x <= 151 && y >= 62 && y <= 69;

    it("has a two-tile range, Maelis and Jory's third stop, with no bank or store", () => {
      expect(tilesOf("range").filter(inBrackwater)).toEqual([
        [144, 68],
        [145, 68],
      ]);
      expect(tilesOf("villager").filter(inBrackwater)).toEqual(
        tilesOf("eelFisher"),
      );
      expect(tilesOf("eelFisher").filter(inBrackwater)).toHaveLength(1);
      expect(tilesOf("joryStop").filter(inBrackwater)).toEqual([[145, 65]]);
      expect(region[65]![145]).toMatchObject({
        stop: "brackwater",
        blocks: false,
      });
    });

    it("reaches its range, Maelis and Jory through the south gate without entering the Wilderness", () => {
      const dryRoute = stepsFrom(
        respawn,
        (x, y) => blocks(x, y) || !!wildernessAt(x, y),
      );
      const gateShut = stepsFrom(
        respawn,
        (x, y) => blocks(x, y) || (y === 63 && (x === 18 || x === 19)),
      );
      for (const tile of tilesOf("range", "eelFisher", "joryStop").filter(
        inBrackwater,
      )) {
        const beside = tilesNextTo(tile);
        expect(beside.some((at) => dryRoute.has(key2(at)))).toBe(true);
        expect(beside.some((at) => gateShut.has(key2(at)))).toBe(false);
      }
    });
  });

  it("lets a player walk beside all of Jory's stops from the respawn (#399)", () => {
    for (const stop of tilesOf("joryStop"))
      expect(tilesNextTo(stop).some(([x, y]) => reachable.has(key(x, y)))).toBe(
        true,
      );
  });

  it("stands the furnace, anvil and Blacksmith at the crossroads' north-east corner", () => {
    for (const [x, y] of tilesOf(...STATIONS_AND_BLACKSMITH).filter(
      ([x]) => x < 60,
    )) {
      expect(x).toBeGreaterThanOrEqual(36);
      expect(x).toBeLessThanOrEqual(40);
      expect(y).toBeGreaterThanOrEqual(37);
      expect(y).toBeLessThanOrEqual(40);
    }
  });

  it("draws the furnace on a 2×2 footprint", () => {
    const [[x, y]] = tilesOf("furnace") as [[number, number]];
    expect(tilesOf("furnace").filter(([fx]) => fx < 60)).toEqual([
      [x, y],
      [x + 1, y],
      [x, y + 1],
      [x + 1, y + 1],
    ]);
  });

  it("stands the range outside the inn, the town's south-west building, east of its door (#221)", () => {
    expect(region[45]![10]!.house).toBe("door");
    expect(tilesOf("range").filter(([x]) => x < 128)).toEqual([
      [12, 45],
      [13, 45],
    ]);
  });

  it("stands the workbench beside the anvil, two tiles wide for its grindstone (#226)", () => {
    const [[x, y]] = tilesOf("furnace") as [[number, number]];
    expect(tilesOf("workbench")).toEqual([
      [x + 3, y + 1],
      [x + 4, y + 1],
    ]);
  });

  it("hides none of the smithy from the default camera, which looks north-west", () => {
    const isTall = (tile: TileKind) =>
      !!tile.house ||
      tile.station !== undefined ||
      ["tree", "well", "lamp"].includes(tile.prop ?? "");
    const stations = new Set(
      tilesOf(...STATIONS_AND_BLACKSMITH).map(([x, y]) => key(x, y)),
    );
    for (const [x, y] of tilesOf(...STATIONS_AND_BLACKSMITH)) {
      for (let dx = 0; dx <= 4; dx++) {
        for (let dy = 0; dy <= 4; dy++) {
          if (stations.has(key(x + dx, y + dy))) continue;
          if (dx || dy) expect(isTall(region[y + dy]![x + dx]!)).toBe(false);
        }
      }
    }
  });

  it("leaves the old smithy at (18–22, 37) as grass", () => {
    for (let x = 18; x <= 22; x++) {
      expect(region[37]![x]).toEqual({ ground: "grass", blocks: false });
    }
  });

  it("stands the rune altar in Runestone Hollow, its slab with the ring stone's tile north and an obelisk's either side", () => {
    const [x, y] = tilesOf("altar")[2]!;
    expect(tilesOf("altar")).toEqual([
      [x, y - 1],
      [x - 1, y],
      [x, y],
      [x + 1, y],
    ]);
    expect(region[y]![x]!.ground).toBe("moss");
    // The walk is the gate: no way to the slab keeps off the Boneyard's ashen ground, and it's a long one.
    const ring = neighbours({ x, y });
    expect(ring.some(({ x: nx, y: ny }) => withoutAshen.has(key(nx, ny)))).toBe(
      false,
    );
    const nearest = Math.min(
      ...ring.map(({ x: nx, y: ny }) => reachable.get(key(nx, ny)) ?? Infinity),
    );
    expect(nearest).toBeGreaterThan(55);
  });

  it("lets a player into Runestone Hollow only through the Boneyard, by the gap behind the Emberite pocket", () => {
    const moss = tilesOf("moss")
      .filter(outsideWilderness)
      .filter((tile) => !inCairns(tile));
    expect(moss.length).toBeGreaterThan(0);
    expect(moss.filter(([x, y]) => withoutAshen.has(key(x, y)))).toEqual([]);
    // Every walkable way out of the Hollow is the one gap tile in the old east border.
    const ways = moss.filter(
      ([x, y]) =>
        !blocks(x, y) &&
        tilesNextTo([x, y]).some(([nx, ny]) => !IS.moss(region[ny]![nx]!)),
    );
    expect(ways).toEqual([[95, 42]]);
  });

  // Spec §5's reach: home + wander + notice + leash.
  const reachOf = ([x, y]: readonly [number, number]) => {
    const {
      wanderTiles,
      noticeTiles = 0,
      leashTiles,
    } = ENEMIES[region[y]![x]!.enemy!];
    return wanderTiles + noticeTiles + leashTiles;
  };

  it("homes Runestone Hollow's Skeleton Mages and Imps on its moss, their reach off the Emberite pocket and the gap", () => {
    const hollow = tilesOf("skeletonMage", "imp");
    expect(hollow.filter(([x, y]) => !IS.moss(region[y]![x]!))).toEqual([]);
    expect(hollow.filter(([x, y]) => !reachable.has(key(x, y)))).toEqual([]);
    const safe = [
      ...spotsOf("emberite").filter(outsideWilderness),
      [95, 42] as const,
    ];
    expect(
      hollow.flatMap((home) =>
        safe.filter(
          (tile) => tilesApart(asTile(home), asTile(tile)) <= reachOf(home),
        ),
      ),
    ).toEqual([]);
  });

  it("stands Hollis just inside Runestone Hollow, out of every Mage's and Imp's reach", () => {
    const [hollis] = tilesOf("runekeeper");
    expect(hollis).toEqual([97, 42]);
    expect(IS.moss(region[42]![97]!)).toBe(true);
    for (const home of tilesOf("skeletonMage", "imp"))
      expect(tilesApart(asTile(home), asTile(hollis!))).toBeGreaterThan(
        reachOf(home),
      );
  });

  it("puts every essence rock spot on Runestone Hollow's moss", () => {
    expect(
      spotsOf("essence").filter(([x, y]) => !IS.moss(region[y]![x]!)),
    ).toEqual([]);
  });

  it.each([
    ["the Boneyard strongbox", "boneyardStrongbox", "ashen", ["skeleton"]],
    [
      "the Runestone Hollow strongbox",
      "hollowStrongbox",
      "moss",
      ["skeletonMage", "imp"],
    ],
  ] as const)(
    "stands %s alone on its zone's ground, reached only across the Boneyard and within an enemy's reach (#253)",
    (_, kind, ground, enemies) => {
      const boxes = tilesOf(kind);
      expect(boxes).toHaveLength(1);
      const [box] = boxes as [readonly [number, number]];
      expect(region[box[1]]![box[0]]!.ground).toBe(ground);
      const beside = tilesNextTo(box);
      expect(beside.some(([x, y]) => reachable.has(key(x, y)))).toBe(true);
      expect(beside.some(([x, y]) => withoutAshen.has(key(x, y)))).toBe(false);
      expect(
        tilesOf(...enemies).some(
          (home) => tilesApart(asTile(home), asTile(box)) <= reachOf(home),
        ),
      ).toBe(true);
    },
  );

  it("leaves the old stone circle on the Boneyard's far side as bare ground ringed by its rocks", () => {
    const ring = neighbours({ x: 86, y: 44 });
    expect(region[44]![86]).toEqual({ ground: "ashen", blocks: false });
    expect(
      ring.filter(({ x, y }) => region[y]![x]!.prop === "rock"),
    ).toHaveLength(7);
  });

  it("runs the town's south road through an open gateway in the south wall, the only way into the south third (#386)", () => {
    expect([region[63]![18]!.prop, region[63]![19]!.prop]).toEqual([
      undefined,
      undefined,
    ]);
    expect([blocks(18, 63), blocks(19, 63)]).toEqual([false, false]);
    expect([IS.path(region[63]![18]!), IS.path(region[63]![19]!)]).toEqual([
      true,
      true,
    ]);
    for (let y = 57; y <= 65; y++)
      expect([IS.path(region[y]![18]!), IS.path(region[y]![19]!)]).toEqual([
        true,
        true,
      ]);
    expect(reachable.has(key(18, 64))).toBe(true);
    expect(reachable.has(key(18, 65))).toBe(true);
    // Shut the gateway and nothing south of the wall is reachable.
    const shut = stepsFrom(
      respawn,
      (x, y) => blocks(x, y) || (y === 63 && (x === 18 || x === 19)),
    );
    expect([...shut.keys()].filter((k) => +k.split(",")[1]! > 63)).toEqual([]);
  });
});

it("homes four Thornlings on walkable grass in the middle field", () => {
  const homes = tilesOf("thornling");
  expect(homes).toHaveLength(4);
  for (const [x, y] of homes) {
    expect(x).toBeGreaterThanOrEqual(37);
    expect(x).toBeLessThanOrEqual(61);
    expect(y).toBeGreaterThanOrEqual(30);
    expect(y).toBeLessThanOrEqual(57);
    expect(region[y]![x]).toMatchObject({ ground: "grass", blocks: false });
  }
});

it("homes three Gorgers on walkable grass in the middle field", () => {
  const homes = tilesOf("gorger");
  expect(homes).toHaveLength(3);
  for (const [x, y] of homes) {
    expect(x).toBeGreaterThanOrEqual(37);
    expect(x).toBeLessThanOrEqual(61);
    expect(y).toBeGreaterThanOrEqual(30);
    expect(y).toBeLessThanOrEqual(57);
    expect(region[y]![x]).toMatchObject({ ground: "grass", blocks: false });
  }
});

describe("parseRegion", () => {
  it("gives each tile its kind, indexed by y then x", () => {
    const tiles = parseRegion("T.\nb=");
    expect(tiles[0]![0]).toMatchObject({
      ground: "grass",
      prop: "tree",
      blocks: true,
    });
    expect(tiles[0]![1]).toMatchObject({ ground: "grass", blocks: false });
    expect(tiles[1]![0]).toMatchObject({
      ground: "thicket",
      bush: "berryBush",
      blocks: true,
    });
    expect(tiles[1]![0]).not.toHaveProperty("prop");
    expect(tiles[1]![1]).toMatchObject({ ground: "path", blocks: false });
  });

  it.each([
    ["a", { ground: "ashen", blocks: false }],
    ["A", { ground: "ashen", prop: "tree", blocks: true }],
    ["K", { ground: "ashen", enemy: "skeleton", blocks: false }],
    ["c", { ground: "grass", vein: "copper", blocks: true }],
    ["i", { ground: "grass", vein: "iron", blocks: true }],
    ["e", { ground: "ashen", vein: "emberite", blocks: true }],
    ["F", { ground: "grass", station: "furnace", blocks: true }],
    ["N", { ground: "grass", station: "anvil", blocks: true }],
    ["G", { ground: "grass", station: "range", blocks: true }],
    ["w", { ground: "grass", station: "workbench", blocks: true }],
    ["B", { ground: "grass", villager: "odo", blocks: true }],
    ["H", { ground: "grass", house: "wall", blocks: true }],
    ["D", { ground: "grass", house: "door", blocks: true }],
    ["W", { ground: "path", prop: "well", blocks: true }],
    ["l", { ground: "grass", prop: "lamp", blocks: true }],
    ["r", { ground: "grass", prop: "barrel", blocks: true }],
    ["x", { ground: "grass", prop: "crate", blocks: true }],
  ])("reads %s from the spec's grid characters", (char, kind) => {
    expect(parseRegion(char)[0]![0]).toEqual(kind);
  });

  it("refuses an unknown character", () => {
    expect(() => parseRegion("T?")).toThrow('"?"');
  });
});

describe("tile math", () => {
  it("measures distance in 8-way tiles, so a diagonal counts as one", () => {
    expect(tilesApart({ x: 1, y: 1 }, { x: 4, y: 3 })).toBe(3);
    expect(tilesApart({ x: 4, y: 3 }, { x: 4, y: 3 })).toBe(0);
  });

  it("gives the 8 tiles around a tile, not the tile itself", () => {
    const around = neighbours({ x: 5, y: 5 }).map(({ x, y }) => key(x, y));
    expect(around.sort()).toEqual(
      ["4,4", "4,5", "4,6", "5,4", "5,6", "6,4", "6,5", "6,6"].sort(),
    );
  });
});

describe("tileHash", () => {
  it("never changes for a tile, so a reload looks the same", () => {
    expect([
      tileHash(0, 0),
      tileHash(1, 0),
      tileHash(0, 1),
      tileHash(63, 63),
    ]).toEqual([0, 2026918245, 1177811925, 3577061499]);
  });

  it("spreads over a whole region: colour, variant and rotation bits all vary", () => {
    const hashes = Array.from({ length: 4096 }, (_, i) =>
      tileHash(i % 64, i >> 6),
    );
    expect(new Set(hashes).size).toBeGreaterThan(4000);
    for (const shift of [0, 8, 16]) {
      const seen = new Set(hashes.map((h) => (h >>> shift) & 255));
      expect(seen.size).toBeGreaterThan(200);
    }
  });
});

test("four reachable Cairn warden homes stand above the Boneyard among burial mounds", () => {
  const homes = tilesOf("cairnWarden");
  const mounds = tilesOf("burialMound");
  const reachable = stepsFrom(tilesOf("respawn")[0]!);
  expect(homes).toHaveLength(4);
  expect(mounds.length).toBeGreaterThanOrEqual(4);
  expect([...homes, ...mounds].every(inCairns)).toBe(true);
  for (const [x, y] of homes) expect(reachable.has(key(x, y))).toBe(true);
  for (const [x, y] of mounds) expect(blocks(x, y)).toBe(true);
});

test("the damaged burial mound is one of the Cairns' mounds, and within reach of the shrine", () => {
  const { x, y } = DAMAGED_MOUND;
  expect(region[y]![x]!.prop).toBe("burialMound");
  expect(inCairns([x, y])).toBe(true);
  const [[shrineX, shrineY]] = tilesOf("cairnsShrine") as [[number, number]];
  expect(tilesApart({ x, y }, { x: shrineX, y: shrineY })).toBeLessThanOrEqual(
    10,
  );
});

test("one shrine stands by the village square and one at the Cairns' edge, both reachable and neither stopping shots", () => {
  const village = tilesOf("villageShrine");
  const cairns = tilesOf("cairnsShrine");
  expect(village).toHaveLength(1);
  expect(cairns).toHaveLength(1);
  const reachable = stepsFrom(tilesOf("respawn")[0]!);
  for (const [x, y] of [...village, ...cairns]) {
    expect(blocks(x, y)).toBe(true);
    expect(isTall(region[y]![x]!)).toBe(false);
    expect(
      neighbours({ x, y }).some((tile) => reachable.has(key(tile.x, tile.y))),
    ).toBe(true);
  }
  const [[wellX, wellY]] = tilesOf("well") as [[number, number]];
  const [[x, y]] = village as [[number, number]];
  expect(tilesApart({ x, y }, { x: wellX, y: wellY })).toBeLessThanOrEqual(6);
  expect(region[y]![x]!.ground).toBe("cobble");
});

test("the shrine keeper stands beside the Cairns shrine and leaves its northern approach open", () => {
  const [x, y] = tilesOf("cairnsShrine")[0]!;
  expect(tilesOf("shrineKeeper")).toEqual([[x - 1, y - 1]]);
  expect(blocks(x, y - 1)).toBe(false);
});

test("the Cairns shrine and every tile beside it lie beyond each Cairn warden's wander, notice range and leash", () => {
  const [[x, y]] = tilesOf("cairnsShrine") as [[number, number]];
  const { wanderTiles, noticeTiles, leashTiles } = ENEMIES.cairnWarden;
  const reach = wanderTiles + Math.max(noticeTiles!, leashTiles);
  const homes = tilesOf("cairnWarden");
  expect(homes).toHaveLength(4);
  for (const [homeX, homeY] of homes)
    for (const tile of [{ x, y }, ...neighbours({ x, y })])
      expect(tilesApart(tile, { x: homeX, y: homeY })).toBeGreaterThan(reach);
  expect(
    tilesOf("burialMound").some(
      ([moundX, moundY]) => tilesApart({ x, y }, { x: moundX, y: moundY }) <= 8,
    ),
  ).toBe(true);
});

describe("the teleports' landing tiles on the region", () => {
  const reachable = stepsFrom([
    villageTeleportTile(region).x,
    villageTeleportTile(region).y,
  ]);

  test("Village teleport lands on the respawn tile, beside the pedlar in the village square", () => {
    expect(villageTeleportTile(region)).toEqual({ x: 18, y: 42 });
  });

  test("Hollow teleport lands on a walkable tile beside Hollis, inside the gap, which leads back out on foot", () => {
    const landing = hollowTeleportTile(region);
    expect(landing).toEqual({ x: 96, y: 42 });
    expect(blocks(landing.x, landing.y)).toBe(false);
    expect(region[42]![97]!.villager).toBe("hollis");
    expect(landing.x).toBeGreaterThan(95);
    expect(reachable.has(key(landing.x, landing.y))).toBe(true);
  });
});
