import {
  heldCount,
  addItems,
  isDuelOption,
  noDuelOptions,
  removeItems,
  tradeItemRefusal,
  type DuelOption,
  type DuelOptions,
  type TradeKind,
  type TradeOfferEntry,
  type WorldEvent,
} from "@runic/shared";
import type { Duels, SaveDuel } from "./duels.ts";
import { TradeRequests } from "./tradeRequests.ts";
import { isInventorySlot, type World } from "./worldContext.ts";

type Inventory = { items: string[]; counts: number[] };
/** What both sides of one window share. A trade's `options` stay off and unused. */
type WindowDeal = {
  kind: TradeKind;
  screen: "offer" | "confirm";
  revision: number;
  options: DuelOptions;
  /** The latest change to the options, highlighted for the other player until the next change. */
  toggled?: { by: string; option: DuelOption };
};
/** The room commits both proposed inventories before the swap. False cancels the trade. */
export type CompleteTrade = (
  event: Extract<WorldEvent, { type: "tradeCompleted" }>,
  mine: Inventory,
  theirs: Inventory,
) => boolean;

/**
 * Trading between two players: the request, the answer that opens the window, and the window.
 * A duel's request and window are a trade's, with the arena's checks and an options row; its
 * final Accept starts a duel. Its state is unsynced, so the client learns of a trade only
 * through world events and the `Player` schema gains no field.
 */
export class Trading {
  /** Each player in an open window, and who they trade with: both directions of every pair. */
  private open = new Map<
    string,
    {
      other: string;
      accepted: boolean;
      deal: WindowDeal;
      offer: Map<string, number>;
    }
  >();

  private readonly requests: TradeRequests;

  constructor(
    private readonly world: World,
    private readonly duels: Duels,
  ) {
    this.requests = new TradeRequests(
      world,
      duels,
      (id) => this.open.has(id) || duels.inDuel(id),
    );
  }

  /**
   * `id` asks `targetId` to trade or duel, or answers their request of the same kind, which
   * opens the window at once when the two are still within range. Returns true when it opens.
   */
  trade(id: string, targetId: string, kind: TradeKind = "trade") {
    if (!this.requests.ask(id, targetId, kind)) return false;
    this.openWindow(id, targetId, kind);
    return true;
  }

  /** Turns one option of an open Duel window on or off, clearing both acceptances. */
  toggleOption(id: string, option: unknown) {
    const side = this.open.get(id);
    if (
      !side ||
      side.deal.kind !== "duel" ||
      side.deal.screen !== "offer" ||
      !isDuelOption(option) ||
      !this.world.canAct(id)
    )
      return;
    const { deal } = side;
    deal.options[option] = !deal.options[option];
    deal.toggled = { by: id, option };
    side.accepted = this.open.get(side.other)!.accepted = false;
    deal.revision++;
    this.show(id);
  }

  /** Adds to the offer from the live inventory, leaving the items in place. */
  offer(id: string, slot: number, item: string, amount: number) {
    const side = this.open.get(id);
    if (
      !side ||
      side.deal.screen !== "offer" ||
      !isInventorySlot(slot) ||
      typeof item !== "string" ||
      !item
    )
      return;
    if (!Number.isSafeInteger(amount) || amount <= 0 || !this.world.canAct(id))
      return;
    const player = this.world.player(id);
    if (player.inventory[slot] !== item) return;
    const refusal = tradeItemRefusal(item);
    if (refusal) return this.world.tell(id, refusal);
    const current = side.offer.get(item) ?? 0;
    const held = heldCount(player.inventory, player.inventoryCounts, item);
    this.changeOffer(id, item, current + Math.min(amount, held - current));
  }

  /** Withdraws from the player's offer. The item guards against indexes that have shifted. */
  withdraw(id: string, index: number, item: string, amount: number) {
    const side = this.open.get(id);
    if (
      !side ||
      side.deal.screen !== "offer" ||
      !isInventorySlot(index) ||
      typeof item !== "string"
    )
      return;
    if (!Number.isSafeInteger(amount) || amount <= 0 || !this.world.canAct(id))
      return;
    if ([...side.offer.keys()][index] !== item) return;
    const current = side.offer.get(item)!;
    this.changeOffer(id, item, Math.max(0, current - amount));
  }

  /** Rechecks both offers against the live inventories before sending snapshots. */
  private changeOffer(id: string, item: string, count: number) {
    const side = this.open.get(id)!;
    const { other, offer } = side;
    const previous = offer.get(item) ?? 0;
    if (count === 0) offer.delete(item);
    else offer.set(item, count);

    const ownTrim = this.trimOffer(id);
    const otherTrim = this.trimOffer(other);
    const current = offer.get(item) ?? 0;
    const ownChange = current === previous ? ownTrim : { item, count: current };
    if (!ownChange && !otherTrim) return;

    side.accepted = this.open.get(other)!.accepted = false;
    side.deal.revision++;
    side.deal.toggled = undefined;
    this.show(id, otherTrim, ownChange);
  }

  accept(
    id: string,
    revision: number,
    complete?: CompleteTrade,
    saveDuel?: SaveDuel,
  ) {
    const side = this.open.get(id);
    if (
      !side ||
      side.accepted ||
      side.deal.revision !== revision ||
      !this.world.canAct(id)
    )
      return;
    const partner = this.open.get(side.other)!;
    const { deal } = side;
    if (deal.screen === "confirm") {
      const mine = this.inventoryAfterOffer(id);
      const theirs = this.inventoryAfterOffer(side.other);
      if (!mine || !theirs) return this.missing(id);
      // Stakes leave and nothing arrives until a duel ends, so a duel has no room to check.
      if (deal.kind === "duel") {
        if (partner.accepted) {
          const result = this.duels.start(
            [
              { id, stake: this.entries(id), inventory: mine },
              {
                id: side.other,
                stake: this.entries(side.other),
                inventory: theirs,
              },
            ],
            deal.options,
            saveDuel,
          );
          if (result === "refused") return;
          if (result === "unsettledStake") {
            const line = "A stake from an earlier duel is still being held.";
            return this.finish(id, line, line);
          }
          if (result === "unsaved") {
            const line = "The duel could not be saved. No stakes were taken.";
            return this.finish(id, line, line);
          }
          return this.finish(id, "The duel begins.", "The duel begins.");
        }
        side.accepted = true;
        return this.show(id);
      }
      if (!this.addOffer(mine, side.other))
        return this.world.tell(id, "You don't have room for that trade");
      if (partner.accepted) {
        if (!this.addOffer(theirs, id)) {
          partner.accepted = false;
          this.world.tell(side.other, "You don't have room for that trade");
          return this.show(id);
        }
        const event = {
          type: "tradeCompleted",
          player: id,
          other: side.other,
          yours: this.entries(id),
          theirs: this.entries(side.other),
        } as const;
        // Commit the proposed inventories before either can reach a logout or periodic save.
        if (complete && !complete(event, mine, theirs)) {
          const line = "The trade could not be saved. No items changed hands.";
          return this.finish(id, line, line);
        }
        if (!complete) this.world.events.push(event);
        for (const [player, result] of [
          [id, mine],
          [side.other, theirs],
        ] as const) {
          const target = this.world.player(player);
          this.world.queuedEats.delete(player);
          this.world.queuedDrops.delete(player);
          result.items.forEach((item, i) => {
            target.inventory[i] = item;
            target.inventoryCounts[i] = result.counts[i]!;
          });
        }
        return this.finish(id, "Trade complete.", "Trade complete.");
      }
      side.accepted = true;
      return this.show(id);
    }
    side.accepted = true;
    if (partner.accepted) {
      deal.screen = "confirm";
      deal.revision++;
      side.accepted = partner.accepted = false;
    }
    this.show(id);
  }

  private missing(id: string) {
    const { kind } = this.open.get(id)!.deal;
    const line = `An offered item is missing, so the ${kind} is cancelled.`;
    this.finish(id, line, line);
  }

  /** The player's inventory after the offer leaves, or undefined if anything offered is missing. */
  private inventoryAfterOffer(id: string) {
    const player = this.world.player(id);
    const items = [...player.inventory],
      counts = [...player.inventoryCounts];
    const side = this.open.get(id)!;
    for (const [item, count] of side.offer) {
      if (heldCount(items, counts, item) < count) return;
      removeItems(items, counts, item, count);
    }
    return { items, counts };
  }

  /** Tries to fit the incoming offer into the proposed inventory. */
  private addOffer({ items, counts }: Inventory, from: string) {
    for (const [item, count] of this.open.get(from)!.offer)
      if (addItems(items, counts, item, count)) return false;
    return true;
  }

  /** Sends both players the window; `id` made the change, which the other sees highlighted. */
  private show(
    id: string,
    otherTrim?: TradeOfferEntry,
    ownChange?: TradeOfferEntry,
  ) {
    const { other, deal } = this.open.get(id)!;
    const { kind, screen, revision, options, toggled } = deal;
    for (const player of [id, other]) {
      const side = this.open.get(player)!;
      const partner = this.open.get(side.other)!;
      const changedOption =
        toggled?.by === player ? undefined : toggled?.option;
      this.world.events.push({
        type: "tradeOffers",
        player,
        screen,
        revision,
        accepted: side.accepted,
        theyAccepted: partner.accepted,
        yours: this.entries(player),
        theirs: this.entries(side.other),
        changed: player === id ? otherTrim : ownChange,
        ...(kind === "duel" && {
          duel: {
            options: { ...options },
            ...(changedOption && { changed: changedOption }),
          },
        }),
      });
    }
  }

  private entries(id: string) {
    return Array.from(this.open.get(id)!.offer, ([item, count]) => ({
      item,
      count,
    }));
  }

  private trimOffer(id: string): TradeOfferEntry | undefined {
    const { offer } = this.open.get(id)!;
    const { inventory, inventoryCounts } = this.world.player(id);
    let changed: TradeOfferEntry | undefined;
    for (const [item, offered] of offer) {
      const count = heldCount(inventory, inventoryCounts, item);
      if (count >= offered) continue;
      if (count > 0) offer.set(item, count);
      else offer.delete(item);
      changed = { item, count };
    }
    return changed;
  }

  /** Closes the player's window for both of them. */
  close(id: string) {
    const other = this.open.get(id)?.other;
    if (!other) return;
    const name = this.world.player(id).username;
    const { kind } = this.open.get(id)!.deal;
    this.finish(id, `You cancel the ${kind}.`, `${name} cancels the ${kind}.`);
  }

  /** Cancels both sides of the trade. Call when accepting a non-trade gameplay intent, before it can change the inventory. */
  cancel(id: string, reason = "took another action") {
    const side = this.open.get(id);
    if (!side) return;
    const name = this.world.player(id).username;
    const { kind } = side.deal;
    this.finish(
      id,
      `You ${reason}, so the ${kind} is cancelled.`,
      `${name} ${reason}, so the ${kind} is cancelled.`,
    );
  }

  /** The player left or dropped, so their request and trade end. */
  forget(id: string) {
    this.requests.forget(id);
    this.cancel(id, "lost connection");
  }

  /** Lets requests that nobody answered in time lapse. */
  advance() {
    this.requests.lapse();
  }

  /** Opens one window for the pair, and drops every request that involved either, so none reopens it later. */
  private openWindow(answererId: string, askerId: string, kind: TradeKind) {
    const { world } = this;
    const deal: WindowDeal = {
      kind,
      screen: "offer",
      revision: 0,
      options: noDuelOptions(),
    };
    this.open.set(answererId, {
      other: askerId,
      accepted: false,
      deal,
      offer: new Map(),
    });
    this.open.set(askerId, {
      other: answererId,
      accepted: false,
      deal,
      offer: new Map(),
    });
    this.requests.forgetPair(answererId, askerId);
    const duel = kind === "duel" && { duel: true as const };
    world.events.push(
      {
        type: "tradeOpened",
        player: answererId,
        with: world.player(askerId).username,
        ...duel,
      },
      {
        type: "tradeOpened",
        player: askerId,
        with: world.player(answererId).username,
        ...duel,
      },
    );
  }

  /** Ends the open trade of `id` and the player they trade with, each told why. */
  private finish(id: string, selfLine: string, otherLine: string) {
    const { other } = this.open.get(id)!;
    this.open.delete(id);
    this.open.delete(other);
    this.world.tell(id, selfLine);
    this.world.tell(other, otherLine);
    this.world.events.push(
      { type: "tradeClosed", player: id },
      { type: "tradeClosed", player: other },
    );
  }
}
