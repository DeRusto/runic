import type {
  VisitAction,
  FireLog,
  GatheringSkill,
  MakeItem,
  ObstacleKind,
  PickpocketTarget,
  StallKind,
  StrongboxKind,
  Tile,
  UtilitySpell,
  VillagerId,
  PotionId,
} from "@runic/shared";
import type { Busy } from "./busy.ts";
import type { AttackAction } from "./playerAttackAction.ts";

/** A click on an obstacle, to walk to whichever end of it is nearer once it applies. */
type CrossObstacle = { kind: "approachingObstacle"; obstacle: ObstacleKind };

/** Walking to `from`, the end of the obstacle the crossing starts at. */
type ApproachObstacle = CrossObstacle & { from: Tile };

/** A crossing under way: it lands on `landing`, or back on `from` if it fails. */
export type Crossing = { obstacle: ObstacleKind; from: Tile; landing: Tile };

/** Praying or offering bones at the shrine on `shrine`, which the player walks next to first. */
export type ShrineAction =
  | { kind: "praying"; shrine: Tile }
  | { kind: "offering"; shrine: Tile; quest?: true };
/** An offering under way: the next bone goes on `nextOfferTick`, set on arrival. */
export type OfferingAction = Extract<ShrineAction, { kind: "offering" }> & {
  nextOfferTick?: number;
};

/**
 * What a player is doing, beyond walking. Fighting, gathering, making and lighting are also
 * their synced `PlayerAction`; the rest show as walking while a path remains, and idle after.
 */
export type UnsyncedAction =
  | { kind: "praying"; shrine: Tile }
  | OfferingAction
  | ApproachObstacle
  | { kind: "burying"; slot: number; item: string; doneTick: number }
  | AttackAction
  | { kind: GatheringSkill; site: string }
  | {
      kind: "visiting";
      villager: VillagerId;
      then?: VisitAction;
    }
  | { kind: "taking"; groundItem: string }
  | { kind: "following"; player: string }
  /** Walking next to `player`, who asked to trade, to open the window on arrival. */
  | { kind: "approachingTrade"; player: string }
  /** One attempt on arrival, once the attempt interval allows (#250). */
  | { kind: "pickpocketing"; target: PickpocketTarget }
  /** One theft on arrival, once the attempt interval allows (#252). */
  | { kind: "stealing"; stall: StallKind }
  /** One attempt on arrival, once the attempt interval allows (#253). */
  | { kind: "opening"; strongbox: StrongboxKind }
  /** One fragment chipped from the burial mound on arrival, once the attempt interval allows. */
  | { kind: "gatheringMound"; mound: Tile }
  /**
   * `item` is a recipe's product or an augmentation (#225), `all` for Make all, and `at` names
   * the fire a range recipe cooks at (#224). `doneTick` stays unset until arrival starts the
   * first wait.
   */
  | {
      kind: "making";
      item: MakeItem;
      all: boolean;
      at?: Tile;
      doneTick?: number;
    }
  /** The log is already burnt: a new click or a death during the lighting loses it (#224). */
  | { kind: "lighting"; log: FireLog; doneTick: number };

/** A click waiting for the next tick, named for the action it starts. */
export type QueuedAction =
  | ShrineAction
  | CrossObstacle
  | { kind: "burying"; slot: number; item: string }
  | { kind: "walking"; to: Tile }
  | { kind: "fighting"; enemy: string }
  | { kind: "gathering"; skill: GatheringSkill; site: string }
  | {
      kind: "visiting";
      villager: VillagerId;
      then?: VisitAction;
    }
  | { kind: "making"; item: MakeItem; all: boolean; at?: Tile }
  | { kind: "lighting"; slot: number }
  | { kind: "taking"; groundItem: string }
  | { kind: "following"; player: string }
  | { kind: "approachingTrade"; player: string }
  | { kind: "pickpocketing"; target: PickpocketTarget }
  | { kind: "stealing"; stall: StallKind }
  | { kind: "opening"; strongbox: StrongboxKind }
  | { kind: "gatheringMound"; mound: Tile }
  /** A utility spell, cast on the tick it applies; `slot` is Coin-turn's item (Magic spec §9). */
  | { kind: "casting"; spell: UtilitySpell; slot: number };

/** What a player's action and timers need that clients don't. */
export type UnsyncedPlayer = {
  path: Tile[];
  nextStepTick: number;
  action?: UnsyncedAction;
  /** Outlives the action, so clicking again can't beat the attempt interval. */
  nextAttemptTick: number;
  nextEatTick: number;
  /** What each healing tick still to come gives, in eating order. Not saved, so leaving loses it (spec §6). */
  healingPool: number[];
  /** A Delicious fish's buff, or none: its fish's per-tick heal, when it next heals and the tick it runs out on. Not saved (spec §6, #221). */
  delicious?: { perTick: number; nextHealTick: number; endTick: number };
  /**
   * A Virtue potion's buff, or none: its Virtue, the tick it runs out on and the health
   * a Fortitude one added, which the hit and Avoidance read from too. Not saved
   * (spec §6, #222).
   */
  potion?: { potion: PotionId; endTick: number; bonus: number };
  /** Drain carried between ticks, in points per `PRAYER_DRAIN_TICKS`, so drain is exact over time. Session only (Prayer spec §5). */
  prayerDrainCarried?: number;
  /** The combat lock runs until this tick. */
  lockEndTick: number;
  /** The last tick a Skeleton Mage's hold keeps the player from stepping, if one landed (#335). Not saved: leaving ends it. */
  heldUntilTick?: number;
  /** A stun or an Agility crossing (#236). Not saved: leaving ends it. */
  busy?: Busy;
  /** The crossing in progress until the busy state ends. Session only. */
  crossing?: Crossing;
  /** Number of obstacles crossed in order in the current lap. Session only. */
  courseProgress?: number;
  respawnTick: number;
  /** Each started quest's progress, by quest id, kept for the save (#231). */
  quests: Map<string, { stage: string; turns: number }>;
  dropped?: boolean;
};
