import {
  flatPlayerOf,
  addItems,
  mixRefusal,
  potionMixedFrom,
  POTIONS,
  removeItems,
} from "@runic/shared";
import { isInventorySlot, type World } from "./worldContext.ts";

/**
 * Mixing a potion: `slot` and `base` come straight off the network, so anything but a slot
 * holding a plant that mixes into `base` is ignored. `base` is the vial for a plain potion,
 * or the plain potion a Brinewort strengthens (#397). Like a move it skips the queue and
 * touches no action, as nothing waits on it (#222).
 */
export function mixPotion(
  world: World,
  id: string,
  slot: number,
  base: unknown = "vial",
) {
  if (!world.canAct(id) || !isInventorySlot(slot) || typeof base !== "string")
    return;
  const player = world.state.players.get(id)!;
  const potion = potionMixedFrom(player.inventory[slot]!, base);
  if (!potion) return;
  const refusal = mixRefusal(potion, flatPlayerOf(player));
  if (refusal) {
    world.events.push({ type: "told", player: id, line: refusal });
    return;
  }
  // One base and one plant become one potion, wherever each was (#222).
  const { inventory, inventoryCounts } = player;
  removeItems(inventory, inventoryCounts, POTIONS[potion].base, 1);
  removeItems(inventory, inventoryCounts, POTIONS[potion].plant, 1);
  addItems(inventory, inventoryCounts, potion, 1);
  world.earnXp(player, "herblawXp", POTIONS[potion].xp);
}
