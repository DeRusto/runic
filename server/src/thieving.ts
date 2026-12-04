import {
  PICKPOCKETS,
  PICKS_BEFORE_EMPTY,
  STALLS,
  STALL_LOCKOUT_TICKS,
  STRONGBOXES,
  STUN_TICKS,
  pickpocketFails,
  pickpocketLoot,
  stallFails,
  stallLoot,
  stallName,
  strongboxFails,
  strongboxLoot,
  strongboxName,
  type ItemId,
  type PickpocketTarget,
  type StallKind,
  type StrongboxKind,
} from "@runic/shared";

/** What every Thieving attempt reads from and changes in the world, so Thieving's rules stay out of the simulation. */
type ThievingWorld = {
  random: () => number;
  thievingXp: number;
  earnXp(gained: number): void;
  /** Puts the loot in the inventory, and returns how many didn't fit. */
  give(item: ItemId, count: number): number;
  /** Puts what didn't fit on the ground at the player's feet. */
  drop(item: ItemId, count: number): void;
  tell(line: string): void;
};

/** What one pickpocket attempt reads from and changes in the world. */
export type PickpocketWorld = ThievingWorld & {
  health: number;
  /** Takes `damage` off the player's health, then makes them busy for `ticks`, enemies still able to hit them. */
  stun(ticks: number, damage: number): void;
  /** Whether this target's pockets are still empty for this player after their last picks (#61). */
  emptied: boolean;
  /** How many picks this player has taken from this target since its pockets last filled. */
  picksTaken: number;
  /** Counts one more pick by this player from this target, kept for `ticks` unless another follows. */
  countPick(ticks: number): void;
  /** Empties this target's pockets for this player alone, for `ticks`, and starts their picks again from 0. */
  empty(ticks: number): void;
};

/** What one theft from a stall reads from and changes in the world: the stall's per-player timers among it (#252). */
export type StallWorld = ThievingWorld & {
  /** Whether this stall is still empty for this player after their last theft. */
  emptied: boolean;
  /** Whether Marta still keeps this player away from this stall after catching them. */
  closed: boolean;
  /** Empties this stall for this player alone, for `ticks`. */
  empty(ticks: number): void;
  /** Closes this stall to this player alone, for `ticks`. */
  close(ticks: number): void;
};

/** What one attempt on a strongbox reads from and changes in the world: its per-player timer among it (#253). */
export type StrongboxWorld = ThievingWorld & {
  /** Whether this strongbox is still empty for this player after their last success. */
  emptied: boolean;
  /** Empties this strongbox for this player alone, for `ticks`. */
  empty(ticks: number): void;
  /** Takes `damage` off the player's health, or all of it, killing them; a survivor is stunned for `ticks`. */
  springTrap(ticks: number, damage: number): void;
};

/** Gives the loot, putting what doesn't fit on the ground, and says whether any went there. */
function giveOrDrop(
  world: ThievingWorld,
  loot: { item: ItemId; count: number }[],
) {
  let onGround = false;
  for (const { item, count } of loot) {
    const left = world.give(item, count);
    if (!left) continue;
    world.drop(item, left);
    onGround = true;
  }
  return onGround;
}

const ON_GROUND = " It is on the ground.";

const capitalised = (words: string) => words[0]!.toUpperCase() + words.slice(1);

/**
 * One attempt on a target the player stands beside and has the level for (#250). A success pays
 * its loot and experience; a failure hits, never fatally, then stuns. The target's pockets hold
 * `PICKS_BEFORE_EMPTY` successes for each player, then stay empty for that player alone for a
 * while (#61): an attempt on empty pockets doesn't roll and costs nothing. A partial count lasts
 * as long as the pockets would stay empty, from the last success, so a player who comes back
 * after a while finds them full.
 */
export function pickpocket(target: PickpocketTarget, world: PickpocketWorld) {
  const { called, xp, failHit, emptyTicks } = PICKPOCKETS[target];
  if (world.emptied)
    return world.tell(
      `${capitalised(called)}'s pockets are empty. Come back later.`,
    );
  if (pickpocketFails(target, world.thievingXp, world.random)) {
    world.stun(STUN_TICKS, Math.max(0, Math.min(failHit, world.health - 1)));
    world.tell(
      `${capitalised(called)} catches you and shoves you. You're stunned.`,
    );
    return;
  }
  world.earnXp(xp);
  const onGround = giveOrDrop(world, pickpocketLoot(target, world.random));
  if (world.picksTaken + 1 >= PICKS_BEFORE_EMPTY) world.empty(emptyTicks);
  else world.countPick(emptyTicks);
  world.tell(`You pick ${called}'s pocket.${onGround ? ON_GROUND : ""}`);
}

/**
 * One theft from a stall the player stands beside and has the level for (#252). A success pays
 * items and experience, then empties the stall for this player alone. A failure costs nothing but
 * the stall: Marta closes it to this player for a while, with no hit and no stun.
 */
export function stealFromStall(kind: StallKind, world: StallWorld) {
  const stall = stallName(kind);
  if (world.closed) return world.tell(`Marta won't let you near ${stall} yet.`);
  if (world.emptied)
    return world.tell(`${capitalised(stall)} is empty. Come back soon.`);
  if (stallFails(kind, world.thievingXp, world.random)) {
    world.close(STALL_LOCKOUT_TICKS);
    return world.tell(
      `Marta catches you at ${stall}. She won't let you near it for a while.`,
    );
  }
  world.earnXp(STALLS[kind].xp);
  const onGround = giveOrDrop(world, [stallLoot(kind, world.random)]);
  world.empty(STALLS[kind].emptyTicks);
  world.tell(`You take from ${stall}.${onGround ? ON_GROUND : ""}`);
}

/**
 * One attempt on a strongbox the player stands beside and has the level for (#253). A success pays
 * coins, a gem, runes and experience, then empties the strongbox for this player alone. A failure
 * springs its trap, which hits harder than a failed pickpocket and can kill.
 */
export function openStrongbox(kind: StrongboxKind, world: StrongboxWorld) {
  const box = STRONGBOXES[kind];
  const name = strongboxName(kind);
  if (world.emptied)
    return world.tell(`${capitalised(name)} is empty. Come back later.`);
  if (strongboxFails(kind, world.thievingXp, world.random)) {
    world.tell(`A trap springs as you open ${name}!`);
    return world.springTrap(STUN_TICKS, box.trapHit);
  }
  world.earnXp(box.xp);
  const onGround = giveOrDrop(world, strongboxLoot(kind, world.random));
  world.empty(box.emptyTicks);
  world.tell(`You open ${name}.${onGround ? ON_GROUND : ""}`);
}
