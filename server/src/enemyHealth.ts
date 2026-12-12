import { ENEMIES, rollEliteRow, rollLoot, type LootWon } from "@runic/shared";
import type { EnemyEffects } from "./enemyEffects.ts";
import type { SyncedEnemy } from "./enemyState.ts";

/** What an enemy remembers about its health until it recovers or returns. */
export type EnemyHealthMemory = {
  effects: EnemyEffects;
  returnTick: number;
  damagers: Map<string, number>;
};

/** The last damage tick for each damager, and the loot they rolled. */
export type EnemyDefeat = {
  damagers: ReadonlyMap<string, number>;
  loot: LootWon[];
};

/** Applies damage and returns defeat credit and loot if the enemy dies. */
export function applyEnemyDamage(
  tick: number,
  enemy: SyncedEnemy,
  memory: EnemyHealthMemory,
  damage: number,
  random: () => number,
  playerId?: string,
): EnemyDefeat | undefined {
  if (damage && playerId !== undefined) memory.damagers.set(playerId, tick);
  enemy.health -= damage;
  if (enemy.health > 0) return;
  const { returnTicks, loot, bone } = ENEMIES[enemy.kind];
  memory.effects.clear(enemy);
  enemy.state = "dead";
  enemy.target = "";
  memory.returnTick = tick + returnTicks;
  // It starts over, as it can't be damaged until it returns.
  const damagers = memory.damagers;
  memory.damagers = new Map();
  const won = rollLoot(loot, damagers.keys(), random, bone, enemy.elite);
  if (enemy.elite)
    won.push(...rollEliteRow(enemy.kind, damagers.keys(), random));
  return { damagers, loot: won };
}
