import {
  flatPlayerOf,
  DELICIOUS_BUFF_INTERVAL_TICKS,
  DELICIOUS_BUFF_PERCENT,
  DELICIOUS_BUFF_TICKS,
  EAT_INTERVAL_TICKS,
  EMPTY_SLOT,
  FOOD_HEALS,
  HEALING_POOL_INTERVAL_TICKS,
  itemParts,
  potionOf,
  potionEffect,
  POTION_BUFF_TICKS,
  REGEN_INTERVAL_TICKS,
  REGEN_PERCENT_OF_MAX_HEALTH,
} from "@runic/shared";
import type { Duels } from "./duels.ts";
import type { PlayerAttackAction } from "./playerAttackAction.ts";
import { maxHealthTotal, type World } from "./worldContext.ts";

/** Eating food and drinking potions, and the healing and Virtues that follow (spec §6, #221, #222). */
export class Eating {
  constructor(
    private readonly world: World,
    private readonly attacks: PlayerAttackAction,
    private readonly duels: Duels,
  ) {}

  eat(id: string, slot: number) {
    const player = this.world.state.players.get(id)!;
    const unsynced = this.world.unsyncedPlayers.get(id)!;
    const parts = itemParts(player.inventory[slot]);
    const food = FOOD_HEALS.get(parts.base);
    const potion = potionOf(parts.base);
    if (food === undefined && !potion) return;
    const refusal = this.duels.optionRefusal(
      id,
      potion ? "noPotions" : "noFood",
    );
    if (refusal) return this.world.tell(id, refusal);
    if (this.world.state.tick < unsynced.nextEatTick) return;
    unsynced.nextEatTick = this.world.state.tick + EAT_INTERVAL_TICKS;
    this.attacks.delayAfterEating(id);
    if (--player.inventoryCounts[slot]! === 0)
      player.inventory[slot] = EMPTY_SLOT;
    // Not at full health, or a swing later this tick could save it from being lost.
    if (food && player.health < player.maxHealth) {
      unsynced.healingPool.push(
        ...Array<number>(food.ticks).fill(food.perTick),
      );
    }
    // A Delicious fish heals on its own afterwards, and another one only refreshes it (#221).
    if (parts.quality === "delicious") {
      unsynced.delicious = {
        perTick: food!.perTick,
        nextHealTick: this.world.state.tick + DELICIOUS_BUFF_INTERVAL_TICKS,
        endTick: this.world.state.tick + DELICIOUS_BUFF_TICKS,
      };
      this.world.events.push({
        type: "delicious",
        player: id,
        ticks: DELICIOUS_BUFF_TICKS,
      });
    }
    // A potion's Virtue replaces the heal: two minutes of it, refreshed never stacked (#222).
    if (potion) {
      unsynced.potion = {
        potion,
        endTick: this.world.state.tick + POTION_BUFF_TICKS,
        // A Fortitude potion's share is worked out once, on the normal max.
        bonus: Math.round(
          (maxHealthTotal(flatPlayerOf(player)) *
            potionEffect(potion, "fortitude")) /
            100,
        ),
      };
      this.world.fitHealth(id);
      this.world.events.push({
        type: "potion",
        player: id,
        potion,
        ticks: POTION_BUFF_TICKS,
      });
    }
    this.world.events.push({ type: "eaten", player: id });
  }

  /** One tick of a living player's healing: regeneration outside the lock, the healing pool, a Delicious fish's own healing, and a potion's Virtue running out (spec §6, #221, #222). */
  heal(id: string, tick: number) {
    const player = this.world.player(id);
    const unsynced = this.world.unsynced(id);
    if (tick % REGEN_INTERVAL_TICKS === 0 && tick >= unsynced.lockEndTick) {
      const heals = Math.ceil(
        (player.maxHealth * REGEN_PERCENT_OF_MAX_HEALTH) / 100,
      );
      player.health = Math.min(player.health + heals, player.maxHealth);
    }
    if (
      tick % HEALING_POOL_INTERVAL_TICKS === 0 &&
      unsynced.healingPool.length > 0
    ) {
      const amount = Math.min(
        unsynced.healingPool.shift()!,
        player.maxHealth - player.health,
      );
      player.health += amount;
      if (amount > 0)
        this.world.events.push({ type: "healed", player: id, amount });
    }
    // A Delicious fish heals through a fight, where regeneration pauses (#221).
    const { delicious, potion } = unsynced;
    if (delicious) {
      if (tick >= delicious.nextHealTick) {
        delicious.nextHealTick += DELICIOUS_BUFF_INTERVAL_TICKS;
        const amount = Math.min(
          Math.round((delicious.perTick * DELICIOUS_BUFF_PERCENT) / 100),
          player.maxHealth - player.health,
        );
        player.health += amount;
        if (amount > 0)
          this.world.events.push({ type: "healed", player: id, amount });
      }
      if (tick >= delicious.endTick) unsynced.delicious = undefined;
    }
    // A potion's Virtue runs out like the Delicious buff's healing does (#222): the
    // unspent Fortitude bonus is lost, and health settles on the normal max.
    if (potion && tick >= potion.endTick) {
      unsynced.potion = undefined;
      this.world.fitHealth(id);
    }
    if (player.health === player.maxHealth) unsynced.healingPool.length = 0;
  }
}
