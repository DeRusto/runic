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
  /**
   * Each answerer on the way to the player who asked: at most one per player, and the only
   * record of it. Every way it can end goes through `endApproach`, which also clears the walk.
   */
  private approaches = new Map<string, string>();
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
      this.endApproach(id);
      this.approaches.set(id, targetId);
      return { kind: "approachingTrade", player: targetId };
    }
    this.requests.set(id, {
      to: targetId,
      expireTick: world.state.tick + TRADE_REQUEST_TICKS,
    });
    world.tell(targetId, `${me.username} wishes to trade with you.`);
    return undefined;
  }

  /** Whether `id` is on the way to `askerId`, which a walk about to start must still be. */
  isApproaching(id: string, askerId: string) {
    return this.approaches.get(id) === askerId;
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
    this.endApproach(id);
    // Whoever is walking over to this player has nobody to reach.
    for (const [answerer, askerId] of this.approaches)
      if (askerId === id) this.endApproach(answerer);
    const other = this.open.get(id);
    if (!other) return;
    const name = this.world.player(id).username;
    this.open.delete(id);
    this.open.delete(other);
    this.world.tell(other, `${name} left, so the trade is cancelled.`);
    this.world.events.push({ type: "tradeClosed", player: other });
  }

  /**
   * Before the steps: ends every approach whose walk the player no longer has, because they
   * clicked elsewhere, a refused cast replaced the answer, or the asker is gone, so none takes
   * a step toward a player it should not.
   */
  endStaleApproaches(isLeaving: (id: string) => boolean) {
    const { world } = this;
    for (const [answerer, askerId] of this.approaches) {
      const action = world.unsyncedPlayers.get(answerer)?.action;
      const walking =
        action?.kind === "approachingTrade" && action.player === askerId;
      // A hit puts the answerer in a combat lock, so it ends a walk to trade too.
      if (
        !walking ||
        !world.alive(askerId) ||
        isLeaving(askerId) ||
        isLeaving(answerer) ||
        world.lockRunning(answerer)
      )
        this.endApproach(answerer);
    }
  }

  /** After the steps, so a window opens on the tick the answerer arrives. */
  advance() {
    const { world } = this;
    for (const [id, request] of this.requests)
      if (world.state.tick >= request.expireTick) this.requests.delete(id);
    for (const [id, askerId] of this.approaches) {
      const asker = world.player(askerId);
      const me = world.player(id);
      const arrived = tilesNextTo(world.tiles, asker).some(
        ({ x, y }) => x === me.x && y === me.y,
      );
      if (!arrived) continue;
      this.endApproach(id);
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
      // Neither is free to walk over to anyone else now, and nobody else may walk over to them.
      this.endApproach(askerId);
      for (const [asker, { to }] of this.requests)
        if ([asker, to].some((p) => p === id || p === askerId))
          this.requests.delete(asker);
      for (const [answerer, target] of this.approaches)
        if (target === id || target === askerId) this.endApproach(answerer);
      world.events.push(
        { type: "tradeOpened", player: id, with: asker.username },
        { type: "tradeOpened", player: askerId, with: me.username },
      );
    }
  }

  /** The one way an approach ends: forgets it and stops the walk it began. */
  private endApproach(answerer: string) {
    if (!this.approaches.delete(answerer)) return;
    if (
      this.world.unsyncedPlayers.get(answerer)?.action?.kind ===
      "approachingTrade"
    )
      this.world.clearAction(answerer);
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
