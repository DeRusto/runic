import {
  combatLevel,
  flatPlayerOf,
  pvpHit,
  wildernessAttackRefusal,
  type Style,
} from "@runic/shared";
import { attackBoostsOf, avoidanceBoostOf } from "./boosts.ts";
import { isWardedAgainst } from "./prayers.ts";
import type { SyncedPlayer, World } from "./worldContext.ts";

/** Why one player may not attack another where both stand now, or undefined when they may (#472). */
export function pvpRefusal(world: World, attackerId: string, targetId: string) {
  const fighter = (id: string) => {
    const player = world.player(id);
    return {
      combatLevel: combatLevel(player.skills),
      band: world.tiles[player.y]?.[player.x]?.wilderness,
    };
  };
  return wildernessAttackRefusal(fighter(attackerId), fighter(targetId));
}

/**
 * One swing, shot or cast at another player in `style`, which locks both of them (#472). It
 * applies the damage and both sides' experience and reports the swing; the caller spends the
 * attack's supplies and handles a death. A combat spell's extra effects stay with enemies.
 * A duel leaves its target alive until duel results can settle held stakes (#478).
 */
export function swingAtPlayer(
  world: World,
  attackerId: string,
  attacker: SyncedPlayer,
  targetId: string,
  target: SyncedPlayer,
  style: Style,
  minimumHealth = 0,
) {
  world.lock(attackerId);
  world.lock(targetId);
  const hit = pvpHit(
    flatPlayerOf(attacker),
    style,
    attackBoostsOf(world, attackerId),
    { ...flatPlayerOf(target), health: target.health - minimumHealth },
    {
      avoidanceBonus: avoidanceBoostOf(world, targetId),
      warded: isWardedAgainst(world, targetId, style),
    },
    world.random,
  );
  target.health -= hit.damage;
  for (const [field, gained] of hit.attackerXp)
    world.earnXp(attacker, field, gained);
  for (const [field, gained] of hit.targetXp)
    world.earnXp(target, field, gained);
  return hit;
}
