import { dropFromSlot } from "./dropping.ts";
import type { Eating } from "./eating.ts";
import type { World } from "./worldContext.ts";

/** This tick's queued eats, then its queued drops, each from the slot it named. */
export function applySlotIntents(world: World, eating: Eating) {
  for (const [id, slot] of world.queuedEats) eating.eat(id, slot);
  world.queuedEats.clear();
  for (const [id, { slot, amount }] of world.queuedDrops)
    dropFromSlot(world, id, slot, amount);
  world.queuedDrops.clear();
}
