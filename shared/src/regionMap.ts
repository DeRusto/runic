import {
  isObstacleKind,
  OBSTACLES,
  obstacleLanding,
  type ObstacleKind,
} from "./agility.ts";
import { isJoryStop } from "./barter.ts";
import { VILLAGERS } from "./dialogue.ts";
import { MARKS } from "./thieving.ts";
import { STALLS } from "./stalls.ts";
import { STRONGBOXES } from "./strongboxes.ts";
import { ENEMIES, type EnemyKind } from "./enemies.ts";
import { FISHING_SPOTS } from "./fishing.ts";
import { BUSHES } from "./herblaw.ts";
import {
  GATHERING,
  GATHERING_SKILLS,
  type GatheringSkill,
} from "./gathering.ts";
import { VEINS } from "./mining.ts";
import { groundBlocks, type Tile, type TileKind } from "./region.ts";
import { STATIONS } from "./stations.ts";
import { TREES } from "./woodcutting.ts";

type TiledProperty = { name: string; value: unknown };
type TiledObject = {
  type: string;
  name?: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  rotation?: number;
  ellipse?: boolean;
  properties?: TiledProperty[];
};
type TiledLayer = {
  name: string;
  data?: unknown;
  objects?: TiledObject[];
  offsetx?: number;
  offsety?: number;
};
type TiledMap = {
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  tilesets: { firstgid: number }[];
  layers: TiledLayer[];
};
type TiledTileset = {
  tiles?: { id: number; properties?: TiledProperty[] }[];
};
type TileProperties = Partial<
  Omit<
    TileKind,
    | "enemy"
    | "enemyPack"
    | "villager"
    | "obstacle"
    | "wilderness"
    | "duelArena"
    | "duelPen"
    | "duelFence"
    | "arenaGate"
  >
>;

const LAYERS = ["ground", "features", "placements"];

/** The values a tile may give each field. A new kind in region.ts won't typecheck until it's listed here. */
const FEATURE_VALUES = {
  prop: {
    tree: 1,
    rock: 1,
    burialMound: 1,
    tuft: 1,
    well: 1,
    lamp: 1,
    barrel: 1,
    crate: 1,
    gate: 1,
    column: 1,
    standingStone: 1,
    appleBarrel: 1,
    carrotCrate: 1,
    fruitBasket: 1,
  } satisfies Record<NonNullable<TileKind["prop"]>, 1>,
  bush: BUSHES,
  vein: VEINS,
  tree: TREES,
  fishingSpot: FISHING_SPOTS,
  station: STATIONS,
  stall: STALLS,
  strongbox: STRONGBOXES,
  house: { wall: 1, door: 1 } satisfies Record<
    NonNullable<TileKind["house"]>,
    1
  >,
};
const GROUND_VALUES = {
  grass: 1,
  thicket: 1,
  path: 1,
  ashen: 1,
  water: 1,
  sea: 1,
  moss: 1,
  cobble: 1,
  boardwalk: 1,
} satisfies Record<TileKind["ground"], 1>;

const fail = (message: string): never => {
  throw new Error(`Region map: ${message}`);
};

const propertiesOf = (of: { properties?: TiledProperty[] }) =>
  Object.fromEntries((of.properties ?? []).map((p) => [p.name, p.value]));

/** What each tile in the tileset means, by its local id. */
function readTiles(tileset: TiledTileset) {
  const tiles = new Map<number, TileProperties>();
  for (const tile of tileset.tiles ?? []) {
    const properties = propertiesOf(tile);
    for (const [name, value] of Object.entries(properties)) {
      const values =
        name === "ground"
          ? GROUND_VALUES
          : FEATURE_VALUES[name as keyof typeof FEATURE_VALUES];
      if (name === "blocks" ? typeof value !== "boolean" : !values)
        fail(`tile ${tile.id} has a bad property "${name}"`);
      if (values && !Object.hasOwn(values, String(value)))
        fail(`tile ${tile.id} has an unknown ${name} "${String(value)}"`);
    }
    if (Object.keys(properties).filter((n) => n !== "blocks").length > 1)
      fail(`tile ${tile.id} is more than one kind of thing`);
    if ("ground" in properties && "blocks" in properties)
      fail(`ground tile ${tile.id} can't block; put a feature on it`);
    tiles.set(tile.id, properties);
  }
  return tiles;
}

/** A tile layer's local tile ids row by row, or undefined for an empty cell. */
function readCells(map: TiledMap, name: string, tiles: Set<number>) {
  const layer = map.layers.find((l) => l.name === name);
  if (!layer) return fail(`no "${name}" layer`);
  const { data } = layer;
  if (!Array.isArray(data) || data.length !== map.width * map.height)
    return fail(`layer "${name}" must be a ${map.width}×${map.height} array`);
  const firstGid = map.tilesets[0]!.firstgid;
  return Array.from({ length: map.height }, (_, y) =>
    Array.from({ length: map.width }, (_, x) => {
      const gid = data[y * map.width + x] as number;
      if (gid === 0) return undefined;
      // A flipped or rotated tile sets high bits in its gid, so it isn't found either; rotation comes from tileHash.
      if (!tiles.has(gid - firstGid))
        fail(`unknown, flipped or rotated tile at ${x},${y} in "${name}"`);
      return gid - firstGid;
    }),
  );
}

function place(tile: TileKind, object: TiledObject) {
  if (tile.blocks) fail(`"${object.type}" stands on a blocking tile`);
  if (object.type === "respawn") tile.respawn = true;
  else if (object.type === "arenaGate") {
    if (object.width || object.height || object.rotation || object.ellipse)
      fail("the arena gate needs a point on the grid");
    tile.arenaGate = true;
  } else if (object.type === "enemyHome") {
    const { enemy, pack } = propertiesOf(object);
    if (typeof enemy !== "string" || !Object.hasOwn(ENEMIES, enemy))
      fail(`unknown enemy "${String(enemy)}"`);
    const kind = enemy as EnemyKind;
    tile.enemy = kind;
    if (ENEMIES[kind].packSize !== undefined) {
      if (typeof pack !== "string" || !pack.trim())
        return fail(`a "${kind}" home needs a pack name`);
      tile.enemyPack = pack.trim();
    } else if (pack !== undefined) {
      fail(`"${kind}" does not live in packs, so its home cannot name a pack`);
    }
  } else if (object.type === "npc") {
    if (!Object.hasOwn(VILLAGERS, String(object.name)))
      fail(`unknown NPC "${String(object.name)}"`);
    if (object.name === "jory") fail("Jory stands only at his stops");
    tile.villager = object.name as TileKind["villager"];
    tile.blocks = true;
  } else if (object.type === "stop") {
    if (!isJoryStop(object.name))
      return fail(`unknown stop "${String(object.name)}"`);
    tile.stop = object.name;
  } else if (object.type === "mark") {
    if (!Object.hasOwn(MARKS, String(object.name)))
      fail(`unknown mark "${String(object.name)}"`);
    tile.mark = object.name as TileKind["mark"];
    tile.blocks = true;
  } else fail(`unknown placement class "${object.type}"`);
}

/** Where a kind of site appears at `active` of its spots at a time. A spot is plain ground in the tiles until a site is on it. */
export type SitePool = {
  skill: GatheringSkill;
  kind: string;
  active: number;
  spots: Tile[];
};

/** Whether a point object lies inside a rectangle object, both in pixels. */
const contains = (rectangle: TiledObject, { x, y }: TiledObject) =>
  x >= rectangle.x &&
  x < rectangle.x + (rectangle.width ?? 0) &&
  y >= rectangle.y &&
  y < rectangle.y + (rectangle.height ?? 0);

/** A pool's site in words for a message: "fishing spot" for `fishingSpot`. */
const siteName = ({ skill }: { skill: GatheringSkill }) =>
  GATHERING[skill].site.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`);

/** A `sitePool` rectangle's settings, with no spots yet. */
function readPool(object: TiledObject): SitePool {
  const { site, kind, active } = propertiesOf(object);
  const skill = GATHERING_SKILLS.find((s) => GATHERING[s].site === site);
  if (!skill) return fail(`a pool of unknown site "${String(site)}"`);
  if (!GATHERING[skill].pooled) fail(`${siteName({ skill })}s don't pool`);
  if (!Object.hasOwn(GATHERING[skill].sources, String(kind)))
    fail(`a ${String(site)} pool of unknown kind "${String(kind)}"`);
  if (!Number.isInteger(active) || (active as number) < 1)
    fail(`a ${String(kind)} pool needs a whole active count of at least 1`);
  return { skill, kind: String(kind), active: active as number, spots: [] };
}

/** All tiles in a grid-aligned rectangle. */
function rectangleTiles(
  map: TiledMap,
  object: TiledObject,
  label: string,
  minimumSize = 1,
) {
  const left = object.x / map.tilewidth;
  const top = object.y / map.tileheight;
  const width = (object.width ?? 0) / map.tilewidth;
  const height = (object.height ?? 0) / map.tileheight;
  if (
    object.rotation ||
    object.ellipse ||
    ![left, top, width, height].every(Number.isInteger) ||
    width < minimumSize ||
    height < minimumSize ||
    left < 0 ||
    top < 0 ||
    left + width > map.width ||
    top + height > map.height
  )
    return fail(`${label} needs a rectangle on the grid`);
  const spots: (Tile & { edge: boolean })[] = [];
  for (let y = top; y < top + height; y++)
    for (let x = left; x < left + width; x++)
      spots.push({
        x,
        y,
        edge:
          x === left ||
          x === left + width - 1 ||
          y === top ||
          y === top + height - 1,
      });
  return spots;
}

/** Applies one named Wilderness band without changing the ground or what stands on it. */
function paintWilderness(
  map: TiledMap,
  tiles: TileKind[][],
  object: TiledObject,
) {
  const band = object.name;
  if (band !== "shallow" && band !== "deep")
    return fail(`unknown Wilderness band "${String(band)}"`);
  for (const { x, y } of rectangleTiles(
    map,
    object,
    `the ${band} Wilderness band`,
  )) {
    const tile = tiles[y]![x]!;
    if (tile.wilderness) fail(`Wilderness bands overlap at ${x},${y}`);
    tile.wilderness = band;
  }
}

/** Paints the grounds and the blocking perimeter of each pen after the other placements. */
function paintDuelArena(
  map: TiledMap,
  tiles: TileKind[][],
  objects: TiledObject[],
  occupied: Set<string>,
) {
  const grounds = objects.filter((o) => o.type === "duelArena");
  const pens = objects.filter((o) => o.type === "duelPen");
  const gates = objects.filter((o) => o.type === "arenaGate");
  if (!grounds.length && !pens.length && !gates.length) return;
  if (grounds.length !== 1) return fail("needs exactly one Duel Arena");
  if (gates.length !== 1) return fail("needs exactly one arena gate");
  for (const { x, y } of rectangleTiles(map, grounds[0]!, "the Duel Arena")) {
    const tile = tiles[y]![x]!;
    if (tile.wilderness)
      fail(`the Duel Arena overlaps the Wilderness at ${x},${y}`);
    tile.duelArena = true;
  }
  pens.forEach((pen, index) => {
    const spots = rectangleTiles(map, pen, "a duel pen", 3);
    if (spots.filter(({ edge }) => !edge).length < 2)
      fail("a duel pen needs two floor tiles");
    for (const { x, y, edge } of spots) {
      const tile = tiles[y]![x]!;
      if (!tile.duelArena)
        fail(`a duel pen is outside the Duel Arena at ${x},${y}`);
      if (tile.duelPen) fail(`duel pens overlap at ${x},${y}`);
      if (tile.blocks || occupied.has(`${x},${y}`))
        fail(`a duel pen needs clear tiles at ${x},${y}`);
      tile.duelPen = index + 1;
      if (edge) {
        tile.duelFence = true;
        tile.blocks = true;
      }
    }
  });
  const { x, y } = gates[0]!;
  if (!tiles[y / map.tileheight]?.[x / map.tilewidth]?.duelArena)
    fail("the arena gate is outside the Duel Arena");
}

/** The region from a Tiled map and its tileset: its tiles, indexed [y][x], and its site pools. Throws on anything the game couldn't use. */
export function loadRegion(
  mapText: string,
  tilesetText: string,
): { tiles: TileKind[][]; pools: SitePool[] } {
  const map = JSON.parse(mapText) as TiledMap;
  if (map.tilesets.length !== 1) fail("needs exactly one tileset");
  for (const { name, offsetx, offsety } of map.layers) {
    if (!LAYERS.includes(name)) fail(`unknown layer "${name}"`);
    if (offsetx || offsety) fail(`layer "${name}" has an offset`);
  }
  for (const name of LAYERS)
    if (map.layers.filter((l) => l.name === name).length !== 1)
      fail(`needs exactly one "${name}" layer`);

  const properties = readTiles(JSON.parse(tilesetText) as TiledTileset);
  const ids = new Set(properties.keys());
  const features = readCells(map, "features", ids);
  // The simulation finds each stall and strongbox by its kind, so the region has at most one of each.
  const standing = new Set<string>();
  const tiles = readCells(map, "ground", ids).map((row, y) =>
    row.map((groundId, x) => {
      const { ground } = properties.get(groundId ?? -1) ?? {};
      if (!ground) return fail(`no ground at ${x},${y}`);
      const featureId = features[y]![x];
      const feature = featureId === undefined ? {} : properties.get(featureId)!;
      if (featureId !== undefined && Object.keys(feature).length === 0)
        fail(`tile ${featureId} in "features" means nothing`);
      if ("ground" in feature) fail(`ground tile in "features" at ${x},${y}`);
      for (const [kind, plural] of [
        [feature.stall, "stalls"],
        [feature.strongbox, "strongboxes"],
      ] as const) {
        if (!kind) continue;
        if (standing.has(kind)) fail(`two ${kind} ${plural}`);
        standing.add(kind);
      }
      return { ground, blocks: groundBlocks(ground), ...feature } as TileKind;
    }),
  );

  const placements = map.layers.find((l) => l.name === "placements");
  if (!placements?.objects) return fail(`no "placements" object layer`);
  const rectangles = placements.objects.filter((o) => o.type === "sitePool");
  const pools = rectangles.map(readPool);
  const taken = new Set<string>();
  const stops = new Set<string>();
  const obstacles = new Map<ObstacleKind, Tile>();
  for (const object of placements.objects) {
    if (["sitePool", "duelArena", "duelPen"].includes(object.type)) continue;
    if (object.type === "wildernessBand") {
      paintWilderness(map, tiles, object);
      continue;
    }
    const x = object.x / map.tilewidth;
    const y = object.y / map.tileheight;
    const tile = tiles[y]?.[x];
    if (!tile) return fail(`"${object.type}" is off the grid at ${x},${y}`);
    if (taken.has(`${x},${y}`)) fail(`two placements share ${x},${y}`);
    taken.add(`${x},${y}`);
    if (object.type === "obstacle") {
      if (!isObstacleKind(object.name))
        return fail(`unknown obstacle "${String(object.name)}"`);
      if (tile.blocks) fail(`"${object.name}" stands on a blocking tile`);
      if (obstacles.has(object.name)) fail(`two ${object.name} obstacles`);
      tile.obstacle = object.name;
      obstacles.set(object.name, obstacleLanding(object.name, { x, y }));
      continue;
    }
    if (object.type === "stop" && stops.has(String(object.name)))
      fail(`two ${String(object.name)} stops`);
    if (object.type === "stop") stops.add(String(object.name));
    if (object.type !== "siteSpot") {
      place(tile, object);
      continue;
    }
    // A named spot belongs to the pool of that kind, so pools can overlap.
    const inside = pools.filter(
      (pool, i) =>
        contains(rectangles[i]!, object) &&
        (!object.name || pool.kind === object.name),
    );
    if (!inside[0])
      fail(
        object.name
          ? `the spot at ${x},${y} isn't inside a ${object.name} pool`
          : `the spot at ${x},${y} is outside every pool`,
      );
    if (inside.length > 1) fail(`the spot at ${x},${y} is inside two pools`);
    // A site on water is fished from the bank; any other stands on open ground.
    if (GATHERING[inside[0]!.skill].onWater) {
      if (!groundBlocks(tile.ground))
        fail(`a ${siteName(inside[0]!)} at ${x},${y} must be on water`);
    } else if (tile.blocks)
      fail(`a spot stands on a blocking tile at ${x},${y}`);
    inside[0]!.spots.push({ x, y });
  }
  paintDuelArena(map, tiles, placements.objects, taken);
  for (const { kind, active, spots } of pools)
    if (spots.length < active)
      fail(`a ${kind} pool has fewer spots than its ${active} active`);
  // After every placement, since a villager can stand on the bank.
  for (const pool of pools.filter((p) => GATHERING[p.skill].onWater))
    for (const { x, y } of pool.spots) {
      const beside = [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ];
      // A diagonal tile only counts with a clear tile beside it, which is one of these.
      if (!beside.some(([bx, by]) => tiles[by!]?.[bx!]?.blocks === false))
        fail(`a ${siteName(pool)} at ${x},${y} has no walkable tile beside it`);
    }
  const poolSpots = new Set(
    pools.flatMap(({ spots }) => spots.map(({ x, y }) => `${x},${y}`)),
  );
  const packs = new Map<string, { kind: EnemyKind; homes: number }>();
  for (const row of tiles)
    for (const { enemy, enemyPack } of row) {
      if (enemy === undefined || enemyPack === undefined) continue;
      const pack = packs.get(enemyPack) ?? { kind: enemy, homes: 0 };
      pack.homes++;
      packs.set(enemyPack, pack);
    }
  for (const [name, { kind, homes }] of packs) {
    const size = ENEMIES[kind].packSize;
    if (homes !== size) fail(`pack "${name}" needs ${size} homes`);
  }
  for (const [name, { x, y }] of obstacles) {
    const landing = tiles[y]?.[x];
    if (landing?.blocks !== false || poolSpots.has(`${x},${y}`))
      fail(`${name} needs a clear landing at ${x},${y}`);
    if (landing.duelPen !== undefined)
      fail(`${name} lands inside a duel pen at ${x},${y}`);
    // A shortcut is crossed back from its far end, so that end must belong to it alone.
    if (!OBSTACLES[name].shortcut) continue;
    if (landing.obstacle || landing.obstacleEnd)
      fail(`${name} ends on another obstacle at ${x},${y}`);
    landing.obstacleEnd = name;
  }
  if (placements.objects.filter((o) => o.type === "respawn").length !== 1)
    fail("needs exactly one respawn");
  return { tiles, pools };
}
