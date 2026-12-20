import {
  addItemsOrBank,
  duelArenaRefusal,
  duelOptionRefusal,
  type DuelOption,
  type DuelOptions,
  type Tile,
  type TradeOfferEntry,
} from "@runic/shared";
import { endPrayers } from "./prayers.ts";
import { endPlayerPairing } from "./pvpSwing.ts";
import type { VillagerWindows } from "./villagerWindows.ts";
import type { World } from "./worldContext.ts";

type Pen = { number: number; starts: [Tile, Tile] };
type Stake = { id: string; stake: TradeOfferEntry[] };
type Duel = { pen: Pen; players: [Stake, Stake]; options: DuelOptions };

type Slots = { items: string[]; counts: number[] };
type DuelEntry = Stake & { inventory: Slots };
type DuelPlacement = DuelEntry & { at: Tile };

const RESULT_LINES = {
  won: (opponent: string) => `You win the duel against ${opponent}.`,
  lost: (opponent: string) => `You lose the duel against ${opponent}.`,
  draw: (opponent: string) =>
    `The duel against ${opponent} is a draw. Your stake is returned.`,
};

/** Saves both entrants in their pen and holds both stakes before the duel starts. */
export type SaveDuel = (
  entrants: [DuelPlacement, DuelPlacement],
) => "saved" | "unsettledStake" | "unsaved";

/** One duellist's side of a finished duel: their stake, and their inventory and bank after the payout. */
type Payout = Stake & {
  inventory: Slots;
  bank: Slots;
  banked: boolean;
  /** What fit in neither a full inventory nor a full bank, left at the gate for its owner. */
  unplaced: TradeOfferEntry[];
};

/** A finished duel for the room to commit. `winner` is a player id, or undefined for a draw. */
export type DuelEnd = {
  winner?: string;
  options: DuelOptions;
  players: [Payout, Payout];
};

/**
 * Commits both saves with the payout, the duel log row and the deletion of both held stakes
 * in one transaction. False leaves the stakes held and nobody paid.
 */
export type SaveDuelEnd = (end: DuelEnd) => boolean;

/** The pens and running duels. The players learn of a duel through events. */
export class Duels {
  private readonly pens: Pen[] = [];
  private readonly running = new Map<string, Duel>();
  private gate?: Tile;

  constructor(
    private readonly world: World,
    private readonly windows: VillagerWindows,
  ) {
    const floors = new Map<number, Tile[]>();
    world.tiles.forEach((row, y) =>
      row.forEach(({ duelPen, duelFence, arenaGate }, x) => {
        if (arenaGate) this.gate = { x, y };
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

  optionRefusal(id: string, option: DuelOption) {
    return duelOptionRefusal(this.running.get(id)?.options, option);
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
      if (duel.options.noPrayer) endPrayers(player);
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

  /**
   * After the tick's hits: a duellist at 0 health loses, or both at 0 draw (#478). Neither goes
   * through death. Both leave for the arena gate, and the stakes are paid once `save` commits.
   */
  settle(save?: SaveDuelEnd) {
    for (const duel of new Set(this.running.values())) {
      const fallen = duel.players.filter(
        ({ id }) => this.world.state.players.get(id)?.health === 0,
      );
      if (!fallen.length) continue;
      const winner =
        fallen.length === 1
          ? duel.players.find((player) => player !== fallen[0])!.id
          : undefined;
      this.end(duel, winner, save);
    }
  }

  private end(duel: Duel, winner: string | undefined, save?: SaveDuelEnd) {
    for (const { id } of duel.players) {
      this.running.delete(id);
      const player = this.world.player(id);
      endPlayerPairing(this.world, id);
      this.world.clearAction(id);
      // A duel death is never a Respawn: nothing drops and experience stays.
      if (player.health === 0) {
        endPrayers(player);
        player.health = player.maxHealth;
      }
      Object.assign(player, this.gate);
      this.world.events.push({ type: "teleported", player: id });
    }

    const [one, two] = duel.players;
    const stakes = [...one.stake, ...two.stake];
    const payouts = duel.players.map((stake) =>
      this.payout(
        stake,
        winner === undefined ? stake.stake : winner === stake.id ? stakes : [],
      ),
    ) as [Payout, Payout];
    const saved =
      !save || save({ winner, options: { ...duel.options }, players: payouts });

    for (const [index, payout] of payouts.entries()) {
      const { id } = payout;
      const opponent = this.world.player(payouts[1 - index]!.id).username;
      const result =
        winner === undefined ? "draw" : winner === id ? "won" : "lost";
      this.world.events.push({
        type: "duelEnded",
        player: id,
        opponent,
        result,
      });
      this.world.tell(id, RESULT_LINES[result](opponent));
      if (!saved) {
        this.world.tell(
          id,
          "The duel's result could not be saved. Both stakes are still held.",
        );
        continue;
      }
      const player = this.world.player(id);
      for (const [live, paid] of [
        [player.inventory, payout.inventory.items],
        [player.inventoryCounts, payout.inventory.counts],
        [player.bank, payout.bank.items],
        [player.bankCounts, payout.bank.counts],
      ] as const)
        paid.forEach((value, i) => (live[i] = value));
      if (payout.banked)
        this.world.tell(
          id,
          "What didn't fit in your inventory went to your bank.",
        );
      // shortcut: winnings past a full inventory and bank drop at the gate and despawn like any drop, until payouts can wait somewhere safer.
      for (const { item, count } of payout.unplaced)
        this.world.groundItems.spawn(
          player,
          item,
          count,
          player.username,
          this.world.state.tick,
        );
    }
  }

  /** `id`'s inventory and bank with `won` added, inventory first. */
  private payout({ id, stake }: Stake, won: TradeOfferEntry[]): Payout {
    const player = this.world.player(id);
    const inventory = {
      items: [...player.inventory],
      counts: [...player.inventoryCounts],
    };
    const bank = { items: [...player.bank], counts: [...player.bankCounts] };
    const bankBefore = bank.counts.join();
    const unplaced = won.flatMap(({ item, count }) => {
      const left = addItemsOrBank(inventory, bank, item, count);
      return left ? [{ item, count: left }] : [];
    });
    const banked = bank.counts.join() !== bankBefore;
    return { id, stake, inventory, bank, banked, unplaced };
  }

  private freePen() {
    const occupied = new Set<number | undefined>();
    for (const { x, y } of this.world.state.players.values())
      occupied.add(this.world.tiles[y]?.[x]?.duelPen);
    for (const duel of this.running.values()) occupied.add(duel.pen.number);
    return this.pens.find(({ number }) => !occupied.has(number));
  }
}
