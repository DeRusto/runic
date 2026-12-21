import {
  addItemsOrBank,
  duelArenaRefusal,
  duelOptionRefusal,
  type DuelOption,
  type DuelOptions,
  type Tile,
  type TradeOfferEntry,
  type WorldEvent,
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
  private readonly forfeits = new Set<string>();
  /**
   * Each duellist's result and the tick it was made, by username, for a reconnect or next login. A
   * connected player has it live, so theirs goes a tick later; a disconnected or departed one keeps it.
   */
  private readonly missed = new Map<
    string,
    { tick: number; events: WorldEvent[] }
  >();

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

  /** Gives up `id`'s duel when the tick settles; ignored outside one. */
  forfeit(id: string) {
    if (this.inDuel(id)) this.forfeits.add(id);
  }

  /** What `id` missed of their last duel's end while disconnected, once; their username keys it across a new login. */
  missedFor(id: string): WorldEvent[] {
    const username = this.world.state.players.get(id)?.username;
    const events = this.missed.get(username ?? "")?.events ?? [];
    this.missed.delete(username ?? "");
    return events.map((event) => ({ ...event, player: id }) as WorldEvent);
  }

  /** The `duelStarted` event for a duellist who rejoins a running duel, which they may never have received. */
  stateFor(id: string): WorldEvent[] {
    const duel = this.running.get(id);
    const opponent = duel?.players.find((player) => player.id !== id);
    if (!duel || !opponent) return [];
    return [
      {
        type: "duelStarted",
        player: id,
        opponent: this.world.player(opponent.id).username,
        options: { ...duel.options },
      },
    ];
  }

  /** Drops results already delivered live: a tick old, for a player who is still here and connected. */
  forgetDelivered() {
    for (const [username, { tick }] of this.missed) {
      const here = [...this.world.state.players].find(
        ([, player]) => player.username === username,
      );
      if (
        tick < this.world.state.tick &&
        here &&
        !this.world.unsynced(here[0]).dropped
      )
        this.missed.delete(username);
    }
  }

  /** A duellist leaving the world forfeits, settled before they go so the opponent is paid. */
  leave(id: string, save?: SaveDuelEnd) {
    const duel = this.running.get(id);
    if (!duel) return;
    this.resolve(duel, [id], save);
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
   * After the tick's hits: one who forfeited or whose dropped connection's combat lock has run out
   * loses, or both draw (#479). Failing that, a duellist at 0 health loses, or both at 0 draw (#478). Neither goes through death. Both leave for the arena gate, and the stakes are paid
   * once `save` commits.
   */
  settle(save?: SaveDuelEnd) {
    for (const duel of new Set(this.running.values())) {
      // A forfeit stands even if the opponent fell on the same tick.
      let losers = duel.players.filter(
        ({ id }) => this.forfeits.has(id) || this.lockLapsed(id),
      );
      if (!losers.length)
        losers = duel.players.filter(
          ({ id }) => this.world.state.players.get(id)?.health === 0,
        );
      if (losers.length)
        this.resolve(
          duel,
          losers.map(({ id }) => id),
          save,
        );
    }
    this.forfeits.clear();
  }

  /** One loser means the other wins; both losing is a draw. */
  private resolve(duel: Duel, losers: string[], save?: SaveDuelEnd) {
    const winner =
      losers.length === 1
        ? duel.players.find(({ id }) => id !== losers[0])!.id
        : undefined;
    this.end(duel, winner, save);
  }

  private lockLapsed(id: string) {
    return this.world.unsynced(id).dropped && !this.world.lockRunning(id);
  }

  private end(duel: Duel, winner: string | undefined, save?: SaveDuelEnd) {
    for (const { id } of duel.players) {
      this.running.delete(id);
      const player = this.world.player(id);
      endPlayerPairing(this.world, id);
      this.world.clearAction(id);
      // A duel death is never a Respawn: nothing drops and experience stays.
      if (player.health === 0 || winner !== id) {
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
      const missed: WorldEvent[] = [];
      const say = (line: string) => {
        this.world.tell(id, line);
        missed.push({ type: "told", player: id, line });
      };
      this.world.events.push({
        type: "duelEnded",
        player: id,
        opponent,
        result,
      });
      missed.push({ type: "duelEnded", player: id, opponent, result });
      say(RESULT_LINES[result](opponent));
      if (!saved) {
        say(
          "The duel's result could not be saved. Both stakes are still held.",
        );
        this.keepResult(id, missed);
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
        say("What didn't fit in your inventory went to your bank.");
      this.keepResult(id, missed);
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

  /** A player who has gone or dropped can't be told now, so they are when they come back. */
  private keepResult(id: string, events: WorldEvent[]) {
    this.missed.set(this.world.player(id).username, {
      tick: this.world.state.tick,
      events,
    });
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
