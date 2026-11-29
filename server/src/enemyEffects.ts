import {
  BURN_INTERVAL_TICKS,
  burnDamage,
  refreshEffect,
  type ActiveSpellEffect,
  type SpellEffect,
  type SpellElement,
} from "@runic/shared";
import type { SyncedEnemy } from "./enemyState.ts";

const ELEMENTS = [
  "air",
  "water",
  "earth",
  "fire",
] as const satisfies readonly SpellElement[];

/** One running effect per element. Synced flags tell the client what to show. */
export class EnemyEffects {
  private active: Partial<Record<SpellElement, ActiveSpellEffect>> = {};

  private burn?: { player: string; damage: number; nextTick: number };

  get accuracyPenalty() {
    return this.active.air?.strength ?? 0;
  }

  apply(
    enemy: SyncedEnemy,
    effect: SpellEffect,
    tick: number,
    nextSwingTick: number,
    player: string,
    damage: number,
  ) {
    const { element } = effect;
    const startTick =
      element === "water" ? Math.max(tick, nextSwingTick) : tick;
    const active = refreshEffect(effect, this.active[element], tick, startTick);
    this.active[element] = active;
    if (element === "fire") {
      this.burn = {
        player,
        damage: burnDamage(damage, active.strength),
        nextTick: tick + BURN_INTERVAL_TICKS,
      };
    }
    enemy[element] = true;
  }

  /** The last hit lands on the end tick, before the other effects expire. */
  advanceBurn(enemy: SyncedEnemy, tick: number) {
    const burn = this.burn;
    if (!burn || tick < burn.nextTick) return;
    burn.nextTick += BURN_INTERVAL_TICKS;
    if (tick === this.active.fire!.endTick) {
      this.burn = undefined;
      delete this.active.fire;
      enemy.fire = false;
    }
    return burn;
  }

  advance(enemy: SyncedEnemy, tick: number) {
    for (const element of ELEMENTS) {
      const effect = this.active[element];
      if (effect && tick >= effect.endTick) {
        delete this.active[element];
        enemy[element] = false;
      }
    }
  }

  clear(enemy: SyncedEnemy) {
    this.active = {};
    this.burn = undefined;
    for (const element of ELEMENTS) enemy[element] = false;
  }
}
