import { xpForDamage } from "@runic/shared";
import type { EnemyDefeat } from "./enemyHealth.ts";
import type { Enemies } from "./enemies.ts";
import type { SyncedEnemy } from "./enemyState.ts";
import type { World } from "./worldContext.ts";

/** Applies each due burn hit, awards experience and finishes any kill. */
export function advanceBurns(
  world: World,
  enemies: Enemies,
  finishEnemyDeath: (
    id: string,
    enemy: SyncedEnemy,
    defeat: EnemyDefeat,
  ) => void,
) {
  const { tick, players } = world.state;
  for (const hit of enemies.advanceBurns(tick, (id) => players.has(id))) {
    const caster = players.get(hit.player);
    if (caster) {
      const xp = xpForDamage(hit.damage);
      world.earnXp(caster, "magicXp", xp);
      world.earnXp(caster, "hitpointsXp", xp);
      world.fitHealth(hit.player);
    }
    world.events.push({
      type: "burnHit",
      enemy: hit.id,
      player: hit.player,
      damage: hit.damage,
    });
    if (hit.defeat) finishEnemyDeath(hit.id, hit.enemy, hit.defeat);
  }
}
