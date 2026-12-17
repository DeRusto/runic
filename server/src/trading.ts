import {
  TRADE_REQUEST_TICKS,
  tilesApart,
  tradeRefusal,
  type TradeSide,
} from "@runic/shared";
import { tilesNextTo } from "./pathfinding.ts";
import type { QueuedAction } from "./playerActions.ts";
import type { World } from "./worldContext.ts";

/**
 * Trading between two players: the request, the answer that walks the answerer over, and the
 * window that opens when they arrive. Its state is unsynced, so the client learns of a trade
 * only through world events and the `Player` schema gains no field.
 */
export class Trading {
  /** Each asker's one outstanding request, until the answer or the lapse. */
  private requests = new Map<string, { to: string; expireTick: number }>();
  /** Each answerer on the way to the player who asked. */
  private answering = new Map<string, string>();
  /** Each player in an open window, and who they trade with: both directions of every pair. */
  private open = new Map<string, string>();

  constructor(private readonly world: World) {}

  /**
   * `id` asks `targetId` to trade, or answers their request. A refusal is told to `id`. An
   * answer returns the walk to queue, since the answerer goes next to the asker first.
   */
  trade(id: string, targetId: string): QueuedAction | undefined {
    const { world } = this;
    const me = world.state.players.get(id);
    const them = world.state.players.get(targetId);
    if (!me) return undefined;
    if (id === targetId)
      return this.refuse(id, "You can't trade with yourself.");
    if (!them) return this.refuse(id, "That player is not online.");
    const refusal = tradeRefusal(
      this.sideOf(id),
      { ...this.sideOf(targetId), username: them.username },
      tilesApart(me, them),
    );
    if (refusal) return this.refuse(id, refusal);
    const asked = this.requests.get(targetId);
    if (asked?.to === id && world.state.tick < asked.expireTick) {
      this.requests.delete(targetId);
      this.answering.set(id, targetId);
      return { kind: "approachingTrade", player: targetId };
    }
    this.requests.set(id, {
      to: targetId,
      expireTick: world.state.tick + TRADE_REQUEST_TICKS,
    });
    world.tell(targetId, `${me.username} wishes to trade with you.`);
    return undefined;
  }

  /** Closes the player's window for both of them. */
  close(id: string) {
    const other = this.open.get(id);
    if (!other) return;
    const name = this.world.player(id).username;
    this.cancel(id, "You cancel the trade.", `${name} cancels the trade.`);
  }

  /** The player left or dropped: whoever traded with them is told, and their own requests go. */
  forget(id: string) {
    this.requests.delete(id);
    this.answering.delete(id);
    // Whoever is walking over to this player has nobody to reach.
    for (const [answerer, askerId] of this.answering) {
      if (askerId !== id) continue;
      this.answering.delete(answerer);
      this.world.clearAction(answerer);
    }
    const other = this.open.get(id);
    if (!other) return;
    const name = this.world.player(id).username;
    this.open.delete(id);
    this.open.delete(other);
    this.world.tell(other, `${name} left, so the trade is cancelled.`);
    this.world.events.push({ type: "tradeClosed", player: other });
  }

  /** Before the steps, so a walk that no answer stands behind, as when a second answer replaced it, takes none. */
  endStaleWalks() {
    const { world } = this;
    for (const [id, { action }] of world.unsyncedPlayers) {
      if (
        action?.kind === "approachingTrade" &&
        this.answering.get(id) !== action.player
      )
        world.clearAction(id);
    }
  }

  /** After the steps, so a window opens on the tick the answerer arrives. */
  advance() {
    const { world } = this;
    for (const [id, request] of this.requests)
      if (world.state.tick >= request.expireTick) this.requests.delete(id);
    for (const [id, askerId] of this.answering) {
      const action = world.unsyncedPlayers.get(id)?.action;
      const asker = world.state.players.get(askerId);
      if (
        action?.kind !== "approachingTrade" ||
        action.player !== askerId ||
        !asker
      ) {
        this.answering.delete(id);
        continue;
      }
      const me = world.player(id);
      const arrived = tilesNextTo(world.tiles, asker).some(
        ({ x, y }) => x === me.x && y === me.y,
      );
      if (!arrived) continue;
      this.answering.delete(id);
      world.clearAction(id);
      const refusal = tradeRefusal(
        this.sideOf(id),
        { ...this.sideOf(askerId), username: asker.username },
        0,
      );
      if (refusal) {
        world.tell(id, refusal);
        continue;
      }
      this.open.set(id, askerId);
      this.open.set(askerId, id);
      // Neither is free to walk over to anyone else now.
      for (const player of [id, askerId]) {
        this.answering.delete(player);
        world.clearAction(player);
      }
      world.events.push(
        { type: "tradeOpened", player: id, with: asker.username },
        { type: "tradeOpened", player: askerId, with: me.username },
      );
    }
  }

  private sideOf(id: string): TradeSide {
    return {
      canAct: this.world.canAct(id),
      inCombatLock: this.world.lockRunning(id),
      trading: this.open.has(id),
    };
  }

  private refuse(id: string, line: string): undefined {
    this.world.tell(id, line);
    return undefined;
  }

  /** Ends the open trade of `id` and the player they trade with, each told why. */
  private cancel(id: string, selfLine: string, otherLine: string) {
    const other = this.open.get(id)!;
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
