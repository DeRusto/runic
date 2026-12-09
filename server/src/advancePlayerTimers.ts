import { respawnIfDue } from "./death.ts";
import type { Eating } from "./eating.ts";
import { advancePrayer } from "./prayer.ts";
import type { Quests } from "./quests.ts";
import type { World } from "./worldContext.ts";

/** Each player's respawn once their death is over, or else their healing, then Prayer recovery and burial. */
export function advancePlayerTimers(
  world: World,
  eating: Eating,
  quests: Quests,
) {
  for (const id of world.unsyncedPlayers.keys()) {
    if (world.player(id).dead) respawnIfDue(world, id);
    else eating.heal(id, world.state.tick);
    advancePrayer(world, quests, id);
  }
}
