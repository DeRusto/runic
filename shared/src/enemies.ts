import type { CurioId } from "./curios.ts";
import type { ElitePiece } from "./eliteRow.ts";
import { MAGE_HOLD_TICKS } from "./holding.ts";
import type { ItemId } from "./items.ts";
import type { Style } from "./triangle.ts";

export type EnemyKind =
  | "spider"
  | "thornling"
  | "fenwing"
  | "gorger"
  | "skeleton"
  | "tarnOx"
  | "bristleback"
  | "cinderhorn"
  | "screeRam"
  | "saltback"
  | "briarwolf"
  | "outlaw"
  | "outlawArcher"
  | "skeletonMage"
  | "cairnWarden"
  | "imp";
export type EnemyState = "idle" | "fighting" | "going home" | "dead";

/** What a loot category gives. A quest category gives only to players on its quest. */
export type LootCategory =
  "gear" | "material" | "quest" | "curio" | "coin" | "rune";

/** One item a loot category can give: its weight against the category's others, and how many, fixed or a range. */
export type LootItem = {
  item: ItemId;
  /** Against the category's other items; 1 if left out. */
  weight?: number;
  /** How many one pick gives: a whole number, or an inclusive [min, max] range. 1 if left out. */
  count?: number | readonly [number, number];
};

/** One category of an enemy's loot table: up to `picks` items, each at `chance`, chosen by weight. */
export type LootCategoryRow = {
  category: LootCategory;
  /** 0..1, rolled once per pick. */
  chance: number;
  /** The most items it gives each player; 1 if left out. */
  picks?: number;
  items: readonly LootItem[];
};

/** One bone item a damager can find, with a chance from 0 to 1. */
export type BoneDrop = { item: "bones" | "heavyBones"; chance: number };

// Combat drops spec §2.
const BONE_DROP_CHANCE = 2 / 3;

/** How often an enemy leaves one of its curios, unless tuned (#382). */
const CURIO_CHANCE = 1 / 10;

/** An enemy's curio row: its own curios with their weights, commonest first, so the last and funniest is the rarest (#382). */
const curioRow = (
  curios: readonly (readonly [CurioId, number])[],
  chance = CURIO_CHANCE,
): LootCategoryRow => ({
  category: "curio",
  chance,
  items: curios.map(([item, weight]) => ({ item, weight })),
});

/** One coin pick for a carrier. Its range stays below the strongbox's at the same band (#383). */
const coinRow = (fewest: number, most: number): LootCategoryRow => ({
  category: "coin",
  chance: 1 / 3,
  items: [{ item: "coins", count: [fewest, most] }],
});

/** What an outlaw carries to eat, one pick in two (#395). */
const outlawFoodRow: LootCategoryRow = {
  category: "material",
  chance: 1 / 2,
  items: [
    { item: "cookedTrout", weight: 2 },
    { item: "cookedPike", weight: 1 },
  ],
};

/** An outlaw's gear row: a piece below the Duskite tier, one pick in five (#395, #384). */
const outlawGearRow = (items: readonly ItemId[]): LootCategoryRow => ({
  category: "gear",
  chance: 1 / 5,
  items: items.map((item) => ({ item })),
});

/** Hit chances are 0..1. Damage on a hit is any whole number from 100 to maxDamage. */
type EnemyStats = {
  /** The level it fights at, set with its numbers; the elite row's metal tier follows it (#385). */
  level: number;
  /** A creature rather than an armed person or caster: it leaves what it is made of, and its elite row piece comes as a hoard (#376, #377). */
  beast?: true;
  /** The kinds of gear its elite row gives at its tier; the default set if left out (#377). */
  elitePieces?: readonly ElitePiece[];
  health: number;
  hitChance: number;
  /** Points added to its chance to hit, against a player's Avoidance (spec §5). */
  accuracy: number;
  /** Its one fixed style, set against the player's by the combat triangle (#271). */
  style: Style;
  /** Shot reach in tiles (#298). Omitted for enemies that only swing next to their target. */
  reachTiles?: number;
  /** Ticks a landed hit holds the player in place (#335). Omitted for enemies that don't hold. */
  holdTicks?: number;
  maxDamage: number;
  swingIntervalTicks: number;
  firstSwingDelayTicks: number;
  returnTicks: number;
  wanderChance: number;
  wanderTiles: number;
  leashTiles: number;
  /** Only an enemy with this lives in packs: the number of homes each pack has in the map (#394). */
  packSize?: number;
  /** Only an enemy with this attacks first. */
  noticeTiles?: number;
  /** Set on #238's docile creatures: they never fight back, never leash and never wander — they stand where they are while they are hit. */
  docile?: true;
  /** A zero-damage attack neither starts this enemy fighting nor renews its chase. */
  retaliatesOnHitOnly?: true;
  /** What each player who damaged it rolls for when it dies. */
  loot: readonly LootCategoryRow[];
  /** Rolled independently of the loot table for each damager. */
  bone?: BoneDrop;
};

/** Spec §5. */
export const ENEMIES: Record<EnemyKind, EnemyStats> = {
  spider: {
    level: 4,
    beast: true,
    // Its elite row is what got caught in its web (#385).
    elitePieces: ["ring", "amulet"],
    health: 800,
    hitChance: 0.35,
    accuracy: 0,
    style: "melee",
    maxDamage: 200,
    swingIntervalTicks: 8,
    firstSwingDelayTicks: 4,
    returnTicks: 150,
    wanderChance: 0.1,
    wanderTiles: 5,
    leashTiles: 4,
    // Every player who damaged it finds 1 or 2 spider silk, even odds (#272, spec #293).
    loot: [
      {
        category: "material",
        chance: 1,
        items: [{ item: "spiderSilk", count: [1, 2] }],
      },
      { category: "material", chance: 1, items: [{ item: "rawSpiderLeg" }] },
      curioRow([
        ["webbedFly", 4],
        ["silkDoily", 1],
      ]),
    ],
  },
  // Enemy Expansion spec §3. Its timing and wander match the Spider.
  thornling: {
    level: 6,
    beast: true,
    // Its elite row is what snagged on its thorns (#385).
    elitePieces: ["cape", "gloves"],
    health: 1000,
    hitChance: 0.4,
    accuracy: 0,
    style: "ranged",
    reachTiles: 4,
    maxDamage: 250,
    swingIntervalTicks: 8,
    firstSwingDelayTicks: 4,
    returnTicks: 150,
    wanderChance: 0.1,
    wanderTiles: 5,
    leashTiles: 4,
    loot: [
      curioRow([
        ["driedThorn", 6],
        ["thornlingSeed", 3],
        ["leafSonnet", 1],
      ]),
    ],
  },
  // Enemy Expansion spec §4. Spider timing with a shorter wander to stay by the shore.
  fenwing: {
    level: 3,
    beast: true,
    // Its elite row is what it swallowed, such as a ring (#376, #385).
    elitePieces: ["ring", "amulet"],
    health: 500,
    hitChance: 0.3,
    accuracy: 0,
    style: "melee",
    maxDamage: 150,
    swingIntervalTicks: 8,
    firstSwingDelayTicks: 4,
    returnTicks: 150,
    wanderChance: 0.1,
    wanderTiles: 2,
    leashTiles: 3,
    loot: [
      {
        category: "material",
        chance: 1,
        items: [{ item: "feather", count: [3, 6] }],
      },
      { category: "material", chance: 1, items: [{ item: "rawFenwing" }] },
      curioRow([
        ["smoothPebble", 6],
        ["shinyButton", 3],
        ["lostEarring", 1],
      ]),
    ],
    bone: { item: "bones", chance: BONE_DROP_CHANCE },
  },
  // Enemy Expansion spec §5. Timing and wander match the Skeleton.
  gorger: {
    level: 8,
    beast: true,
    // Its elite row is what it swallowed whole (#385).
    elitePieces: ["sword", "helmet", "boots"],
    health: 1600,
    hitChance: 0.45,
    accuracy: 0,
    style: "melee",
    maxDamage: 350,
    swingIntervalTicks: 8,
    firstSwingDelayTicks: 4,
    returnTicks: 200,
    wanderChance: 0.1,
    wanderTiles: 3,
    noticeTiles: 3,
    leashTiles: 4,
    loot: [
      {
        category: "material",
        chance: 1,
        items: [
          { item: "spiderSilk", weight: 24, count: [1, 2] },
          { item: "feather", weight: 24, count: [3, 6] },
          { item: "bones", weight: 12 },
          { item: "coins", weight: 12, count: [5, 20] },
          { item: "tarnHide", weight: 6 },
          { item: "bristleHide", weight: 6 },
          { item: "copperArrow", weight: 6, count: [5, 10] },
          { item: "bronzeArrow", weight: 6, count: [5, 10] },
          { item: "cinderHide", weight: 1 },
          { item: "emberbone", weight: 1 },
          { item: "copperSword", weight: 1 },
          { item: "bronzeSword", weight: 1 },
        ],
      },
      curioRow([
        ["chewedBoot", 6],
        ["bentSpoon", 3],
        ["dietPlan", 1],
      ]),
    ],
  },
  skeleton: {
    level: 12,
    elitePieces: ["sword", "shield", "helmet"],
    health: 2400,
    hitChance: 0.55,
    accuracy: 0,
    style: "melee",
    maxDamage: 500,
    swingIntervalTicks: 8,
    firstSwingDelayTicks: 4,
    returnTicks: 200,
    wanderChance: 0.1,
    wanderTiles: 3,
    noticeTiles: 3,
    leashTiles: 4,
    bone: { item: "bones", chance: BONE_DROP_CHANCE },
    // Spec §4: one Emberbone in four, per player who damaged it.
    loot: [
      { category: "material", chance: 0.25, items: [{ item: "emberbone" }] },
      curioRow([
        ["looseTooth", 6],
        ["rustedKey", 3],
        ["funnyBone", 1],
      ]),
      coinRow(5, 15),
    ],
  },
  // Runestone Hollow spec §5 and Enemy Expansion spec §2. The Mage casts from five tiles,
  // holds a player its casts land on (Magic spec §10), and can drop a bone sigil for a player
  // who needs it for Hollis's quest.
  skeletonMage: {
    level: 16,
    elitePieces: ["ring", "amulet"],
    health: 3200,
    hitChance: 0.6,
    accuracy: 10,
    style: "magic",
    reachTiles: 5,
    holdTicks: MAGE_HOLD_TICKS,
    maxDamage: 650,
    swingIntervalTicks: 8,
    firstSwingDelayTicks: 4,
    returnTicks: 200,
    wanderChance: 0.1,
    wanderTiles: 3,
    noticeTiles: 3,
    leashTiles: 4,
    bone: { item: "heavyBones", chance: BONE_DROP_CHANCE },
    loot: [
      { category: "quest", chance: 1 / 3, items: [{ item: "boneSigil" }] },
      curioRow([
        ["candleStub", 6],
        ["crackedMonocle", 3],
        ["misspelledScroll", 1],
      ]),
      coinRow(10, 25),
      {
        category: "rune",
        chance: 1 / 2,
        items: [
          { item: "airRune", count: [1, 3] },
          { item: "waterRune", count: [1, 3] },
          { item: "earthRune", count: [1, 3] },
          { item: "fireRune", count: [1, 3] },
        ],
      },
    ],
  },
  // Enemy Expansion spec §6. Timing and wander match the Skeleton Mage.
  cairnWarden: {
    level: 20,
    elitePieces: ["helmet", "chestplate", "leggings", "shield"],
    health: 4500,
    hitChance: 0.65,
    accuracy: 15,
    style: "melee",
    maxDamage: 800,
    swingIntervalTicks: 8,
    firstSwingDelayTicks: 4,
    returnTicks: 200,
    wanderChance: 0.1,
    wanderTiles: 3,
    noticeTiles: 4,
    leashTiles: 5,
    bone: { item: "heavyBones", chance: BONE_DROP_CHANCE },
    // The toughest enemy leaves its curios more often (#382).
    loot: [
      curioRow(
        [
          ["tarnishedBadge", 6],
          ["visitorLedger", 3],
          ["complaintLetter", 1],
        ],
        3 / 20,
      ),
      coinRow(20, 50),
    ],
  },
  imp: {
    level: 10,
    // Its elite row is what it pinched from passers-by (#385).
    elitePieces: ["gloves", "boots", "ring"],
    health: 1200,
    hitChance: 0.5,
    accuracy: 0,
    style: "melee",
    maxDamage: 300,
    swingIntervalTicks: 6,
    firstSwingDelayTicks: 3,
    returnTicks: 150,
    wanderChance: 0.15,
    wanderTiles: 5,
    noticeTiles: 4,
    leashTiles: 5,
    loot: [
      curioRow([
        ["tinyPitchfork", 6],
        ["spentMatch", 3],
        ["prankList", 1],
      ]),
      coinRow(3, 8),
    ],
  },
  // #238's three hide creatures, on the hide bands 1/10/20. The Tarn Ox is docile: it never
  // fights back, leashes or wanders, so each swing against it is free. Its 200 health is the
  // 2 Hitpoints levels whose kill pays #238's 12 experience, a few hits.
  tarnOx: {
    level: 1,
    beast: true,
    health: 200,
    hitChance: 0,
    accuracy: 0,
    style: "melee",
    maxDamage: 0,
    swingIntervalTicks: 8,
    firstSwingDelayTicks: 4,
    returnTicks: 150,
    wanderChance: 0,
    wanderTiles: 0,
    leashTiles: 0,
    docile: true,
    bone: { item: "bones", chance: BONE_DROP_CHANCE },
    // Every player who damaged it finds its hide (#238).
    loot: [
      { category: "material", chance: 1, items: [{ item: "tarnHide" }] },
      { category: "material", chance: 1, items: [{ item: "rawTarnOx" }] },
      // A free kill, so half the usual curio chance (#382).
      curioRow(
        [
          ["oxBell", 6],
          ["daisyChain", 3],
          ["grudgeList", 1],
        ],
        1 / 20,
      ),
    ],
  },
  // Bristleback and Cinderhorn fight back once hit, like a Spider, but never start a fight,
  // never wander, and chase only a couple of tiles. Their numbers fit their hide bands 10 and
  // 20 (#297), so a player of that band meets a fair fight rather than a few free hits.
  bristleback: {
    level: 10,
    beast: true,
    // Its elite row is hide gear of its band, caught in its bristles (#377).
    elitePieces: ["gloves", "boots", "cape"],
    health: 1400,
    hitChance: 0.4,
    accuracy: 0,
    style: "melee",
    maxDamage: 300,
    swingIntervalTicks: 8,
    firstSwingDelayTicks: 4,
    returnTicks: 150,
    wanderChance: 0,
    wanderTiles: 0,
    leashTiles: 2,
    bone: { item: "bones", chance: BONE_DROP_CHANCE },
    // Every player who damaged it finds its hide (#238).
    loot: [
      { category: "material", chance: 1, items: [{ item: "bristleHide" }] },
      { category: "material", chance: 1, items: [{ item: "rawBristleback" }] },
      curioRow([
        ["bristleBrush", 6],
        ["acornHoard", 3],
        ["tuskPolish", 1],
      ]),
    ],
  },
  cinderhorn: {
    level: 20,
    beast: true,
    // Its elite row is hide gear of its band, caught in its hide (#377).
    elitePieces: ["gloves", "boots", "cape"],
    health: 2600,
    hitChance: 0.5,
    accuracy: 0,
    style: "melee",
    maxDamage: 450,
    swingIntervalTicks: 8,
    firstSwingDelayTicks: 4,
    returnTicks: 200,
    wanderChance: 0,
    wanderTiles: 0,
    leashTiles: 2,
    bone: { item: "heavyBones", chance: BONE_DROP_CHANCE },
    // Every player who damaged it finds its hide (#238).
    loot: [
      { category: "material", chance: 1, items: [{ item: "cinderHide" }] },
      { category: "material", chance: 1, items: [{ item: "rawCinderhorn" }] },
      curioRow([
        ["charredHornTip", 4],
        ["smokeRing", 1],
      ]),
    ],
  },
  // #390: the Grimfells' hide beast, on hide band 30. It fights back only once hit, like the
  // Cinderhorn, and chases only 2 tiles. Its numbers sit between the Cinderhorn's and the Duskite outlaws'.
  screeRam: {
    level: 30,
    beast: true,
    // Its elite row is Duskite hide gear, caught in its hide (#377).
    elitePieces: ["gloves", "boots", "cape"],
    health: 4200,
    hitChance: 0.6,
    accuracy: 10,
    style: "melee",
    maxDamage: 650,
    swingIntervalTicks: 8,
    firstSwingDelayTicks: 4,
    returnTicks: 200,
    wanderChance: 0,
    wanderTiles: 0,
    leashTiles: 2,
    bone: { item: "heavyBones", chance: BONE_DROP_CHANCE },
    // Every player who damaged it finds its hide and a cut (#390).
    loot: [
      { category: "material", chance: 1, items: [{ item: "screeHide" }] },
      { category: "material", chance: 1, items: [{ item: "rawScreeRam" }] },
      curioRow([
        ["hornShaving", 6],
        ["gravelPouch", 3],
        ["headbuttWaiver", 1],
      ]),
    ],
  },
  // The Saltfen's band-40 hide beast (#398).
  saltback: {
    level: 40,
    beast: true,
    health: 6000,
    hitChance: 0.65,
    accuracy: 15,
    style: "melee",
    maxDamage: 850,
    swingIntervalTicks: 8,
    firstSwingDelayTicks: 4,
    returnTicks: 200,
    wanderChance: 0,
    wanderTiles: 0,
    leashTiles: 2,
    retaliatesOnHitOnly: true,
    elitePieces: ["gloves", "boots"],
    bone: { item: "heavyBones", chance: BONE_DROP_CHANCE },
    loot: [
      { category: "material", chance: 1, items: [{ item: "saltbackHide" }] },
      { category: "material", chance: 1, items: [{ item: "rawSaltback" }] },
      curioRow([
        ["saltCrust", 6],
        ["bentEelHook", 3],
        ["tideTable", 1],
      ]),
    ],
  },
  // Phase 13 world content, #394. Each member hits a little lighter than a Cinderhorn.
  briarwolf: {
    level: 20,
    beast: true,
    elitePieces: ["ring", "amulet"],
    health: 2200,
    hitChance: 0.5,
    accuracy: 0,
    style: "melee",
    maxDamage: 350,
    swingIntervalTicks: 8,
    firstSwingDelayTicks: 4,
    returnTicks: 200,
    wanderChance: 0.15,
    wanderTiles: 2,
    noticeTiles: 3,
    leashTiles: 4,
    packSize: 3,
    bone: { item: "bones", chance: BONE_DROP_CHANCE },
    loot: [
      { category: "material", chance: 1, items: [{ item: "briarwolfHide" }] },
      curioRow([
        ["gnawedBuckle", 4],
        ["chewedWarningSign", 1],
      ]),
    ],
  },
  // #395: the deep band's armed people, band 30. Most swing a blade; a few shoot. Both attack
  // on sight at any level, and they sit between the Scree Ram's numbers and the elite's gear tier.
  outlaw: {
    level: 30,
    // Its elite row is Duskite gear taken from its victims, the default set (#377, #395).
    elitePieces: ["sword", "bow", "chestplate", "helmet"],
    health: 4800,
    hitChance: 0.6,
    accuracy: 10,
    style: "melee",
    maxDamage: 700,
    swingIntervalTicks: 8,
    firstSwingDelayTicks: 4,
    returnTicks: 200,
    wanderChance: 0.1,
    wanderTiles: 3,
    noticeTiles: 5,
    leashTiles: 6,
    bone: { item: "heavyBones", chance: BONE_DROP_CHANCE },
    loot: [
      outlawFoodRow,
      outlawGearRow([
        "emberiteSword",
        "brightemberSword",
        "emberiteShield",
        "brightemberShield",
        "emberiteHelmet",
        "brightemberChestplate",
      ]),
      coinRow(24, 58),
      curioRow([
        ["loadedDice", 6],
        ["ransomNote", 3],
        ["misspelledWantedPoster", 1],
      ]),
    ],
  },
  outlawArcher: {
    level: 30,
    elitePieces: ["bow", "chestplate", "helmet"],
    health: 4000,
    hitChance: 0.6,
    accuracy: 10,
    style: "ranged",
    reachTiles: 5,
    maxDamage: 600,
    swingIntervalTicks: 8,
    firstSwingDelayTicks: 4,
    returnTicks: 200,
    wanderChance: 0.1,
    wanderTiles: 3,
    noticeTiles: 6,
    leashTiles: 7,
    bone: { item: "heavyBones", chance: BONE_DROP_CHANCE },
    loot: [
      outlawFoodRow,
      outlawGearRow([
        "charwoodBow",
        "emberiteHelmet",
        "brightemberChestplate",
        "brightemberGloves",
      ]),
      coinRow(20, 50),
      curioRow([
        ["frayedBowstring", 6],
        ["mismatchedFletching", 3],
        ["thirdPlaceRibbon", 1],
      ]),
    ],
  },
};

/**
 * The gate level of the top metal in each enemy's area. Its loot lists gear only below this, so Smithing stays the route to the area's tier (#384).
 */
export const AREA_TIER_LEVEL: Record<EnemyKind, number> = {
  spider: 1,
  thornling: 1,
  fenwing: 1,
  tarnOx: 1,
  gorger: 10,
  bristleback: 10,
  skeleton: 20,
  skeletonMage: 20,
  cairnWarden: 20,
  imp: 20,
  cinderhorn: 20,
  screeRam: 30,
  saltback: 40,
  briarwolf: 20,
  outlaw: 30,
  outlawArcher: 30,
};
