import type { LootWon } from "@runic/shared";
import type { SyncedEnemy } from "./enemyState.ts";
import { placeLootOf } from "./loot.ts";
import type { Quests } from "./quests.ts";
import type { World } from "./worldContext.ts";

/** Announces an enemy's death and places its loot. */
export function finishEnemyDeath(
  world: World,
  quests: Quests,
  enemyId: string,
  enemy: SyncedEnemy,
  loot: LootWon[],
) {
  world.events.push({ type: "enemyDied", enemy: enemyId });
  placeLootOf(world, quests, enemy, loot);
}
