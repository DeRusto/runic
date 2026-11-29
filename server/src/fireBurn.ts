import { xpForDamage } from "@runic/shared";
import type { Enemies } from "./enemies.ts";
import { finishEnemyDeath } from "./enemyDeath.ts";
import type { Quests } from "./quests.ts";
import type { World } from "./worldContext.ts";

/** Applies each due burn hit, awards experience and finishes any kill. */
export function advanceBurns(world: World, enemies: Enemies, quests: Quests) {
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
    if (hit.loot) finishEnemyDeath(world, quests, hit.id, hit.enemy, hit.loot);
  }
}
