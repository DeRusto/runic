import {
  addItems,
  barterRefusal,
  drawBarterList,
  itemName,
  JORY_STAY_TICKS,
  JORY_STOPS,
  removeItems,
  type JoryStop,
  type Swap,
  type Tile,
} from "@runic/shared";
import type { VillagerWindows } from "./villagerWindows.ts";
import { Traveller } from "./worldState.ts";
import type { World } from "./worldContext.ts";

/** What a barter click carries: the swap's index in Jory's list, and the arrival whose list it was (#391). */
export type BarterIntent = { swap: number; arrival: number };

/** Empties a synced array and fills it with `values`. */
const refill = <T>(
  array: { clear(): void; push(...values: T[]): number },
  values: T[],
) => {
  array.clear();
  array.push(...values);
};

const MOVES_ON = "Jory packs up and moves on.";
const side = ({ item, count }: { item: string; count: number }) =>
  `${count} × ${itemName(item)}`;

/**
 * Jory's round and barter (#391): he stands at one stop at a time, for `JORY_STAY_TICKS` at each,
 * in `JORY_STOPS` order, and draws a new barter list on each arrival. His stops come from the
 * region's tiles; a region with none has no Jory. Nothing here is saved: a restart starts him over.
 */
export class JoryRound {
  private readonly stops: { stop: JoryStop; tile: Tile }[] = [];
  private readonly traveller = new Traveller();
  private list: Swap[] = [];
  private at = -1;
  private nextMoveTick = 0;

  constructor(
    private readonly world: World,
    private readonly windows: VillagerWindows,
  ) {
    world.state.jory = this.traveller;
    const found = new Map<JoryStop, Tile>();
    world.tiles.forEach((row, y) =>
      row.forEach(({ stop }, x) => {
        if (stop) found.set(stop, { x, y });
      }),
    );
    for (const stop of JORY_STOPS) {
      const tile = found.get(stop);
      if (tile) this.stops.push({ stop, tile });
    }
    if (this.stops.length) this.arriveAt(0);
  }

  /** First in the tick, before any click is applied, so a click lands on the stop he stands at now. */
  advance() {
    if (!this.stops.length || this.world.state.tick < this.nextMoveTick) return;
    this.leave();
    this.arriveAt((this.at + 1) % this.stops.length);
  }

  /**
   * One swap from Jory's list (#391). Both fields come straight off the network, so anything but a
   * whole index into this arrival's list, from a player with his barter window open, is ignored.
   * The server checks the player holds what he asks for and has room for what he gives.
   */
  barter(id: string, intent: BarterIntent) {
    const player = this.world.state.players.get(id);
    if (!player || !this.world.canAct(id)) return;
    if (!this.windows.windowOf(id, "barter")) return;
    const swap = Number.isInteger(intent?.swap)
      ? this.list[intent.swap]
      : undefined;
    if (!swap || intent.arrival !== this.traveller.arrival) return;
    const refusal = barterRefusal(swap, player);
    if (refusal) return this.world.tell(id, refusal);
    const items = [...player.inventory];
    const counts = [...player.inventoryCounts];
    removeItems(items, counts, swap.give.item, swap.give.count);
    if (addItems(items, counts, swap.get.item, swap.get.count))
      return this.world.tell(id, "You don't have room for that.");
    const { inventory, inventoryCounts } = player;
    removeItems(inventory, inventoryCounts, swap.give.item, swap.give.count);
    addItems(inventory, inventoryCounts, swap.get.item, swap.get.count);
    // What waited on a slot meant what was there before.
    this.world.queuedDrops.delete(id);
    this.world.queuedEats.delete(id);
    this.world.tell(
      id,
      `You swap ${side(swap.give)} for Jory's ${side(swap.get)}.`,
    );
  }

  /** Off the stop: its tile is plain ground again, windows on him shut, and walks to him are called off. */
  private leave() {
    const { tile } = this.stops[this.at]!;
    Object.assign(this.world.tiles[tile.y]![tile.x]!, {
      villager: undefined,
      blocks: false,
    });
    this.windows.shutAllOn("jory", MOVES_ON);
    for (const [id, { action }] of this.world.unsyncedPlayers) {
      const after =
        (action?.kind === "visiting" && action.villager === "jory") ||
        (action?.kind === "pickpocketing" && action.target === "jory");
      if (!after) continue;
      this.world.clearAction(id);
      this.world.tell(id, MOVES_ON);
    }
  }

  private arriveAt(at: number) {
    this.at = at;
    const { stop, tile } = this.stops[at]!;
    Object.assign(this.world.tiles[tile.y]![tile.x]!, {
      villager: "jory",
      blocks: true,
    });
    this.world.villagers.set("jory", tile);
    this.list = drawBarterList(this.world.random);
    const traveller = this.traveller;
    Object.assign(traveller, { stop, x: tile.x, y: tile.y });
    traveller.arrival++;
    refill(
      traveller.gives,
      this.list.map(({ give }) => give.item),
    );
    refill(
      traveller.giveCounts,
      this.list.map(({ give }) => give.count),
    );
    refill(
      traveller.gets,
      this.list.map(({ get }) => get.item),
    );
    refill(
      traveller.getCounts,
      this.list.map(({ get }) => get.count),
    );
    this.nextMoveTick = this.world.state.tick + JORY_STAY_TICKS;
  }
}
