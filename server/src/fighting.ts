import { ENEMIES, enemyHit, flatPlayerOf } from "@runic/shared";
import { avoidanceBoostOf } from "./boosts.ts";
import { canBeHit } from "./busy.ts";
import type { Duels } from "./duels.ts";
import { die } from "./death.ts";
import type { Enemies } from "./enemies.ts";
import type { PlayerAttackAction } from "./playerAttackAction.ts";
import { isWardedAgainst } from "./prayers.ts";
import type { Trading } from "./trading.ts";
import type { VillagerWindows } from "./villagerWindows.ts";
import type { World } from "./worldContext.ts";

/** Advances enemy movement and applies the swings enemies decide to take. */
export class Fighting {
  constructor(
    private readonly world: World,
    private readonly enemies: Enemies,
    private readonly windows: VillagerWindows,
    private readonly trading: Trading,
    private readonly attacks: PlayerAttackAction,
    private readonly duels: Duels,
  ) {}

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
          hittable: !this.duels.inDuel(id) && canBeHit(busy, tick),
        })),
      player: (id) => this.world.state.players.get(id),
      swing: (enemyId, playerId) => {
        if (
          !this.duels.inDuel(playerId) &&
          canBeHit(this.world.unsyncedPlayers.get(playerId)?.busy, tick)
        )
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
    if (hit) {
      this.windows.hit(playerId);
      this.trading.cancel(playerId, "took a hit");
    }
    if (player.health === 0) die(this.world, this.attacks, playerId, player);
    else this.attacks.fightBack(playerId, { kind: "enemy", id: enemyId });
  }
}
