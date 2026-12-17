import {
  heldCount,
  TRADE_RANGE_TILES,
  TRADE_REQUEST_TICKS,
  tilesApart,
  tradeRefusal,
  tradeItemRefusal,
  type TradeOfferEntry,
  type TradeSide,
} from "@runic/shared";
import { isInventorySlot, type World } from "./worldContext.ts";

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
    { other: string; offer: Map<string, number> }
  >();

  constructor(private readonly world: World) {}

  /**
   * `id` asks `targetId` to trade, or answers their request, which opens the window at once
   * when the two are still within range. A refusal is told to `id`.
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
    if (answering) return this.openWindow(id, targetId);
    this.requests.set(id, {
      to: targetId,
      expireTick: world.state.tick + TRADE_REQUEST_TICKS,
    });
    world.tell(targetId, `${me.username} wishes to trade with you.`);
  }

  /** Adds to the offer from the live inventory, leaving the items in place. */
  offer(id: string, slot: number, item: string, amount: number) {
    const side = this.open.get(id);
    if (!side || !isInventorySlot(slot) || typeof item !== "string" || !item)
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
    if (!side || !isInventorySlot(index) || typeof item !== "string") return;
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

    const entriesOf = (player: string) =>
      Array.from(this.open.get(player)!.offer, ([item, count]) => ({
        item,
        count,
      }));
    const yours = entriesOf(id);
    const theirs = entriesOf(other);
    this.world.events.push(
      { type: "tradeOffers", player: id, yours, theirs, changed: otherTrim },
      {
        type: "tradeOffers",
        player: other,
        yours: theirs,
        theirs: yours,
        changed: ownChange,
      },
    );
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
    this.cancel(id, "You cancel the trade.", `${name} cancels the trade.`);
  }

  /** The player left or dropped: whoever traded with them is told, and their own requests go. */
  forget(id: string) {
    this.requests.delete(id);
    const other = this.open.get(id)?.other;
    if (!other) return;
    const name = this.world.player(id).username;
    this.open.delete(id);
    this.open.delete(other);
    this.world.tell(other, `${name} left, so the trade is cancelled.`);
    this.world.events.push({ type: "tradeClosed", player: other });
  }

  /** Lets requests that nobody answered in time lapse. */
  advance() {
    for (const [id, request] of this.requests)
      if (this.world.state.tick >= request.expireTick) this.requests.delete(id);
  }

  /** Opens one window for the pair, and drops every request that involved either, so none reopens it later. */
  private openWindow(answererId: string, askerId: string) {
    const { world } = this;
    this.open.set(answererId, { other: askerId, offer: new Map() });
    this.open.set(askerId, { other: answererId, offer: new Map() });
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
  private cancel(id: string, selfLine: string, otherLine: string) {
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
