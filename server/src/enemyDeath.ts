import type { LootWon } from "@runic/shared";
import type { SyncedEnemy } from "./enemyState.ts";
import { placeLootOf } from "./loot.ts";
import type { Quests } from "./quests.ts";
import type { World } from "./worldContext.ts";

/** Announces an enemy's death, places its loot and ends attacks against it. */
export function finishEnemyDeath(
  world: World,
  quests: Quests,
  enemyId: string,
  enemy: SyncedEnemy,
  loot: LootWon[],
) {
  world.events.push({ type: "enemyDied", enemy: enemyId });
  placeLootOf(world, quests, enemy, loot);
  for (const unsynced of world.unsyncedPlayers.values()) {
    if (unsynced.ranDryAgainst === enemyId) unsynced.ranDryAgainst = undefined;
    const { action } = unsynced;
    if (action?.kind !== "fighting" || action.enemy !== enemyId) continue;
    unsynced.action = undefined;
    unsynced.path = [];
  }
}
