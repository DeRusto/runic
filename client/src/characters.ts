import {
  GATHERING,
  GATHERING_SKILLS,
  rangedWeaponOf,
  wieldsStaff,
  TICK_MS,
  WALK_TICKS_PER_TILE,
  type EnemyKind,
  type GatheringSkill,
  type MarkId,
  type Tile,
  type VillagerId,
} from "@runic/shared";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { knightMaps } from "./appearance.ts";
import { GLOW_INTENSITY, TIER_LOOKS, type TierLook } from "./tierLooks.ts";

const HEIGHT = 1.15;
const CROSSFADE_S = 0.12;
const TURN_RATE = 14;
const SLIDE_MS = WALK_TICKS_PER_TILE * TICK_MS;
// A little past the slide, so a slightly late patch for the next step doesn't flicker to Idle_A mid-walk.
const RUN_HOLD_MS = SLIDE_MS + 60;

// A step starting this long after a one-shot means walking away from it, not arriving with it.
const SAME_MOMENT_MS = 100;
const FLASH_MS = 140;
const NUDGE = 0.18;
const NUDGE_DECAY = 9;
const SINK_SPEED = 0.5;
const SINK_DEPTH = 1;
const GROW_SPEED = 2;

const PLAYER_GAIT = {
  idle: "Idle_A",
  move: "Running_A",
  moveSpeed: 2,
  fight: "Melee_Unarmed_Idle",
};
export const SPIDER_GAIT = {
  idle: "Spider_Idle",
  move: "Spider_Walk",
  moveSpeed: 2.9,
  fight: "Spider_Idle",
};

/** The Imp's clips, as the Universal Animation Library names them. */
const IMP_GAIT = {
  idle: "Idle_Loop",
  move: "Jog_Fwd_Loop",
  moveSpeed: 1.5,
  fight: "Idle_Loop",
};

/** The hide creatures' clips, as Quaternius's Ultimate Animated Animals names them (#238). They stand rather than walk. */
const CREATURE_GAIT = {
  idle: "Idle",
  move: "Walk",
  moveSpeed: 1,
  fight: "Idle",
};

const CHARACTERS = ["Knight", "Barbarian"] as const;
/** The worn clothes with a model, each skinned to the Adventurer's rig and named by its item id. */
export const CLOTHES = ["leafTunic", "brownPants", "burlapBoots"] as const;
const CLIP_PACKS = [
  "Rig_Medium_General",
  "Rig_Medium_MovementBasic",
  "Rig_Medium_CombatMelee",
  "Rig_Medium_Tools",
];
/** Tools whose model faces the other way from the pickaxe, turned about the handle to sit right in the hand. */
const TOOL_TURN: Readonly<Record<string, number>> = { axe: Math.PI };
/** Tools with no model to show in hand. */
const NO_MODEL: ReadonlySet<string> = new Set(["rod"]);
// Not the tool's own name: a villager's model holds a node of that name (Odo's hammer, Bram's axe), and it must never hide.
const inHand = (tool: string) => `${tool} in hand`;
/** Each gathering skill whose tool shows in hand, with that tool. */
const HELD_TOOLS = GATHERING_SKILLS.flatMap((skill) => {
  const { tool } = GATHERING[skill];
  return tool && !NO_MODEL.has(tool) ? [[skill, tool] as const] : [];
});
const HAMMER = inHand("hammer");

const {
  copper: COPPER,
  bronze: BRONZE,
  iron: IRON,
  steel: STEEL,
  emberite: EMBERITE,
  brightember: BRIGHTEMBER,
  duskite: DUSKITE,
} = TIER_LOOKS;
/** Each tier's model and colour in hand, by item id (spec §7). Later tiers can reuse a model with their own colours. */
const GEAR_LOOKS: Record<string, TierLook & { file: string; hand: string }> = {
  copperSword: { file: "sword_A", hand: "handslotr", ...COPPER },
  bronzeSword: { file: "sword_A", hand: "handslotr", ...BRONZE },
  ironSword: { file: "sword_B", hand: "handslotr", ...IRON },
  steelSword: { file: "sword_B", hand: "handslotr", ...STEEL },
  emberiteSword: { file: "sword_C", hand: "handslotr", ...EMBERITE },
  brightemberSword: { file: "sword_C", hand: "handslotr", ...BRIGHTEMBER },
  duskiteSword: { file: "sword_C", hand: "handslotr", ...DUSKITE },
  copperShield: { file: "shield_A", hand: "handslotl", ...COPPER },
  bronzeShield: { file: "shield_A", hand: "handslotl", ...BRONZE },
  ironShield: { file: "shield_B", hand: "handslotl", ...IRON },
  steelShield: { file: "shield_B", hand: "handslotl", ...STEEL },
  emberiteShield: { file: "shield_C", hand: "handslotl", ...EMBERITE },
  brightemberShield: { file: "shield_C", hand: "handslotl", ...BRIGHTEMBER },
  duskiteShield: { file: "shield_C", hand: "handslotl", ...DUSKITE },
};

/** Between swings, holding anything. Holding nothing is the gait's own fight stance. */
const ARMED_STANCE = "Melee_Blocking";
const ARMED_SWINGS = [
  { clip: "Melee_1H_Attack_Chop", contactMs: 580 },
  { clip: "Melee_1H_Attack_Slice_Diagonal", contactMs: 420 },
  { clip: "Melee_1H_Attack_Stab", contactMs: 380 },
];
const UNARMED_SWING = {
  clip: "Melee_Unarmed_Attack_Punch_A",
  contactMs: 550,
};
/**
 * A bow shot: the cast's overhand release, as the adventurer every player wears has no bow clip,
 * with the blow landing at the enemy once the arrow has flown (Ranged spec §4). Not the General
 * pack's Throw: the adventurer plays only its own clips.
 */
const BOW_SHOT = { clip: "Fishing_Cast", contactMs: 1000 };
/** A cast: the staff raised to send the spell, with the blow landing at the enemy as a shot's does (Magic spec §5). */
const STAFF_CAST = { clip: "Use_Item", contactMs: 700 };
/** A blocked hit (spec §7). */
export const BLOCK_CLIP = "Melee_Block_Hit";
/** The clips that bring out what's worn, even with no fight going on. */
const GEAR_CLIPS = new Set(
  [...ARMED_SWINGS, UNARMED_SWING].map(({ clip }) => clip).concat(BLOCK_CLIP),
);

/** FNV-1a, mixed, as its low bits just follow the input's. */
function hashOf(text: string) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  }
  return (hash ^ (hash >>> 15)) >>> 0;
}

/** Which character a player is follows from their name alone, so nothing about it is stored. */
export function characterFor(name: string) {
  return CHARACTERS[hashOf(name) & 1];
}

/** The swing for a tick. It comes from the id and tick alone, so every viewer picks the same one. */
export function armedSwing(id: string, tick: number) {
  return ARMED_SWINGS[hashOf(`${id}:${tick}`) % ARMED_SWINGS.length]!;
}

/** A swing follows the weapon, so a shield with no sword punches (spec §7), a bow shoots and a staff casts. */
export function swingFor(weapon: string, id: string, tick: number) {
  if (wieldsStaff({ weapon })) return STAFF_CAST;
  if (rangedWeaponOf({ weapon })) return BOW_SHOT;
  return weapon ? armedSwing(id, tick) : UNARMED_SWING;
}

/** How a model is sized: to a height, or by its wide side across the tile. */
type EnemyFit = { height: number } | { width: number };

/**
 * How each enemy looks and moves on the client. `file` is its model, sized by `fit`. Its clips
 * are its own model's or the players' shared packs.
 * `held` lists models put in hand slots, and `armed` keeps it out in every stance. The
 * clips it plays that aren't in its gait follow, and `hit` is played when a blow lands, if any.
 */
type EnemyLook = {
  name?: string;
  file: string;
  repaintAtlas?: (map: THREE.Texture) => THREE.Texture;
  fit: EnemyFit;
  clips: "own" | "players";
  gait?: typeof PLAYER_GAIT;
  held?: { file: string; slot: string }[];
  armed?: true;
  swing: (id: string, tick: number) => { clip: string; contactMs: number };
  death: string;
  hit?: string;
  returns: "reappear" | "respawn";
};

/** The Bull's headbutt, as Bristleback and Cinderhorn bite back: its one second lands near the middle. */
const HEADBUTT = () => ({ clip: "Attack_Headbutt", contactMs: 450 });

/** #238's hide creatures: they stand, and a dying one falls into the ground like a Spider does, then grows back. Only Bristleback and Cinderhorn swing, set on their rows. */
const DOCILE = {
  clips: "own",
  gait: CREATURE_GAIT,
  swing: () => ({ clip: "Idle", contactMs: 0 }),
  death: "Death",
  returns: "reappear",
} as const;

export const ENEMY_LOOKS: Record<EnemyKind, EnemyLook> = {
  spider: {
    file: "Spider.glb",
    fit: { width: 1.1 },
    clips: "own",
    gait: SPIDER_GAIT,
    swing: () => ({ clip: "Spider_Attack", contactMs: 450 }),
    death: "Spider_Death",
    returns: "reappear",
  },
  thornling: {
    name: "Thornling",
    file: "Thornling.glb",
    fit: { height: HEIGHT * 0.45 },
    clips: "own",
    gait: { idle: "Idle", move: "Walk", moveSpeed: 1.5, fight: "Idle" },
    swing: () => ({ clip: "Bite_InPlace", contactMs: 650 }),
    hit: "HitRecieve",
    death: "Death",
    returns: "reappear",
  },
  fenwing: {
    name: "Fenwing",
    file: "Fenwing.glb",
    fit: { height: HEIGHT * 0.72 },
    clips: "own",
    gait: { idle: "idle", move: "walk", moveSpeed: 1.5, fight: "idle" },
    swing: () => ({ clip: "attack", contactMs: 350 }),
    hit: "hit",
    death: "dead",
    returns: "reappear",
  },
  gorger: {
    name: "Gorger",
    file: "Gorger.glb",
    fit: { width: 1.25 },
    clips: "own",
    gait: {
      idle: "Slime_Idle",
      move: "Slime_Walk",
      moveSpeed: 1.4,
      fight: "Slime_Idle",
    },
    swing: () => ({ clip: "Slime_Attack", contactMs: 330 }),
    hit: "Slime_Hit",
    death: "Slime_Death",
    returns: "reappear",
  },
  // On the players' rig, so it shares their clips (spec D16), with its blade always out.
  skeleton: {
    file: "Skeleton_Warrior.glb",
    fit: { height: HEIGHT },
    clips: "players",
    held: [{ file: "Skeleton_Blade.gltf", slot: "handslotr" }],
    armed: true,
    swing: armedSwing,
    death: "Death_A",
    hit: "Hit_A",
    returns: "respawn",
  },
  // Runestone Hollow's: the Mage on the Skeleton's rig with its staff always out, and the Imp
  // with the Universal Animation Library's clips baked into its model.
  skeletonMage: {
    file: "Skeleton_Mage.glb",
    fit: { height: HEIGHT },
    clips: "players",
    held: [{ file: "Skeleton_Staff.gltf", slot: "handslotr" }],
    armed: true,
    // The staff uses the same overhand release as a bow shot.
    swing: () => BOW_SHOT,
    death: "Death_A",
    hit: "Hit_A",
    returns: "respawn",
  },
  cairnWarden: {
    name: "Cairn warden",
    file: "CairnWarden.glb",
    fit: { height: HEIGHT * 1.15 },
    clips: "players",
    gait: {
      idle: "Idle_B",
      move: "Walking_B",
      moveSpeed: 1.8,
      fight: "Melee_Blocking",
    },
    held: [
      { file: "Skeleton_Axe.gltf", slot: "handslotr" },
      { file: "Skeleton_Shield_Large_A.gltf", slot: "handslotl" },
    ],
    armed: true,
    swing: () => ({ clip: "Melee_1H_Attack_Chop", contactMs: 580 }),
    hit: "Hit_B",
    death: "Death_B",
    returns: "respawn",
  },
  imp: {
    file: "Imp.glb",
    fit: { height: HEIGHT * 0.7 },
    clips: "own",
    gait: IMP_GAIT,
    swing: () => ({ clip: "Punch_Jab", contactMs: 350 }),
    death: "Death01",
    hit: "Hit_Chest",
    // Imp.glb has no Spawn_Ground clip, so it scales back up like the Spider.
    returns: "reappear",
  },
  // The Ultimate Animated Animals Bull, as a black ox, with that pack's flinch.
  tarnOx: {
    ...DOCILE,
    file: "TarnOx.glb",
    fit: { width: 1.5 },
    hit: "Idle_HitReact1",
  },
  // The owner's Meshy creatures, rigged in Blender on the Ultimate Animated Animals Bull's
  // skeleton, which brings that pack's clips with it: a flinch, and a headbutt for biting back.
  bristleback: {
    ...DOCILE,
    file: "Bristleback.glb",
    fit: { width: 1.1 },
    swing: HEADBUTT,
    hit: "Idle_HitReact1",
  },
  cinderhorn: {
    ...DOCILE,
    file: "Cinderhorn.glb",
    fit: { width: 1.4 },
    swing: HEADBUTT,
    hit: "Idle_HitReact1",
  },
  // Gobkit's Goat from Free Animal Pack Vol. 2 (CC0, like the Vol. 5 pack's licence beside it), its one baked track split into idle, walk, attack and dead (#390).
  screeRam: {
    file: "ScreeRam.glb",
    fit: { width: 1.2 },
    clips: "own",
    gait: { idle: "idle", move: "walk", moveSpeed: 1.5, fight: "idle" },
    swing: () => ({ clip: "attack", contactMs: 600 }),
    death: "dead",
    returns: "reappear",
  },
  saltback: {
    name: "Saltback",
    file: "Saltback.glb",
    fit: { width: 1.65 },
    clips: "own",
    gait: { idle: "idle", move: "walk", moveSpeed: 1.5, fight: "idle" },
    swing: () => ({ clip: "attack", contactMs: 550 }),
    death: "dead",
    returns: "reappear",
  },
  briarwolf: {
    name: "Briarwolf",
    file: "Briarwolf.glb",
    fit: { width: 1.2 },
    clips: "own",
    gait: {
      idle: "AnimalArmature|Idle",
      move: "AnimalArmature|Walk",
      moveSpeed: 1.5,
      fight: "AnimalArmature|Idle_2_HeadLow",
    },
    swing: () => ({ clip: "AnimalArmature|Attack", contactMs: 450 }),
    hit: "AnimalArmature|Idle_HitReact_Left",
    death: "AnimalArmature|Death",
    returns: "reappear",
  },
  // #395: hooded outlaws in the Rogue's cloak on the players' rig; the melee one carries a blade, the archer shoots empty-handed as no bow model is committed.
  outlaw: {
    name: "Outlaw",
    file: "Rogue_Hooded.glb",
    repaintAtlas: darkRogueAtlas,
    fit: { height: HEIGHT },
    clips: "players",
    held: [{ file: "sword_A.gltf", slot: "handslotr" }],
    armed: true,
    swing: armedSwing,
    death: "Death_A",
    hit: "Hit_A",
    returns: "reappear",
  },
  outlawArcher: {
    name: "Outlaw archer",
    file: "Rogue_Hooded.glb",
    repaintAtlas: darkRogueAtlas,
    fit: { height: HEIGHT },
    clips: "players",
    swing: () => BOW_SHOT,
    death: "Death_A",
    hit: "Hit_A",
    returns: "reappear",
  },
};

/** Gives every elite a name, including kinds that have no ordinary pointer label. */
export function eliteNameOf(kind: EnemyKind) {
  const name =
    ENEMY_LOOKS[kind].name ??
    kind[0]!.toUpperCase() + kind.slice(1).replace(/[A-Z]/g, " $&");
  return `Elite ${name}`;
}

/** A model standing on a schema tile: slides between tiles, faces its way, and plays its clips. */
export class Figure {
  readonly mixer: THREE.AnimationMixer;
  private from: THREE.Vector3;
  private to: THREE.Vector3;
  private slideStart = -Infinity;
  private slideMs = SLIDE_MS;
  private crossingStart?: THREE.Vector3;
  private yaw = 0;
  private lastFrame = 0;
  private running = false;
  private current?: THREE.AnimationAction;
  private base: string;
  private shot?: THREE.AnimationAction;
  private shotFrame = 0;
  private held = false;
  private sinks = false;
  private sinking = false;
  private sunk = 0;
  private growth = 1;
  private readonly fullScale: number;
  private readonly fittedY: number;
  private sizeMultiplier = 1;
  private kick = new THREE.Vector3();
  private flashTimer?: ReturnType<typeof setTimeout>;
  /** The tile of whoever this figure is fighting. It sets the stance, and faces them between moves. */
  fightTile?: Tile;
  /** What the clip playing now attacks, set by `face`. */
  private attackAt?: Tile;
  /** The synced action, so a gathering tool stays in hand between attempts. */
  action = "";
  private tools: [GatheringSkill, THREE.Object3D][] = [];
  /** The station it's working at. It faces the tile between moves, and `hammer` stays in hand between items. */
  work?: { tile: Tile; hammer: boolean };
  private hammer?: THREE.Object3D;
  /** The item ids worn, "" for none. They show in hand in a fight, and set the stance. */
  weapon = "";
  shield = "";
  /** Takes the armed stance whatever is worn: a Skeleton's blade is part of its model, not gear. */
  alwaysArmed = false;
  private gear: [item: string, model: THREE.Object3D][] = [];
  /** The body, legs and feet item ids worn. Each with a model shows; the rest of CLOTHES hide. */
  clothes: string[] = [];
  private clothing: THREE.Object3D[];
  /** Set on a player's Knight alone: repaints it in this color and skin tone when either changes. */
  setLook?: (color: string, skin: string) => void;
  /** Materials this figure alone owns, to free when it leaves; shared ones and textures stay. */
  ownMaterials: THREE.Material[] = [];

  constructor(
    readonly tile: Tile,
    readonly model: THREE.Object3D,
    private clips: Map<string, THREE.AnimationClip>,
    private gait = PLAYER_GAIT,
  ) {
    model.position.set(tile.x, model.position.y, tile.y);
    this.from = model.position.clone();
    this.to = model.position.clone();
    this.fullScale = model.scale.x;
    this.fittedY = model.position.y;
    for (const [skill, name] of HELD_TOOLS) {
      const tool = model.getObjectByName(inHand(name));
      if (tool) this.tools.push([skill, tool]);
    }
    this.hammer = model.getObjectByName(HAMMER);
    this.clothing = CLOTHES.flatMap(
      (name) => model.getObjectByName(name) ?? [],
    );
    for (const item of Object.keys(GEAR_LOOKS)) {
      const held = model.getObjectByName(item);
      if (held) this.gear.push([item, held]);
    }
    this.mixer = new THREE.AnimationMixer(model);
    this.base = gait.idle;
    this.play(gait.idle);
    this.mixer.addEventListener("finished", ({ action }) => {
      if (action !== this.shot) return;
      if (this.held) this.sinking = this.sinks;
      else this.endShot();
    });
  }

  play(
    name: string,
    speed = 1,
    loop: THREE.AnimationActionLoopStyles = THREE.LoopRepeat,
  ) {
    const next = this.mixer.clipAction(this.clips.get(name)!);
    next.reset().setEffectiveTimeScale(speed).setLoop(loop, Infinity).play();
    // Clamped, so a finished one-shot holds its last pose while it fades out.
    next.clampWhenFinished = loop === THREE.LoopOnce;
    if (this.current && this.current !== next) {
      next.crossFadeFrom(this.current, CROSSFADE_S);
    }
    this.current = next;
  }

  /** Dead since before we saw it, so the fall is over: its death clip's last pose, held. */
  alreadyDown(clip: string) {
    this.once(clip, 1, true);
    this.current!.time = this.clips.get(clip)!.duration;
  }

  /** Dead and sunk since before we saw it, so only its return is still to come. */
  alreadyGone(clip: string) {
    this.alreadyDown(clip);
    this.model.visible = false;
  }

  /** Plays a clip once over the gait's clips, then goes back to them, or stays on it with `held`. */
  once(name: string, speed = 1, held = false) {
    this.play(name, speed, THREE.LoopOnce);
    this.shot = this.current;
    this.shotFrame = this.lastFrame;
    this.held = held;
  }

  /** `once`, sped up if the clip wouldn't fit in `withinMs`. Returns how long it will take. */
  onceWithin(name: string, withinMs: number) {
    const ms = this.clips.get(name)!.duration * 1000;
    const speed = Math.max(1, ms / withinMs);
    this.once(name, speed);
    return ms / speed;
  }

  get playingOnce() {
    return this.shot !== undefined;
  }

  /** On a death clip, from `once` with `held` until `respawn` or `reappear`. */
  get downed() {
    return this.held;
  }

  /** Walking, including a step the patch has brought but no frame has shown yet. */
  get moving() {
    const { tile, to } = this;
    return this.running || tile.x !== to.x || tile.y !== to.z;
  }

  private endShot() {
    this.shot = undefined;
    this.attackAt = undefined;
    this.playBase();
  }

  private playBase() {
    this.play(
      this.base,
      this.base === this.gait.move ? this.gait.moveSpeed : 1,
    );
  }

  /** Holds a death clip, then sinks out of sight. */
  dieAndSink(clip: string) {
    this.once(clip, 1, true);
    this.sinks = true;
  }

  /** Jumps to its tile, wherever it died, and lets go of the death clip. */
  private backOnTile() {
    const { to, tile } = this;
    to.set(tile.x, to.y, tile.y);
    this.from.copy(to);
    this.slideStart = -Infinity;
    this.shot = undefined;
    this.attackAt = undefined;
    this.held = this.sinks = this.sinking = false;
    this.sunk = 0;
  }

  /** Back from the dead, rising from the ground. A Skeleton has sunk from sight first. */
  respawn() {
    this.backOnTile();
    this.model.visible = true;
    this.once("Spawn_Ground");
  }

  /** Lands from a teleport: on its new tile at once, rising from the ground, with no walk there (Magic spec §9). */
  teleport() {
    this.backOnTile();
    this.once("Spawn_Ground");
  }

  /** A Spider back from the dead, scaling up. */
  reappear() {
    this.backOnTile();
    this.growth = 0;
    this.model.visible = true;
    this.playBase();
  }

  /** Changes the fitted size while preserving the current return animation. */
  setSizeMultiplier(multiplier: number) {
    // The initial fit offsets the model's origin so its base rests on the tile.
    const dy = this.fittedY * (multiplier - this.sizeMultiplier);
    this.from.y += dy;
    this.to.y += dy;
    this.model.position.y += dy;
    this.sizeMultiplier = multiplier;
    this.model.scale.setScalar(this.fullScale * multiplier * this.growth);
  }

  /** A red flash. The materials must be this figure's own. */
  flash() {
    const paint = (hex: number) =>
      this.model.traverse((o) => {
        if (o instanceof THREE.Mesh) o.material.emissive?.setHex(hex);
      });
    paint(0xb30d0d);
    clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => paint(0), FLASH_MS);
  }

  /** A small shove away from whoever hit it, gone in a moment. */
  nudgeFrom({ x, y }: Tile) {
    this.kick
      .set(this.tile.x - x, 0, this.tile.y - y)
      .normalize()
      .multiplyScalar(NUDGE);
  }

  /** Faces `at` while the attack's clip plays, for an attack whose target the fight may already have cleared. */
  face(at: Tile) {
    this.attackAt = { x: at.x, y: at.y };
  }

  /** Call once a frame, with the frame's timestamp in ms. */
  update(now: number, crossing?: { landing: Tile; ms: number }) {
    const { tile, model, from, to, fightTile } = this;
    const faces =
      fightTile ?? this.work?.tile ?? (this.shot ? this.attackAt : undefined);
    const destination = crossing?.landing ?? tile;
    const dx = destination.x - to.x;
    const dz = destination.y - to.z;
    if (dx || dz) {
      from.copy(model.position);
      to.set(destination.x, to.y, destination.y);
      this.slideStart = now;
      this.slideMs = crossing?.ms ?? SLIDE_MS;
      // The final step onto the start and the crossing can arrive in the same patch.
      this.crossingStart =
        crossing && (from.x !== tile.x || from.z !== tile.y)
          ? new THREE.Vector3(tile.x, to.y, tile.y)
          : undefined;
      this.yaw = Math.atan2(dx, dz);
    } else if (
      faces &&
      now - this.slideStart >= this.slideMs &&
      (faces.x !== tile.x || faces.y !== tile.y)
    ) {
      this.yaw = Math.atan2(faces.x - tile.x, faces.y - tile.y);
    }
    const elapsed = now - this.slideStart;
    const start = this.crossingStart;
    if (start && elapsed < TICK_MS) {
      model.position.lerpVectors(from, start, elapsed / TICK_MS);
      this.yaw = Math.atan2(start.x - from.x, start.z - from.z);
    } else if (start) {
      const progress = (elapsed - TICK_MS) / (this.slideMs - TICK_MS);
      model.position.lerpVectors(start, to, Math.min(progress, 1));
      if (!faces || elapsed < this.slideMs)
        this.yaw = Math.atan2(to.x - start.x, to.z - start.z);
    } else {
      model.position.lerpVectors(from, to, Math.min(elapsed / this.slideMs, 1));
    }

    const running =
      now - this.slideStart < this.slideMs + RUN_HOLD_MS - SLIDE_MS;
    const walkingOff =
      running &&
      !this.running &&
      !this.held &&
      now - this.shotFrame > SAME_MOMENT_MS;
    this.running = running;
    const base = running
      ? this.gait.move
      : fightTile
        ? this.alwaysArmed || this.weapon || this.shield
          ? ARMED_STANCE
          : this.gait.fight
        : this.gait.idle;
    const baseChanged = base !== this.base;
    this.base = base;
    if (this.shot && walkingOff) this.endShot();
    else if (baseChanged && !this.shot) this.playBase();

    // Off the clip too, since a success ends the action while its clip still plays.
    const clip = this.shot?.getClip().name;
    for (const [skill, tool] of this.tools)
      tool.visible =
        clip === GATHERING[skill].clip || (this.action === skill && !running);
    if (this.hammer)
      this.hammer.visible =
        clip === "Hammering" || (!!this.work?.hammer && !running);
    // Off the swing too, since the killing blow ends the fight while its clip still plays.
    const inFight =
      !this.held &&
      !this.tools.some(([, tool]) => tool.visible) &&
      !this.hammer?.visible &&
      // An attack `face` set counts too: a bow's cast is also Fishing's clip, which shows nothing.
      (GEAR_CLIPS.has(clip!) ||
        (!!clip && !!this.attackAt) ||
        (!!fightTile && !running));
    for (const [item, held] of this.gear)
      held.visible = inFight && (item === this.weapon || item === this.shield);
    for (const piece of this.clothing)
      piece.visible = this.clothes.includes(piece.name);

    const dt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    this.mixer.update(dt);

    const turn = this.yaw - model.rotation.y;
    model.rotation.y +=
      Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * TURN_RATE);

    this.kick.multiplyScalar(Math.max(0, 1 - dt * NUDGE_DECAY));
    model.position.add(this.kick);
    if (this.sinking) {
      this.sunk += dt * SINK_SPEED;
      model.position.y -= this.sunk;
      if (this.sunk > SINK_DEPTH) model.visible = false;
    }
    if (this.growth < 1) {
      this.growth = Math.min(1, this.growth + dt * GROW_SPEED);
      model.scale.setScalar(this.fullScale * this.sizeMultiplier * this.growth);
    }
  }
}

/**
 * Binds each of CLOTHES to the Adventurer's own skeleton, beside its body, in a group named by the
 * item id, so every clone carries them and the outline added under the group hides with it.
 */
function wearOn(adventurer: THREE.Object3D, clothes: GLTF[]) {
  let body: THREE.SkinnedMesh | undefined;
  adventurer.traverse((o) => {
    if (o instanceof THREE.SkinnedMesh) body ??= o;
  });
  clothes.forEach(({ scene }, i) => {
    const group = new THREE.Group();
    group.name = CLOTHES[i]!;
    group.visible = false;
    const meshes: THREE.SkinnedMesh[] = [];
    scene.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh) meshes.push(o);
    });
    for (const mesh of meshes) {
      // The clothes were exported from the Adventurer's rig, so their vertices share its body's space.
      mesh.bind(body!.skeleton, body!.bindMatrix);
      mesh.castShadow = true;
      group.add(mesh);
    }
    body!.parent!.add(group);
  });
}

function fit(model: THREE.Object3D, scaleFor: (size: THREE.Vector3) => number) {
  // A skinned mesh's box comes from its bones, so they must be current before measuring.
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    if (o instanceof THREE.SkinnedMesh) o.skeleton.update();
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });
  const box = new THREE.Box3().setFromObject(model);
  const scale = scaleFor(box.getSize(new THREE.Vector3()));
  model.scale.setScalar(scale);
  model.position.y = -box.min.y * scale;
}

const VISIBLE_BODY = 1;

// Only where something is in front (GreaterDepth), brightest at the model's edges, each pixel once.
const seeThroughMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  depthFunc: THREE.GreaterDepth,
  stencilWrite: true,
  stencilRef: VISIBLE_BODY,
  stencilFunc: THREE.NotEqualStencilFunc,
  stencilZPass: THREE.ReplaceStencilOp,
  vertexShader: /* glsl */ `
    #include <common>
    #include <skinning_pars_vertex>
    varying vec3 viewNormal;
    void main() {
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      viewNormal = normalize(normalMatrix * objectNormal);
      #include <begin_vertex>
      #include <skinning_vertex>
      #include <project_vertex>
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 viewNormal;
    void main() {
      // The camera is orthographic, so it looks down view space's z everywhere.
      float edge = 1.0 - abs(normalize(viewNormal).z);
      gl_FragColor = vec4(vec3(1.0), 0.08 + 0.6 * edge * edge);
    }`,
});

/** Shows a soft outline of the model wherever something hides it, by a second draw of each of its meshes. */
export function addSeeThroughOutline(model: THREE.Object3D) {
  const meshes: THREE.Mesh[] = [];
  model.traverse((o) => {
    if (o instanceof THREE.Mesh) meshes.push(o);
  });
  for (const mesh of meshes) {
    Object.assign(mesh.material, {
      stencilWrite: true,
      stencilRef: VISIBLE_BODY,
      stencilZPass: THREE.ReplaceStencilOp,
    });
    // After the scenery, or it marks pixels a tree then paints over.
    mesh.renderOrder = 1;
    const outline = mesh.clone(false);
    outline.material = seeThroughMaterial;
    outline.castShadow = false;
    mesh.parent!.add(outline);
  }
}

const load = (file: string) =>
  new GLTFLoader().loadAsync(`/models/${file}.glb`);
const loadGltf = (file: string) =>
  new GLTFLoader().loadAsync(`/models/${file}.gltf`);
const castShadows = (model: THREE.Object3D) =>
  model.traverse((o) => (o.castShadow = o instanceof THREE.Mesh));

/** Fetches a model by its path under /models, file extension and all. */
export type LoadModel = (path: string) => Promise<GLTF>;
const fetchModel: LoadModel = (path) =>
  new GLTFLoader().loadAsync(`/models/${path}`);

let clipsLoaded: Promise<Map<string, THREE.AnimationClip>> | undefined;
/** The clip packs, loaded once for everyone who shares them. */
const loadClips = (loadModel: LoadModel = fetchModel) =>
  (clipsLoaded ??= Promise.all(
    CLIP_PACKS.map((pack) => loadModel(`${pack}.glb`)),
  ).then(
    (packs) =>
      new Map(packs.flatMap((pack) => pack.animations).map((c) => [c.name, c])),
  ));

/** A tint multiplies, so the pack's dark blue blades would stay dark: it goes over a grey copy of the atlas. */
function greyVersion(map: THREE.Texture) {
  const image = map.image as ImageBitmap;
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d")!;
  // shortcut: a browser without canvas filters (Safari) tints the unchanged atlas, so go per pixel if anyone plays there.
  context.filter = "grayscale(1) brightness(1.5)";
  context.drawImage(image, 0, 0);
  const grey = new THREE.CanvasTexture(canvas);
  grey.flipY = map.flipY;
  grey.colorSpace = map.colorSpace;
  return grey;
}

function darkRogueAtlas(map: THREE.Texture) {
  const image = map.image as ImageBitmap;
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d")!;
  context.drawImage(image, 0, 0);
  // The Rogue atlas is eight columns by four rows. The green cloth uses columns 0 and 1 of row 1.
  const swatchWidth = image.width / 8;
  const swatchHeight = image.height / 4;
  const cloth = context.getImageData(
    0,
    swatchHeight,
    2 * swatchWidth,
    swatchHeight,
  );
  const pixels = cloth.data;
  for (let i = 0; i < pixels.length; i += 4) {
    const grey =
      0.2126 * pixels[i]! + 0.7152 * pixels[i + 1]! + 0.0722 * pixels[i + 2]!;
    const charcoal = grey * 0.38;
    pixels[i] = pixels[i + 1] = pixels[i + 2] = charcoal;
  }
  context.putImageData(cloth, 0, swatchHeight);
  const dark = new THREE.CanvasTexture(canvas);
  dark.flipY = map.flipY;
  dark.colorSpace = map.colorSpace;
  return dark;
}

export function paintGear(
  model: THREE.Object3D,
  { tint, glow }: TierLook,
  grey: THREE.Texture,
) {
  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.material.map = grey;
    o.material.color.setHex(tint);
    if (glow !== undefined) {
      o.material.emissive.setHex(glow);
      o.material.emissiveIntensity = GLOW_INTENSITY;
    }
  });
}

/** Loads the characters and clip packs once; every Figure it then makes shares them. */
export async function loadCharacters() {
  const gearLooks = Object.entries(GEAR_LOOKS);
  const [
    adventurer,
    knight,
    barbarian,
    hammer,
    clips,
    gear,
    heldTools,
    clothes,
  ] = await Promise.all([
    // The owner's Meshy adventurer, on the Universal Animation Library's clips under the players' names.
    load("Adventurer"),
    load("Knight"),
    load("Barbarian"),
    loadGltf("hammer"),
    loadClips(),
    Promise.all(gearLooks.map(([, { file }]) => loadGltf(file))),
    Promise.all(HELD_TOOLS.map(([, tool]) => loadGltf(tool))),
    Promise.all(CLOTHES.map(load)),
  ]);
  const models = {
    Knight: knight.scene,
    Barbarian: barbarian.scene,
    Adventurer: adventurer.scene,
  };
  const adventurerClips = new Map(
    adventurer.animations.map((clip) => [clip.name, clip]),
  );
  Object.values(models).forEach((m) => fit(m, (size) => HEIGHT / size.y));
  // After the fit, so the clothes don't change the Adventurer's measured height.
  wearOn(models.Adventurer, clothes);
  // Tools and gear are sized for KayKit's hand slot; a model built at another scale holds them at
  // KayKit's size by their slots' world scales.
  const slotScale = (m: THREE.Object3D) => {
    m.updateMatrixWorld(true);
    return m.getObjectByName("handslotr")!.getWorldScale(new THREE.Vector3()).x;
  };
  const inHandScale = new Map<THREE.Object3D, number>(
    Object.values(models).map((m) => [
      m,
      slotScale(models.Knight) / slotScale(m),
    ]),
  );
  const holdIn = (m: THREE.Object3D, slot: string, item: THREE.Object3D) => {
    const copy = item.clone();
    copy.scale.multiplyScalar(inHandScale.get(m)!);
    m.getObjectByName(slot)!.add(copy);
  };
  // Every Figure's clone carries its own, and shows it only during the action.
  for (const [tool, name] of [
    ...HELD_TOOLS.map(([, name], i) => [heldTools[i]!, name] as const),
    [hammer, "hammer"] as const,
  ]) {
    tool.scene.name = inHand(name);
    tool.scene.rotation.y = TOOL_TURN[name] ?? 0;
    tool.scene.visible = false;
    castShadows(tool.scene);
    Object.values(models).forEach((m) => holdIn(m, "handslotr", tool.scene));
  }
  // The same: each clone carries every tier, sharing its materials, and shows what's worn only in a fight.
  let grey: THREE.Texture | undefined;
  gearLooks.forEach(([item, look], i) => {
    const { scene: held } = gear[i]!;
    held.name = item;
    held.visible = false;
    castShadows(held);
    held.traverse((o) => {
      // All six share one atlas.
      if (o instanceof THREE.Mesh) grey ??= greyVersion(o.material.map);
    });
    paintGear(held, look, grey!);
    Object.values(models).forEach((m) => holdIn(m, look.hand, held));
  });
  // shortcut: every player is the Knight on the shared clips while the Adventurer and its clothes
  // are worked out; the Adventurer is models.Adventurer on adventurerClips.
  let knightLook: THREE.MeshStandardMaterial | undefined;
  models.Knight.traverse((o) => {
    if (o instanceof THREE.Mesh) knightLook ??= o.material;
  });
  const mapFor = knightMaps(knightLook!.map!);
  return (tile: Tile, _name: string) => {
    const model = cloneSkinned(models.Knight);
    // Its own copy of the Knight's material, so its color is its own; held gear keeps its own.
    const look = knightLook!.clone();
    model.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material === knightLook)
        o.material = look;
    });
    const figure = new Figure(tile, model, clips);
    figure.ownMaterials.push(look);
    figure.setLook = (color, skin) => {
      const map = mapFor(color, skin);
      if (look.map === map) return;
      look.map = map;
    };
    return figure;
  };
}

/**
 * Models no player has, so villagers read apart (spec D18): a KayKit adventurer on the players'
 * shared clips, or one of the owner's Meshy villagers with its own clips, idling on `idle` and
 * walking on `move` ("Walking" unless named).
 */
const VILLAGER_MODELS: Record<
  VillagerId,
  string | { file: string; idle: string; move?: string; height?: number }
> = {
  // The owner's Meshy blacksmith, carrying a KayKit hammer, on Universal Animation Library clips
  // retargeted in Blender: Meshy's own idle bent him out of shape.
  // A big man: fitted 15% taller than the other villagers, and so as much broader too.
  odo: {
    file: "Odo",
    idle: "Idle_Loop",
    move: "Walk_Loop",
    height: HEIGHT * 1.15,
  },
  marta: { file: "Marta", idle: "Idle_02" },
  // The owner's Meshy banker, holding his ledger, on the same retargeted library clips as Odo.
  aldous: { file: "Aldous", idle: "Idle_Loop", move: "Walk_Loop" },
  bram: "Rogue_Hooded",
  tamsin: { file: "Tamsin", idle: "Idle_02" },
  shrineKeeper: "Mage",
  // A robed hermit, in the KayKit Mage's robes.
  hollis: "Mage",
  // Pickstead's (#389): the foreman in the Barbarian's build, the barkeep in the Mage's robes.
  brannoc: "Barbarian",
  wenna: "Mage",
  maelis: { file: "Tamsin", idle: "Idle_02" },
  // A hooded traveller, empty-handed where Bram, in the same cloak, carries his axe (#251, #391).
  jory: "Rogue_Hooded",
};

/** What a KayKit villager holds, by their model's node name for it. */
const VILLAGER_TOOLS: Partial<Record<VillagerId, string>> = {
  bram: "axe",
};

/** A villager on their tile, holding their tool if they have one. */
export async function loadVillager(tile: Tile, villager: VillagerId) {
  const look = VILLAGER_MODELS[villager];
  if (typeof look !== "string") {
    const { scene, animations } = await load(look.file);
    fit(scene, (size) => (look.height ?? HEIGHT) / size.y);
    const clips = new Map(animations.map((clip) => [clip.name, clip]));
    const gait = {
      idle: look.idle,
      move: look.move ?? "Walking",
      moveSpeed: 1,
      fight: look.idle,
    };
    return new Figure(tile, scene, clips, gait);
  }
  return loadKayKitFigure(tile, look, VILLAGER_TOOLS[villager]);
}

/** A KayKit adventurer on the players' shared clips, holding `held` if given. */
async function loadKayKitFigure(tile: Tile, file: string, held?: string) {
  const [{ scene }, clips] = await Promise.all([load(file), loadClips()]);
  fit(scene, (size) => HEIGHT / size.y);
  if (held) {
    const tool = (await loadGltf(held)).scene;
    tool.rotation.y = TOOL_TURN[held] ?? 0;
    castShadows(tool);
    scene.getObjectByName("handslotr")!.add(tool);
  }
  return new Figure(tile, scene, clips);
}

/** Each mark's KayKit model, one no player or villager wears (#250). */
const MARK_MODELS: Record<MarkId, string> = {
  drunk: "Barbarian",
};

/** A mark on their tile (#250). */
export const loadMark = (tile: Tile, mark: MarkId) =>
  loadKayKitFigure(tile, MARK_MODELS[mark]);

/** So a hit's red flash shows on this enemy alone. */
function withOwnMaterials(model: THREE.Object3D) {
  model.traverse((o) => {
    if (o instanceof THREE.Mesh) o.material = o.material.clone();
  });
  return model;
}

/**
 * Loads every enemy's model once, each sized by its row, and returns what makes a Figure of each
 * kind. Every Figure of a kind shares its clips.
 */
export async function loadEnemies(loadModel: LoadModel = fetchModel) {
  const kinds = Object.keys(ENEMY_LOOKS) as EnemyKind[];
  const made = await Promise.all(
    kinds.map(async (kind) => {
      const look = ENEMY_LOOKS[kind];
      const [{ scene, animations }, held, shared] = await Promise.all([
        loadModel(look.file),
        Promise.all((look.held ?? []).map(({ file }) => loadModel(file))),
        look.clips === "players" ? loadClips(loadModel) : undefined,
      ]);
      const { fit: size } = look;
      fit(scene, (box) =>
        "height" in size
          ? size.height / box.y
          : size.width / Math.max(box.x, box.z),
      );
      const { repaintAtlas } = look;
      if (repaintAtlas) {
        const painted = new Map<THREE.Texture, THREE.Texture>();
        scene.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          const material = o.material;
          if (
            !(material instanceof THREE.MeshStandardMaterial) ||
            !material.map
          )
            return;
          const map = material.map;
          if (!painted.has(map)) painted.set(map, repaintAtlas(map));
          // The source material can still be shared with figures that need the original atlas.
          o.material = material.clone();
          o.material.map = painted.get(map)!;
        });
      }
      for (const [index, model] of held.entries()) {
        castShadows(model.scene);
        scene.getObjectByName(look.held![index]!.slot)!.add(model.scene);
      }
      const own = new Map(animations.map((c) => [c.name, c]));
      const clips = shared ?? own;
      return [
        kind,
        (tile: Tile) => {
          const figure = new Figure(
            tile,
            withOwnMaterials(cloneSkinned(scene)),
            clips,
            look.gait,
          );
          if (look.armed) figure.alwaysArmed = true;
          return figure;
        },
      ] as const;
    }),
  );
  return Object.fromEntries(made) as Record<EnemyKind, (tile: Tile) => Figure>;
}
