import {
  heldCount,
  addItems,
  removeItems,
  TRADE_RANGE_TILES,
  TRADE_REQUEST_TICKS,
  tilesApart,
  tradeRefusal,
  tradeItemRefusal,
  type TradeOfferEntry,
  type WorldEvent,
  type TradeSide,
} from "@runic/shared";
import { isInventorySlot, type World } from "./worldContext.ts";

type Inventory = { items: string[]; counts: number[] };
/** The room commits both proposed inventories before the swap. False cancels the trade. */
export type CompleteTrade = (
  event: Extract<WorldEvent, { type: "tradeCompleted" }>,
  mine: Inventory,
  theirs: Inventory,
) => boolean;

/**
 * Trading between two players: the request, the answer that opens the window, and the window.
 * Its state is unsynced, so the client learns of a trade only through world events and the
 * `Player` schema gains no field.
 */
export class Trading {
  /** Each asker's one outstanding request, until the answer or the lapse. */
  private requests = new Map<string, { to: string; expireTick: number }>();
  /** Each player in an open window, and who they trade with: both directions of every pair. */
  private open = new Map<
    string,
    {
      other: string;
      accepted: boolean;
      deal: { screen: "offer" | "confirm"; revision: number };
      offer: Map<string, number>;
    }
  >();

  constructor(private readonly world: World) {}

  /**
   * `id` asks `targetId` to trade, or answers their request, which opens the window at once
   * when the two are still within range. Returns true when the window opens.
   */
  trade(id: string, targetId: string) {
    const { world } = this;
    const me = world.state.players.get(id);
    const them = world.state.players.get(targetId);
    if (!me) return;
    if (id === targetId)
      return world.tell(id, "You can't trade with yourself.");
    if (!them) return world.tell(id, "That player is not online.");
    const asked = this.requests.get(targetId);
    const answering = asked?.to === id && world.state.tick < asked.expireTick;
    const distance = tilesApart(me, them);
    if (answering && distance > TRADE_RANGE_TILES)
      return world.tell(id, "You need to be closer to trade.");
    const refusal = tradeRefusal(
      this.sideOf(id),
      { ...this.sideOf(targetId), username: them.username },
      distance,
    );
    if (refusal) return world.tell(id, refusal);
    if (answering) {
      this.openWindow(id, targetId);
      return true;
    }
    this.requests.set(id, {
      to: targetId,
      expireTick: world.state.tick + TRADE_REQUEST_TICKS,
    });
    world.tell(targetId, `${me.username} wishes to trade with you.`);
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
    this.show(id, otherTrim, ownChange);
  }

  accept(id: string, revision: number, complete?: CompleteTrade) {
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
      const mine = this.preview(id);
      const theirs = this.preview(side.other);
      if (mine === "missing" || theirs === "missing") return this.missing(id);
      if (mine === "full")
        return this.world.tell(id, "You don't have room for that trade");
      if (partner.accepted) {
        if (theirs === "full") {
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
    const line = "An offered item is missing, so the trade is cancelled.";
    this.finish(id, line, line);
  }

  private preview(id: string) {
    const player = this.world.player(id);
    const items = [...player.inventory],
      counts = [...player.inventoryCounts];
    const side = this.open.get(id)!;
    for (const [item, count] of side.offer) {
      if (heldCount(items, counts, item) < count) return "missing";
      removeItems(items, counts, item, count);
    }
    for (const [item, count] of this.open.get(side.other)!.offer)
      if (addItems(items, counts, item, count)) return "full";
    return { items, counts };
  }

  private show(
    id: string,
    otherTrim?: TradeOfferEntry,
    ownChange?: TradeOfferEntry,
  ) {
    const { other } = this.open.get(id)!;
    for (const player of [id, other]) {
      const side = this.open.get(player)!;
      const partner = this.open.get(side.other)!;
      this.world.events.push({
        type: "tradeOffers",
        player,
        ...side.deal,
        accepted: side.accepted,
        theyAccepted: partner.accepted,
        yours: this.entries(player),
        theirs: this.entries(side.other),
        changed: player === id ? otherTrim : ownChange,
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
    this.finish(id, "You cancel the trade.", `${name} cancels the trade.`);
  }

  /** Cancels both sides of the trade. Call when accepting a non-trade gameplay intent, before it can change the inventory. */
  cancel(id: string, reason = "took another action") {
    if (!this.open.has(id)) return;
    const name = this.world.player(id).username;
    this.finish(
      id,
      `You ${reason}, so the trade is cancelled.`,
      `${name} ${reason}, so the trade is cancelled.`,
    );
  }

  /** The player left or dropped, so their request and trade end. */
  forget(id: string) {
    this.requests.delete(id);
    this.cancel(id, "lost connection");
  }

  /** Lets requests that nobody answered in time lapse. */
  advance() {
    for (const [id, request] of this.requests)
      if (this.world.state.tick >= request.expireTick) this.requests.delete(id);
  }

  /** Opens one window for the pair, and drops every request that involved either, so none reopens it later. */
  private openWindow(answererId: string, askerId: string) {
    const { world } = this;
    const deal: { screen: "offer" | "confirm"; revision: number } = {
      screen: "offer",
      revision: 0,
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
    for (const [asker, { to }] of this.requests)
      if ([asker, to].some((p) => p === answererId || p === askerId))
        this.requests.delete(asker);
    world.events.push(
      {
        type: "tradeOpened",
        player: answererId,
        with: world.player(askerId).username,
      },
      {
        type: "tradeOpened",
        player: askerId,
        with: world.player(answererId).username,
      },
    );
  }

  private sideOf(id: string): TradeSide {
    return {
      canAct: this.world.canAct(id),
      inCombatLock: this.world.lockRunning(id),
      trading: this.open.has(id),
    };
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
