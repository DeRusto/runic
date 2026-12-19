import {
  duelArenaRefusal,
  type DuelOptions,
  type Tile,
  type TradeOfferEntry,
} from "@runic/shared";
import type { VillagerWindows } from "./villagerWindows.ts";
import type { World } from "./worldContext.ts";

type Pen = { number: number; starts: [Tile, Tile] };
type Stake = { id: string; stake: TradeOfferEntry[] };
type Duel = { pen: Pen; players: [Stake, Stake]; options: DuelOptions };

type DuelEntry = Stake & {
  inventory: { items: string[]; counts: number[] };
};
type DuelPlacement = DuelEntry & { at: Tile };

/** Saves both entrants in their pen and holds both stakes before the duel starts. */
export type SaveDuel = (
  entrants: [DuelPlacement, DuelPlacement],
) => "saved" | "unsettledStake" | "unsaved";

/** The pens and running duels. The players learn of a duel through events. */
export class Duels {
  private readonly pens: Pen[] = [];
  private readonly running = new Map<string, Duel>();

  constructor(
    private readonly world: World,
    private readonly windows: VillagerWindows,
  ) {
    const floors = new Map<number, Tile[]>();
    world.tiles.forEach((row, y) =>
      row.forEach(({ duelPen, duelFence }, x) => {
        if (duelPen === undefined || duelFence) return;
        const floor = floors.get(duelPen) ?? [];
        floor.push({ x, y });
        floors.set(duelPen, floor);
      }),
    );
    for (const [number, floor] of floors)
      this.pens.push({ number, starts: [floor[0]!, floor.at(-1)!] });
  }

  /** Why these players can't ask for or agree a duel where they stand, or undefined. */
  refusal(ids: [string, string]) {
    const pen = this.penFor(ids);
    if (typeof pen === "string") return pen;
  }

  private penFor(ids: [string, string]): Pen | string {
    const pen = this.freePen();
    const bothOnGrounds = ids.every((id) => {
      const { x, y } = this.world.player(id);
      return this.world.tiles[y]?.[x]?.duelArena;
    });
    return duelArenaRefusal(bothOnGrounds, pen !== undefined) ?? pen!;
  }

  inDuel(id: string) {
    return this.running.has(id);
  }

  /** A duellist can attack only their opponent, and only their opponent can attack them. */
  attackRefusal(id: string, target?: string) {
    const duel = this.running.get(id);
    if (duel) {
      if (
        !duel.players.some((player) => player.id !== id && player.id === target)
      )
        return "You can only attack your duel opponent.";
    } else if (target !== undefined && this.inDuel(target)) {
      return "That player is in a duel.";
    }
  }

  /** With both entrants gone, the pen is empty. Their stakes stay held for settlement. */
  forgetIfEmpty(id: string) {
    const duel = this.running.get(id);
    if (
      duel &&
      duel.players.every((player) => !this.world.state.players.has(player.id))
    )
      for (const player of duel.players) this.running.delete(player.id);
  }

  /** Holds the stakes and moves both players only once their saves have committed. */
  start(
    entrants: [DuelEntry, DuelEntry],
    options: DuelOptions,
    save?: SaveDuel,
  ) {
    const [one, two] = entrants;
    const pen = this.penFor([one.id, two.id]);
    if (typeof pen === "string") {
      this.world.tell(one.id, pen);
      return "refused";
    }
    const result = save?.([
      { ...one, at: pen.starts[0] },
      { ...two, at: pen.starts[1] },
    ]);
    if (result && result !== "saved") return result;

    const duel: Duel = {
      pen,
      players: [
        { id: one.id, stake: one.stake },
        { id: two.id, stake: two.stake },
      ],
      options: { ...options },
    };
    for (const [index, { id, inventory }] of entrants.entries()) {
      this.running.set(id, duel);
      this.world.clearAction(id);
      this.world.queuedEats.delete(id);
      this.world.queuedDrops.delete(id);
      const player = this.world.player(id);
      Object.assign(player, pen.starts[index]);
      inventory.items.forEach((item, i) => {
        player.inventory[i] = item;
        player.inventoryCounts[i] = inventory.counts[i]!;
      });
      this.windows.shutWindow(id);
      this.world.events.push(
        { type: "teleported", player: id },
        {
          type: "duelStarted",
          player: id,
          opponent: this.world.player(entrants[1 - index]!.id).username,
          options: { ...duel.options },
        },
      );
    }
    return "started";
  }

  private freePen() {
    const occupied = new Set<number | undefined>();
    for (const { x, y } of this.world.state.players.values())
      occupied.add(this.world.tiles[y]?.[x]?.duelPen);
    for (const duel of this.running.values()) occupied.add(duel.pen.number);
    return this.pens.find(({ number }) => !occupied.has(number));
  }
}
