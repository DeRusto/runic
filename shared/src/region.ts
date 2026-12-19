import type { VillagerId } from "./dialogue.ts";
import type { MarkId } from "./thieving.ts";
import type { JoryStop } from "./barter.ts";
import type { StallKind } from "./stalls.ts";
import type { ObstacleKind } from "./agility.ts";
import type { StrongboxKind } from "./strongboxes.ts";
import type { EnemyKind } from "./enemies.ts";
import type { FishingSpotKind } from "./fishing.ts";
import type { FixedStation } from "./stations.ts";
import type { BushKind } from "./herblaw.ts";
import type { TreeKind } from "./woodcutting.ts";

/** `boardwalk` is Brackwater's raised timber decking. */
export type GroundKind =
  | "grass"
  | "thicket"
  | "path"
  | "ashen"
  | "water"
  | "sea"
  | "moss"
  | "cobble"
  | "boardwalk";
/** Water, the Lake's or the sea's, can never be walked on, with or without a site on it. */
export const groundBlocks = (ground: GroundKind) =>
  ground === "water" || ground === "sea";
/**
 * `standingStone` marks the Wilderness border and stands among Runestone Hollow's ruins.
 * `appleBarrel`, `carrotCrate` and `fruitBasket` are the goods outside the general store.
 */
export type PropKind =
  | "tree"
  | "rock"
  | "burialMound"
  | "tuft"
  | "well"
  | "lamp"
  | "barrel"
  | "crate"
  | "gate"
  | "column"
  | "standingStone"
  | "appleBarrel"
  | "carrotCrate"
  | "fruitBasket";
/** The five metals, lowest first. Each tier's item ids start with it (`bronzeSword`). */
export const TIERS = [
  "copper",
  "bronze",
  "iron",
  "steel",
  "emberite",
  "brightember",
  "duskite",
] as const;
export type Tier = (typeof TIERS)[number];
/** The tiers that have veins: Bronze and Steel are smelted from another tier's ore and a find. */
export type VeinTier = Exclude<Tier, "bronze" | "steel" | "brightember">;
/** Every kind of vein: a tier's ore or Runestone Hollow's essence rock. */
export type VeinKind = VeinTier | "essence";
/** The Wilderness deepens from the shallow band (20 to 30) to the deep band (30 to 40). */
export type WildernessBand = "shallow" | "deep";
export type TileKind = {
  ground: GroundKind;
  wilderness?: WildernessBand;
  duelArena?: true;
  /** The pen's number, starting at 1, on its floor and fence. */
  duelPen?: number;
  duelFence?: true;
  arenaGate?: true;
  prop?: PropKind;
  bush?: BushKind;
  vein?: VeinKind;
  tree?: TreeKind;
  /** A fixed site that has run out until it grows back: a tree shows as a stump, which a shot passes over (owner, #286). */
  runOut?: true;
  fishingSpot?: FishingSpotKind;
  /** A fire is never a tile's station: no map places one (#224). */
  station?: FixedStation;
  villager?: VillagerId;
  /** One of Jory's stops: plain ground he blocks only while he stands on it (#391). */
  stop?: JoryStop;
  /** A mark to pickpocket, who blocks like a villager (#250). */
  mark?: MarkId;
  /** One of Marta's stalls outside the general store, which blocks like a station (#252). */
  stall?: StallKind;
  /** A strongbox out where the danger is, which blocks like a stall (#253). */
  strongbox?: StrongboxKind;
  /** The marked start tile of an obstacle crossing. */
  obstacle?: ObstacleKind;
  /** The far end of a shortcut, crossed back to its start (Agility spec §3). */
  obstacleEnd?: ObstacleKind;
  house?: "wall" | "door";
  enemy?: EnemyKind;
  /** The pack this home belongs to, for an enemy that lives in packs. */
  enemyPack?: string;
  respawn?: true;
  blocks: boolean;
};
export type Tile = { x: number; y: number };

/** Shorthand for writing small regions in tests: what each character means. The world itself is in maps/. */
export const TILE_KINDS = {
  ".": { ground: "grass", blocks: false },
  ",": { ground: "thicket", blocks: false },
  "=": { ground: "path", blocks: false },
  T: { ground: "grass", prop: "tree", blocks: true },
  t: { ground: "thicket", prop: "tree", blocks: true },
  "%": { ground: "moss", prop: "burialMound", blocks: true },
  o: { ground: "grass", prop: "rock", blocks: true },
  '"': { ground: "grass", prop: "tuft", blocks: false },
  b: { ground: "thicket", bush: "berryBush", blocks: true },
  h: { ground: "thicket", bush: "herbBush", blocks: true },
  d: { ground: "thicket", bush: "dewpetalBush", blocks: true },
  n: { ground: "thicket", bush: "nightbloomBush", blocks: true },
  m: { ground: "thicket", bush: "emberbloomBush", blocks: true },
  "!": { ground: "thicket", bush: "bloodthornBush", blocks: true },
  "(": { ground: "thicket", bush: "brinewortBush", blocks: true },
  u: { ground: "moss", enemy: "cairnWarden", blocks: false },
  y: { ground: "grass", enemy: "gorger", blocks: false },
  j: { ground: "grass", enemy: "fenwing", blocks: false },
  I: { ground: "grass", enemy: "thornling", blocks: false },
  S: { ground: "grass", enemy: "spider", blocks: false },
  // #238's docile creatures: they stand where they start.
  X: { ground: "grass", enemy: "tarnOx", blocks: false },
  P: { ground: "grass", enemy: "bristleback", blocks: false },
  Q: { ground: "ashen", enemy: "cinderhorn", blocks: false },
  // #390: the Grimfells' hide beast.
  "3": { ground: "grass", enemy: "screeRam", blocks: false },
  "4": { ground: "grass", enemy: "saltback", blocks: false },
  R: { ground: "path", respawn: true, blocks: false },
  a: { ground: "ashen", blocks: false },
  A: { ground: "ashen", prop: "tree", blocks: true },
  K: { ground: "ashen", enemy: "skeleton", blocks: false },
  c: { ground: "grass", vein: "copper", blocks: true },
  i: { ground: "grass", vein: "iron", blocks: true },
  e: { ground: "ashen", vein: "emberite", blocks: true },
  "^": { ground: "ashen", vein: "duskite", blocks: true },
  E: { ground: "moss", vein: "essence", blocks: true },
  L: { ground: "moss", villager: "hollis", blocks: true },
  Z: { ground: "moss", enemy: "skeletonMage", blocks: false },
  g: { ground: "thicket", tree: "birch", blocks: true },
  k: { ground: "grass", tree: "oak", blocks: true },
  C: { ground: "ashen", tree: "charwood", blocks: true },
  "&": { ground: "ashen", tree: "greypine", blocks: true },
  F: { ground: "grass", station: "furnace", blocks: true },
  N: { ground: "grass", station: "anvil", blocks: true },
  G: { ground: "grass", station: "range", blocks: true },
  w: { ground: "grass", station: "workbench", blocks: true },
  O: { ground: "grass", station: "altar", blocks: true },
  // The two shrines (#330): the village square's (p) on grass, and the Cairns' (+) on moss.
  p: { ground: "grass", station: "villageShrine", blocks: true },
  "+": { ground: "moss", station: "cairnsShrine", blocks: true },
  B: { ground: "grass", villager: "odo", blocks: true },
  M: { ground: "grass", villager: "marta", blocks: true },
  $: { ground: "grass", villager: "aldous", blocks: true },
  f: { ground: "thicket", villager: "bram", blocks: true },
  _: { ground: "moss", villager: "shrineKeeper", blocks: true },
  Y: { ground: "grass", villager: "tamsin", blocks: true },
  "{": { ground: "cobble", villager: "brannoc", blocks: true },
  "}": { ground: "cobble", villager: "wenna", blocks: true },
  "9": { ground: "boardwalk", villager: "maelis", blocks: true },
  U: { ground: "grass", mark: "drunk", blocks: true },
  // Jory's stops: village square (J), Pickstead (7), and Brackwater (8).
  J: { ground: "grass", stop: "villageSquare", blocks: false },
  "7": { ground: "cobble", stop: "pickstead", blocks: false },
  "8": { ground: "boardwalk", stop: "brackwater", blocks: false },
  // Marta's stalls (#252): food, fish (q, for its catch) and gem (z).
  s: { ground: "grass", stall: "food", blocks: true },
  q: { ground: "grass", stall: "fish", blocks: true },
  z: { ground: "grass", stall: "gem", blocks: true },
  // The strongboxes (#253): the Boneyard's on ashen ground, and Runestone Hollow's (V) on moss.
  v: { ground: "ashen", strongbox: "boneyard", blocks: true },
  V: { ground: "moss", strongbox: "hollow", blocks: true },
  "~": { ground: "water", blocks: true },
  "≈": { ground: "sea", blocks: true },
  H: { ground: "grass", house: "wall", blocks: true },
  D: { ground: "grass", house: "door", blocks: true },
  W: { ground: "path", prop: "well", blocks: true },
  l: { ground: "grass", prop: "lamp", blocks: true },
  r: { ground: "grass", prop: "barrel", blocks: true },
  x: { ground: "grass", prop: "crate", blocks: true },
} as const satisfies Record<string, TileKind>;

/** The region's tiles, indexed [y][x]. Each is the very object in TILE_KINDS. */
export function parseRegion(grid: string): TileKind[][] {
  return grid
    .trim()
    .split("\n")
    .map((line) =>
      [...line].map((char) => {
        const kind = (TILE_KINDS as Record<string, TileKind>)[char];
        if (!kind) throw new Error(`Unknown region character "${char}"`);
        return kind;
      }),
    );
}

export function respawnTile(tiles: TileKind[][]): Tile {
  const y = tiles.findIndex((row) => row.some((tile) => tile.respawn));
  return { x: tiles[y]!.findIndex((tile) => tile.respawn), y };
}

/** Distance in 8-way tiles. */
export const tilesApart = (a: Tile, b: Tile) =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

const DIRECTIONS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

/** The 8 tiles around `tile`, whether or not they're on the grid. */
export const neighbours = ({ x, y }: Tile): Tile[] =>
  DIRECTIONS.map(([dx, dy]) => ({ x: x + dx, y: y + dy }));

/** A stable 32-bit hash of a tile, for its colour, model variant and rotation. */
export function tileHash(x: number, y: number): number {
  let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}
