import { ENEMIES, rollLoot } from "@runic/shared";
import type { EnemyEffects } from "./enemyEffects.ts";
import type { SyncedEnemy } from "./enemyState.ts";

/** What an enemy remembers about its health until it recovers or returns. */
export type EnemyHealthMemory = {
  effects: EnemyEffects;
  returnTick: number;
  damagers: Set<string>;
};

/** Applies damage and rolls loot if the enemy dies. */
export function applyEnemyDamage(
  tick: number,
  enemy: SyncedEnemy,
  memory: EnemyHealthMemory,
  damage: number,
  random: () => number,
  playerId?: string,
) {
  if (damage && playerId !== undefined) memory.damagers.add(playerId);
  enemy.health -= damage;
  if (enemy.health > 0) return;
  const { returnTicks, loot, bone } = ENEMIES[enemy.kind];
  memory.effects.clear(enemy);
  enemy.state = "dead";
  enemy.target = "";
  memory.returnTick = tick + returnTicks;
  // It starts over, as it can't be damaged until it returns.
  const won = rollLoot(loot, memory.damagers, random, bone, enemy.elite);
  memory.damagers.clear();
  return won;
}
