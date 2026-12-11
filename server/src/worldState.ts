import { schema, t } from "@colyseus/schema";
import {
  GEAR_SLOTS,
  gearCountField,
  SKILLS,
  STACKING_GEAR_SLOTS,
  STARTING_KNIGHT_COLOR,
  STARTING_SKIN_TONE,
  STARTING_RANGED_STANCE,
  STARTING_STANCE,
  type FireLog,
  type KnightColor,
  type SkinTone,
  type PlayerAction,
  type RangedStance,
  type Stance,
} from "@runic/shared";
import { Enemy } from "./enemies.ts";
import { GroundItem } from "./groundItems.ts";

const xpField = () => t.uint32().default(0);
const gearField = () => t.string().default("");
const countField = () => t.uint8().default(0);

/** A player's experience in every skill, one synced field per row in `SKILLS`, so a new skill needs no edit here. Its own schema because Colyseus caps a schema at 64 synced fields (#349). */
export const Skills = schema(
  Object.fromEntries(SKILLS.map(([, field]) => [field, xpField()])) as Record<
    (typeof SKILLS)[number][1],
    ReturnType<typeof xpField>
  >,
  "Skills",
);

/** A player's worn gear: the item id in each gear slot, or "", and how many each stacking slot holds, 0 when empty: 1 for a sword or bow, a stack for throwing knives or arrows (Ranged spec §2). One synced field per slot in `GEAR_SLOTS`, in a schema of its own for the same cap as `Skills` (#349). */
export const Equipment = schema(
  {
    ...(Object.fromEntries(
      GEAR_SLOTS.map((slot) => [slot, gearField()]),
    ) as Record<(typeof GEAR_SLOTS)[number], ReturnType<typeof gearField>>),
    ...(Object.fromEntries(
      STACKING_GEAR_SLOTS.map((slot) => [gearCountField(slot), countField()]),
    ) as Record<
      ReturnType<typeof gearCountField>,
      ReturnType<typeof countField>
    >),
  },
  "Equipment",
);

/** The player's saved shortcuts. Each ability entry is a spell id, item kind or "". */
export const Shortcuts = schema(
  { abilitySlots: t.array("string") },
  "Shortcuts",
);

export const Player = schema(
  {
    username: t.string(),
    x: t.uint8(),
    y: t.uint8(),
    skills: t.ref(Skills),
    shortcuts: t.ref(Shortcuts),
    /** The fraction of a point of Mastery not yet earned, so small gains add up. */
    masteryHundredths: t.uint8().default(0),
    /** Each started quest's id, in the order they were started (#231). */
    quests: t.array("string"),
    /** Parallel to `quests`: the stage it's on, or "done" (#231). */
    questStages: t.array("string"),
    /** The quest points finished quests have awarded (#231). */
    questPoints: t.uint16().default(0),
    /** Whether the player knows the veins' strange material for rune essence, taught by Odo's second quest (#232). */
    identifiesEssence: t.boolean().default(false),
    /** In any order; the sheet's order decides how they show. */
    pinnedSkills: t.array("string"),
    /** The shortcuts this player has rigged with a rope, which stay open for them for good (Agility spec §3). */
    riggedShortcuts: t.array("string"),
    /** Where melee experience goes (melee rework spec §3). */
    stance: t.string<Stance>().default(STARTING_STANCE),
    /** Where ranged experience goes, and the reach and fire rate a shot takes (Ranged spec §6). */
    rangedStance: t.string<RangedStance>().default(STARTING_RANGED_STANCE),
    /** The combat spell a staff casts, a `CombatSpell`, or "" for none picked (Magic spec §5). */
    combatSpell: t.string().default(""),
    /** The color of the player's Knight, which everyone sees. */
    knightColor: t.string<KnightColor>().default(STARTING_KNIGHT_COLOR),
    /** The skin tone of the player's Knight, which everyone sees. */
    skinTone: t.string<SkinTone>().default(STARTING_SKIN_TONE),
    health: t.uint16(),
    maxHealth: t.uint16(),
    prayerPoints: t.uint16(),
    /** The active prayers' ids, which everyone sees as a mark over the player. Not saved, so logging out turns them off (Prayer spec §5). */
    prayers: t.array("string"),
    inventory: t.array("string"),
    /** Parallel to `inventory`: how many in each slot, 0 for an empty one. */
    inventoryCounts: t.array("uint32"),
    tools: t.array("string"),
    /** Like `inventory`, `BANK_SLOTS` long. Tagged for views: the room adds each player to their own view only, so nobody else sees it. */
    bank: t.array("string").view(),
    /** Parallel to `bank`, and uncapped. */
    bankCounts: t.array("uint32").view(),
    equipment: t.ref(Equipment),
    /** The id of the enemy this player is after, or "". */
    target: t.string().default(""),
    action: t.string<PlayerAction>().default(""),
    dead: t.boolean().default(false),
  },
  "Player",
);

export const Bush = schema({ picksLeft: t.uint8() }, "Bush");

export const Vein = schema({ minesLeft: t.uint8() }, "Vein");

export const Tree = schema({ chopsLeft: t.uint8() }, "Tree");

export const FishingSpot = schema({ catchesLeft: t.uint8() }, "FishingSpot");

/** A fire a player has lit, keyed in state by its tile: the log it burns, which sets its tier, and the tick it despawns on (#224). */
export const Fire = schema(
  { log: t.string<FireLog>(), endTick: t.uint32() },
  "Fire",
);

/**
 * Jory, the travelling pedlar (#391): world state every player shares, never on `Player`. Where he
 * stands, which arrival this is, and his barter list for this stay as four parallel arrays: what
 * each swap asks of the player and how many, and what it gives and how many. Rebuilt on start, so never saved.
 */
export const Traveller = schema(
  {
    /** His stop, a `JoryStop`, or "" in a region without one. */
    stop: t.string().default(""),
    x: t.uint8().default(0),
    y: t.uint8().default(0),
    /** How many times he has arrived since the server started, so a barter click names the list it saw. */
    arrival: t.uint32().default(0),
    gives: t.array("string"),
    giveCounts: t.array("uint32"),
    gets: t.array("string"),
    getCounts: t.array("uint32"),
  },
  "Traveller",
);

export const SITE_SCHEMAS = {
  bushes: Bush,
  veins: Vein,
  trees: Tree,
  fishingSpots: FishingSpot,
};

export const WorldState = schema(
  {
    tick: t.uint32().default(0),
    players: t.map(Player),
    enemies: t.map(Enemy),
    bushes: t.map(Bush),
    veins: t.map(Vein),
    trees: t.map(Tree),
    fishingSpots: t.map(FishingSpot),
    /** Every burning fire, keyed by its tile, visible to everyone (#224). */
    fires: t.map(Fire),
    /** Tagged for views: the room adds each one to the views of the players who can see it. */
    groundItems: t.map(GroundItem).view(),
    /** The general store's shelf, the same for every player: item ids, and parallel to them how many. */
    shelf: t.array("string"),
    shelfCounts: t.array("uint32"),
    /** Where Jory stands and what he barters this stay (#391). */
    jory: t.ref(Traveller),
  },
  "WorldState",
);
