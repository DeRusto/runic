import {
  flatPlayerOf,
  AMMO_RECOVERY_CHANCE,
  atRangeOf,
  attackRefusal,
  ENEMIES,
  enemyHit,
  FIGHT_BACK_DELAY_TICKS,
  canShootAt,
  isRangedStance,
  isStance,
  magicHit,
  pickedSpellOf,
  playerHit,
  OUT_OF_KNIVES_LINE,
  playerStyleOf,
  rangedHit,
  rangedWeaponOf,
  SWING_INTERVAL_TICKS,
  type Style,
} from "@runic/shared";
import { attackBoostsOf, avoidanceBoostOf } from "./boosts.ts";
import { advanceBurns } from "./fireBurn.ts";
import { canBeHit } from "./busy.ts";
import { die } from "./death.ts";
import { spendRunes } from "./casting.ts";
import { spendArrow, spendKnife } from "./gear.ts";
import type { Enemies, Enemy } from "./enemies.ts";
import { nextTo } from "./pathfinding.ts";
import { finishEnemyDeath } from "./enemyDeath.ts";
import { isWardedAgainst } from "./prayers.ts";
import { lostWeaponFor } from "./playerActions.ts";
import type { Quests } from "./quests.ts";
import type { VillagerWindows } from "./villagerWindows.ts";
import type { SyncedPlayer, World } from "./worldContext.ts";

/** Players' swings at enemies and enemies' at players, and loot. Enemies decide for themselves when to swing; this applies what each swing does. */
export class Fighting {
  constructor(
    private readonly world: World,
    private readonly enemies: Enemies,
    private readonly windows: VillagerWindows,
    private readonly quests: Quests,
  ) {}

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
  advancePlayerSwings() {
    advanceBurns(this.world, this.enemies, this.quests);
    for (const [id, unsynced] of this.world.unsyncedPlayers) {
      const { action } = unsynced;
      if (action?.kind !== "fighting") continue;
      const player = this.world.state.players.get(id)!;
      const enemy = this.world.state.enemies.get(action.enemy)!;
      if (this.world.state.tick < unsynced.nextSwingTick) continue;
      // Rechecked before every attack, so nothing is spent on a gone target or a bow or staff
      // taken off (#277).
      if (enemy.state === "dead" || lostWeaponFor(action, player.equipment)) {
        this.world.clearAction(id);
        continue;
      }
      // Before reach and sight, so arrows or runes taken off on the way stop the attack once an attack falls due.
      if (this.stopForRefusal(id, player)) continue;
      const atRange = atRangeOf(flatPlayerOf(player));
      if (
        atRange
          ? !canShootAt(this.world.tiles, player, enemy, atRange.reachTiles)
          : !nextTo(this.world.tiles, player, enemy)
      )
        continue;
      unsynced.nextSwingTick =
        this.world.state.tick +
        (atRange?.intervalTicks ?? SWING_INTERVAL_TICKS);
      this.playerSwing(
        id,
        player,
        action.enemy,
        enemy,
        playerStyleOf(player.equipment),
      );
    }
  }

  /** Ends the attack and tells the player why, if the weapon in hand can't attack: a bow with no arrows, or a staff with no spell or runes (Ranged spec §4, Magic spec §5). */
  private stopForRefusal(id: string, player: SyncedPlayer) {
    const refusal = attackRefusal(flatPlayerOf(player));
    if (!refusal) return false;
    this.stop(id, refusal);
    return true;
  }

  private stop(id: string, line: string) {
    this.world.clearAction(id);
    this.world.tell(id, line);
  }

  /** One swing, one ranged attack, which spends an arrow or a knife, or one cast, which spends its runes, each hit or miss (Ranged spec §4, §5, Magic spec §5). */
  private playerSwing(
    id: string,
    player: SyncedPlayer,
    enemyId: string,
    enemy: InstanceType<typeof Enemy>,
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
    const { damage, critical, xp } =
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
    this.world.fitHealth(id);
    this.world.events.push({
      type: "playerSwing",
      player: id,
      enemy: enemyId,
      damage,
      critical,
      ...(ranged?.thrown ? { weapon: player.equipment.weapon } : {}),
    });
    // A landed shot against a living enemy deals positive damage.
    if (ranged && damage === 0 && this.world.random() < AMMO_RECOVERY_CHANCE) {
      this.world.groundItems.recoverAmmo(
        enemy,
        ranged.thrown ? player.equipment.weapon : player.equipment.ammo,
        player.username,
        this.world.state.tick,
      );
    }
    // With none left, it stops now and says so; the enemy fights on as usual. The last knife
    // leaves the hand empty, and the attack ends rather than turning into a punch (#279).
    if (ranged?.thrown) {
      if (!spendKnife(this.world, id)) {
        this.stop(id, OUT_OF_KNIVES_LINE);
        this.world.unsynced(id).ranDryAgainst = enemyId;
      }
    } else if (ranged && !spendArrow(this.world, id)) {
      this.stopForRefusal(id, player);
    } else if (style === "magic") {
      spendRunes(this.world, id);
      this.stopForRefusal(id, player);
    }
    const loot = this.enemies.takeHit(
      this.world.state.tick,
      enemyId,
      id,
      damage,
      player,
      style === "magic" ? pickedSpellOf(player) : undefined,
    );
    if (!loot) return;
    finishEnemyDeath(this.world, this.quests, enemyId, enemy, loot);
  }

  /** Every enemy's moves and swings; a busy player who can't be hit is left alone (#236). */
  advanceEnemies() {
    const { tick } = this.world.state;
    this.enemies.advance({
      tick,
      players: () =>
        [...this.world.unsyncedPlayers].map(([id, { dropped, busy }]) => ({
          id,
          player: this.world.player(id),
          dropped: !!dropped,
          hittable: canBeHit(busy, tick),
        })),
      player: (id) => this.world.state.players.get(id),
      swing: (enemyId, playerId) => {
        if (canBeHit(this.world.unsyncedPlayers.get(playerId)?.busy, tick))
          this.enemySwing(enemyId, playerId);
      },
    });
  }

  /** A swing an enemy is due, rolled against the player's Avoidance and shield, then applied. */
  private enemySwing(enemyId: string, playerId: string) {
    const enemy = this.world.state.enemies.get(enemyId)!;
    const player = this.world.state.players.get(playerId)!;
    this.world.lock(playerId);
    const avoidance = avoidanceBoostOf(this.world, playerId);
    const { damage, blocked, critical, hit, xp } = enemyHit(
      enemy.kind,
      flatPlayerOf(player),
      avoidance,
      this.world.random,
      enemy.elite,
      this.enemies.accuracyPenalty(enemyId),
      isWardedAgainst(this.world, playerId, ENEMIES[enemy.kind].style),
    );
    player.health -= damage;
    for (const [field, gained] of xp) this.world.earnXp(player, field, gained);
    // A later hold restarts the timer from its own hit and never adds to a running one (#335).
    const { holdTicks } = ENEMIES[enemy.kind];
    if (holdTicks && hit && !blocked) this.world.hold(playerId, holdTicks);
    this.world.events.push({
      type: "enemySwing",
      enemy: enemyId,
      player: playerId,
      damage,
      blocked,
      critical,
    });
    if (hit) this.windows.hit(playerId);
    if (player.health === 0) die(this.world, playerId, player);
    else if (player.action === "") this.fightBack(playerId, player, enemyId);
  }

  /** An action of "" is idle, but a dropped player has gone and shouldn't fight (spec D5). */
  private fightBack(id: string, player: SyncedPlayer, enemyId: string) {
    const unsynced = this.world.unsyncedPlayers.get(id)!;
    if (unsynced.dropped || this.world.isBusy(id)) return;
    // A bow with nothing to fire stays idle, as does a staff with no spell or runes and a hand
    // its last knife left, against that enemy until the player's next order; the chat said so
    // when they ran out (#279).
    if (
      attackRefusal(flatPlayerOf(player)) ||
      unsynced.ranDryAgainst === enemyId
    )
      return;
    unsynced.action = {
      kind: "fighting",
      enemy: enemyId,
      style: playerStyleOf(player.equipment),
    };
    unsynced.nextSwingTick = Math.max(
      unsynced.nextSwingTick,
      this.world.state.tick + FIGHT_BACK_DELAY_TICKS,
    );
    // Now, as a second enemy swinging this tick must find them busy.
    Object.assign(player, { target: enemyId, action: "fighting" });
  }
}
