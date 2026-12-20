import {
  AMMO_RECOVERY_CHANCE,
  atRangeOf,
  attackRefusal,
  canShootAt,
  EAT_SWING_DELAY_TICKS,
  ENEMIES,
  FIGHT_BACK_DELAY_TICKS,
  flatPlayerOf,
  isRangedStance,
  isStance,
  magicHit,
  NO_CLEAR_SHOT_LINE,
  OUT_OF_KNIVES_LINE,
  pickedSpellOf,
  playerHit,
  playerStyleOf,
  rangedHit,
  rangedWeaponOf,
  SWING_INTERVAL_TICKS,
  type Style,
  type Tile,
} from "@runic/shared";
import { attackBoostsOf } from "./boosts.ts";
import { spendRunes } from "./casting.ts";
import type { Enemies } from "./enemies.ts";
import type { EnemyDefeat } from "./enemyHealth.ts";
import { finishEnemyDeath } from "./enemyDeath.ts";
import type { SyncedEnemy } from "./enemyState.ts";
import { canBeHit } from "./busy.ts";
import { die } from "./death.ts";
import { advanceBurns } from "./fireBurn.ts";
import { spendArrow, spendKnife } from "./gear.ts";
import { nextTo } from "./pathfinding.ts";
import type { UnsyncedPlayer } from "./playerActions.ts";
import type { Duels } from "./duels.ts";
import { pvpRefusal, swingAtPlayer } from "./pvpSwing.ts";
import type { Quests } from "./quests.ts";
import type { SyncedPlayer, World } from "./worldContext.ts";

/** The figure a fighting action follows and attacks, by enemy id or player session id. */
export type AttackTarget =
  | Readonly<{ kind: "enemy"; id: string }>
  | Readonly<{ kind: "player"; id: string }>;

/** Occupies the player's action slot until the attack is interrupted or ends. */
export type AttackAction = Readonly<{
  kind: "fighting";
  target: AttackTarget;
  startingStyle: Style;
}>;

type AttackMemory = {
  /** Outlives the action, so new orders cannot shorten the wait. */
  nextSwingTick: number;
  /** The target of the last throwing knife, which the player will not punch back (#279). */
  ranDryAgainst?: AttackTarget;
};

type AttackApproach = {
  target: Tile;
  /** When present, approach a tile that has a clear shot. Melee walks next to the target. */
  canShootFrom?: (tile: Tile) => boolean;
};

/** A player's attack, from the first order or retaliation through the last swing, shot or cast. */
export class PlayerAttackAction {
  private readonly memory = new WeakMap<UnsyncedPlayer, AttackMemory>();

  constructor(
    private readonly world: World,
    private readonly enemies: Enemies,
    private readonly quests: Quests,
    private readonly onPlayerHit: (id: string) => void,
    private readonly duels: Duels,
  ) {}

  /** Applies a queued target order. Retargeting carries over the previous attack's wait. */
  start(id: string, target: AttackTarget) {
    const player = this.world.player(id);
    // The target may have left or died since the order was queued.
    if (!this.resolveTarget(target)) {
      this.world.clearAction(id);
      return;
    }
    // Where and whom first: no weapon makes an attack allowed there.
    const refusal = this.targetRefusal(id, target);
    if (refusal) {
      this.stop(id, refusal);
      return;
    }
    if (this.stopForRefusal(id, player)) return;
    this.begin(id, player, target);
  }

  /**
   * A swing can start a reply if the player is idle and has what they need to attack. A walk
   * still under way is not idle, even on the tick it was clicked, before `action` shows it.
   */
  fightBack(id: string, target: AttackTarget) {
    const player = this.world.player(id);
    const unsynced = this.world.unsynced(id);
    if (
      player.action !== "" ||
      unsynced.path.length > 0 ||
      unsynced.dropped ||
      this.world.isBusy(id)
    )
      return;
    const ranDryAgainst = this.memory.get(unsynced)?.ranDryAgainst;
    if (
      this.targetRefusal(id, target) ||
      this.weaponRefusal(id, player) ||
      (ranDryAgainst?.kind === target.kind && ranDryAgainst.id === target.id)
    )
      return;
    this.begin(id, player, target);
    const memory = this.memoryOf(unsynced);
    memory.nextSwingTick = Math.max(
      memory.nextSwingTick,
      this.world.state.tick + FIGHT_BACK_DELAY_TICKS,
    );
    // Publish now so another enemy swinging this tick finds the player fighting.
    Object.assign(player, { target: target.id, action: "fighting" });
  }

  private begin(id: string, player: SyncedPlayer, target: AttackTarget) {
    this.world.unsynced(id).action = {
      kind: "fighting",
      target,
      startingStyle: playerStyleOf(player.equipment),
    };
  }

  /** The id of the figure this player is attacking, or an empty string for no attack. */
  targetOf(id: string) {
    const { action } = this.world.unsynced(id);
    return action?.kind === "fighting" ? action.target.id : "";
  }

  private resolveTarget(target: AttackTarget) {
    if (target.kind === "enemy") {
      const figure = this.world.state.enemies.get(target.id);
      return figure && { ...target, figure };
    }
    const figure = this.world.state.players.get(target.id);
    if (figure && !figure.dead) return { ...target, figure };
  }

  /** Where Walking should look for its next step, using the weapon in hand on that tick. */
  approach(id: string): AttackApproach | undefined {
    const { action } = this.world.unsynced(id);
    if (action?.kind !== "fighting") return;
    const resolved = this.resolveTarget(action.target);
    if (!resolved) {
      this.world.clearAction(id);
      return;
    }
    const target = resolved.figure;
    const range = atRangeOf(flatPlayerOf(this.world.player(id)));
    if (!range) return { target };
    return {
      target,
      canShootFrom: (tile) =>
        canShootAt(this.world.tiles, tile, target, range.reachTiles),
    };
  }

  /** The pathfinder found no tile within reach and sight of the attack's target (#278). */
  stopWithoutClearShot(id: string) {
    this.stop(id, NO_CLEAR_SHOT_LINE);
  }

  /** Each meal or potion adds time to the wait, counted from now if there is no attack due later. */
  delayAfterEating(id: string) {
    const memory = this.memoryOf(this.world.unsynced(id));
    memory.nextSwingTick =
      Math.max(memory.nextSwingTick, this.world.state.tick) +
      EAT_SWING_DELAY_TICKS;
  }

  /** A new order, new weapon or death lets the player fight back after their last knife. */
  clearLastKnifeRetry(id: string) {
    const memory = this.memory.get(this.world.unsynced(id));
    if (memory) memory.ranDryAgainst = undefined;
  }

  private memoryOf(player: UnsyncedPlayer) {
    let memory = this.memory.get(player);
    if (!memory) {
      memory = { nextSwingTick: 0 };
      this.memory.set(player, memory);
    }
    return memory;
  }

  /**
   * Comes straight off the network, so anything but a stance is ignored. A melee stance and a
   * Ranged stance each set their own style's, so each style keeps its own (Ranged spec §6).
   * Like pins, it skips the queue: the next swing or shot reads it.
   */
  setStance(id: string, stance: string) {
    if (this.world.isCrossing(id)) return;
    const player = this.world.state.players.get(id);
    if (!player) return;
    if (isStance(stance)) player.stance = stance;
    else if (isRangedStance(stance)) player.rangedStance = stance;
  }

  /** After the moves, so the first swing or shot lands on the tick the player arrives. */
  advance() {
    advanceBurns(this.world, this.enemies, (id, enemy, defeat) =>
      this.finishEnemyDeath(id, enemy, defeat),
    );
    for (const [id, unsynced] of this.world.unsyncedPlayers) {
      const { action } = unsynced;
      if (action?.kind !== "fighting") continue;
      const player = this.world.state.players.get(id)!;
      const memory = this.memoryOf(unsynced);
      if (this.world.state.tick < memory.nextSwingTick) continue;
      const target = this.resolveTarget(action.target);
      const style = playerStyleOf(player.equipment);
      // A ranged or magic start keeps its original style. Check on the due tick, after
      // Walking has used the weapon currently in hand to decide where to step (#277).
      if (
        !target ||
        (target.kind === "enemy" && target.figure.state === "dead") ||
        (action.startingStyle !== "melee" && action.startingStyle !== style)
      ) {
        this.world.clearAction(id);
        continue;
      }
      // A target may have left the Wilderness or entered a duel since the attack started.
      const refusal = this.targetRefusal(id, action.target);
      if (refusal) {
        this.stop(id, refusal);
        continue;
      }
      // Before reach and sight, so arrows or runes taken off on the way stop the attack once an attack falls due.
      if (this.stopForRefusal(id, player, style)) continue;
      const atRange = atRangeOf(flatPlayerOf(player));
      if (
        atRange
          ? !canShootAt(
              this.world.tiles,
              player,
              target.figure,
              atRange.reachTiles,
            )
          : !nextTo(this.world.tiles, player, target.figure)
      )
        continue;
      // Who can't be hit by enemies while busy can't be hit by players either (#236).
      if (
        target.kind === "player" &&
        !canBeHit(this.world.unsynced(target.id).busy, this.world.state.tick)
      )
        continue;
      memory.nextSwingTick =
        this.world.state.tick +
        (atRange?.intervalTicks ?? SWING_INTERVAL_TICKS);
      if (target.kind === "player")
        this.swingAtPlayer(id, player, target.id, target.figure, style);
      else this.swingAtEnemy(id, player, target.id, target.figure, style);
    }
  }

  private targetRefusal(id: string, target: AttackTarget) {
    const duel = this.duels.attackRefusal(
      id,
      target.kind === "player" ? target.id : undefined,
    );
    if (duel) return duel;
    if (target.kind === "player" && !this.duels.inDuel(id))
      return pvpRefusal(this.world, id, target.id);
  }

  private weaponRefusal(
    id: string,
    player: SyncedPlayer,
    style = playerStyleOf(player.equipment),
  ) {
    const duelRefusal =
      style === "magic"
        ? this.duels.optionRefusal(id, "noMagic")
        : style === "ranged"
          ? this.duels.optionRefusal(id, "noRanged")
          : undefined;
    return duelRefusal ?? attackRefusal(flatPlayerOf(player));
  }

  /** Ends the attack and explains why the weapon in hand cannot attack. */
  private stopForRefusal(id: string, player: SyncedPlayer, style?: Style) {
    const refusal = this.weaponRefusal(id, player, style);
    if (!refusal) return false;
    this.stop(id, refusal);
    return true;
  }

  private stop(id: string, line: string) {
    this.world.clearAction(id);
    this.world.tell(id, line);
  }

  /** One swing, one ranged attack, which spends an arrow or a knife, or one cast, which spends its runes, each hit or miss (Ranged spec §4, §5, Magic spec §5). */
  private swingAtEnemy(
    id: string,
    player: SyncedPlayer,
    enemyId: string,
    enemy: SyncedEnemy,
    style: Style,
  ) {
    const flat = flatPlayerOf(player);
    const ranged = rangedWeaponOf(flat);
    this.world.lock(id);
    const { might, accuracy } = attackBoostsOf(this.world, id);
    // The enemy's fixed style is the target's side of the combat triangle; the weapon in hand,
    // read now, picks the shot or the swing and so the player's side (#271).
    const against = ENEMIES[enemy.kind].style;
    const { random } = this.world;
    const { damage, landed, critical, xp } =
      style === "magic"
        ? magicHit(flat, against, might, enemy.health, random, accuracy)
        : ranged
          ? rangedHit(flat, against, might, enemy.health, random, accuracy)
          : playerHit(
              flat,
              player.stance,
              against,
              might,
              enemy.health,
              random,
              accuracy,
            );
    for (const [field, gained] of xp) this.world.earnXp(player, field, gained);
    this.world.events.push({
      type: "playerSwing",
      player: id,
      enemy: enemyId,
      damage,
      critical,
      ...(ranged?.thrown ? { weapon: player.equipment.weapon } : {}),
    });
    this.recoverMissedAmmo(player, ranged, landed === 0, enemy);
    this.spendAttackSupplies(
      id,
      player,
      { kind: "enemy", id: enemyId },
      ranged,
      style,
    );
    const defeat = this.enemies.takeHit(
      this.world.state.tick,
      enemyId,
      id,
      damage,
      player,
      style === "magic" ? pickedSpellOf(player) : undefined,
    );
    if (defeat) this.finishEnemyDeath(enemyId, enemy, defeat);
  }

  /** One swing, shot or cast at another player, which may kill them (#472). */
  private swingAtPlayer(
    id: string,
    player: SyncedPlayer,
    targetId: string,
    target: SyncedPlayer,
    style: Style,
  ) {
    const ranged = rangedWeaponOf(flatPlayerOf(player));
    const { damage, missed, blocked, critical } = swingAtPlayer(
      this.world,
      id,
      player,
      targetId,
      target,
      style,
    );
    this.world.events.push({
      type: "playerSwing",
      player: id,
      targetPlayer: targetId,
      damage,
      blocked,
      critical,
      ...(ranged?.thrown ? { weapon: player.equipment.weapon } : {}),
    });
    this.recoverMissedAmmo(player, ranged, missed, target);
    this.spendAttackSupplies(
      id,
      player,
      { kind: "player", id: targetId },
      ranged,
      style,
    );
    const lastSwingTick = this.world.state.tick;
    this.world.unsynced(id).playerOpponent = { id: targetId, lastSwingTick };
    this.world.unsynced(targetId).playerOpponent = { id, lastSwingTick };
    if (damage > 0 || blocked) this.onPlayerHit(targetId);
    // A duellist at 0 health doesn't die: the duel settles after this tick's hits (#478).
    if (target.health > 0) this.fightBack(targetId, { kind: "player", id });
    else if (!this.duels.inDuel(targetId))
      die(this.world, this, targetId, target);
  }

  /** A missed arrow or knife may land under the target, for the shooter to pick up (Ranged spec §7). */
  private recoverMissedAmmo(
    player: SyncedPlayer,
    ranged: ReturnType<typeof rangedWeaponOf>,
    missed: boolean,
    at: Tile,
  ) {
    if (!ranged || !missed || this.world.random() >= AMMO_RECOVERY_CHANCE)
      return;
    this.world.groundItems.recoverAmmo(
      at,
      ranged.thrown ? player.equipment.weapon : player.equipment.ammo,
      player.username,
      this.world.state.tick,
    );
  }

  private spendAttackSupplies(
    id: string,
    player: SyncedPlayer,
    target: AttackTarget,
    ranged: ReturnType<typeof rangedWeaponOf>,
    style: Style,
  ) {
    // With none left, the attack stops now and says so. The last knife
    // leaves the hand empty, and the attack ends rather than turning into a punch (#279).
    if (ranged?.thrown) {
      if (!spendKnife(this.world, id)) {
        this.stop(id, OUT_OF_KNIVES_LINE);
        this.memoryOf(this.world.unsynced(id)).ranDryAgainst = target;
      }
    } else if (ranged && !spendArrow(this.world, id)) {
      this.stopForRefusal(id, player);
    } else if (style === "magic") {
      spendRunes(this.world, id);
      this.stopForRefusal(id, player);
    }
    // A spent stack can take its Fortitude away on the same tick as a Hitpoints gain.
    this.world.fitHealth(id);
  }

  private finishEnemyDeath(
    enemyId: string,
    enemy: SyncedEnemy,
    defeat: EnemyDefeat,
  ) {
    finishEnemyDeath(this.world, this.quests, enemyId, enemy, defeat);
    this.endAttacksOn({ kind: "enemy", id: enemyId });
  }

  /** Ends every attack aimed at a target that just died, and forgets it as a last knife's target. */
  endAttacksOn(target: AttackTarget) {
    const isTarget = (aimed?: AttackTarget) =>
      aimed?.kind === target.kind && aimed.id === target.id;
    for (const [id, unsynced] of this.world.unsyncedPlayers) {
      const memory = this.memory.get(unsynced);
      if (memory && isTarget(memory.ranDryAgainst))
        memory.ranDryAgainst = undefined;
      const { action } = unsynced;
      // Synced at once too, since an enemy's killing blow lands after the tick's action sync.
      if (action?.kind === "fighting" && isTarget(action.target))
        this.world.clearAction(id);
    }
  }
}
