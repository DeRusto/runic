import type { EnemyDefeat } from "./enemyHealth.ts";
import type { SyncedEnemy } from "./enemyState.ts";
import { placeLootOf } from "./loot.ts";
import type { Quests } from "./quests.ts";
import type { World } from "./worldContext.ts";

/** Announces an enemy's death, gives quest credit and places its loot. */
export function finishEnemyDeath(
  world: World,
  quests: Quests,
  enemyId: string,
  enemy: SyncedEnemy,
  { damagers, loot }: EnemyDefeat,
) {
  world.events.push({ type: "enemyDied", enemy: enemyId });
  for (const [id, lastDamageTick] of damagers)
    quests.creditDefeat(id, enemy.kind, lastDamageTick);
  placeLootOf(world, quests, enemy, loot);
}
