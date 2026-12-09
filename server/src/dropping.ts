import { COLLECTED_FROM, EMPTY_SLOT, itemTag, VILLAGERS } from "@runic/shared";
import type { World } from "./worldContext.ts";

/** Drops `amount` of a slot, or all of it, onto the player's tile. A part drop is one ground item, and the rest stays in the slot. A quest item another villager handed over is lost instead (village spec §10). */
export function dropFromSlot(
  world: World,
  id: string,
  slot: number,
  amount = Infinity,
) {
  const player = world.player(id);
  const item = player.inventory[slot]!;
  if (!item) return;
  const count = Math.min(amount, player.inventoryCounts[slot]!);
  const { username } = player;
  const collector = COLLECTED_FROM.get(item);
  if (collector)
    world.events.push({
      type: "told",
      player: id,
      line: `The ${itemTag(item)} is lost. ${VILLAGERS[collector].name} may have it back.`,
      items: [item],
    });
  else world.groundItems.spawn(player, item, count, username, world.state.tick);
  player.inventoryCounts[slot]! -= count;
  if (!player.inventoryCounts[slot]) player.inventory[slot] = EMPTY_SLOT;
}
