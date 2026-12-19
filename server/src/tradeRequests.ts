import {
  TRADE_RANGE_TILES,
  TRADE_REQUEST_TICKS,
  tilesApart,
  tradeRefusal,
  type TradeKind,
  type TradeSide,
} from "@runic/shared";
import type { DuelArena } from "./duelArena.ts";
import type { World } from "./worldContext.ts";

/**
 * Trade and duel requests: asking, answering and the lapse. A request is answered only by a
 * request of the same kind, so asking to trade never answers a duel request.
 */
export class TradeRequests {
  /** Each asker's one outstanding request, until the answer or the lapse. */
  private requests = new Map<
    string,
    { to: string; expireTick: number; kind: TradeKind }
  >();

  constructor(
    private readonly world: World,
    private readonly arena: DuelArena,
    /** Whether the player has a trade or Duel window open. */
    private readonly trading: (id: string) => boolean,
  ) {}

  /**
   * `id` asks `targetId`, or answers their request of the same kind. Returns true when the
   * answer is good, for the caller to open the window; otherwise tells `id` why not, or tells
   * `targetId` of the new request.
   */
  ask(id: string, targetId: string, kind: TradeKind) {
    const { world } = this;
    const me = world.state.players.get(id);
    const them = world.state.players.get(targetId);
    if (!me) return false;
    if (id === targetId) {
      world.tell(id, `You can't ${kind} with yourself.`);
      return false;
    }
    if (!them) {
      world.tell(id, "That player is not online.");
      return false;
    }
    const asked = this.requests.get(targetId);
    const answering =
      asked?.to === id &&
      asked.kind === kind &&
      world.state.tick < asked.expireTick;
    const distance = tilesApart(me, them);
    const refusal =
      answering && distance > TRADE_RANGE_TILES
        ? `You need to be closer to ${kind}.`
        : (tradeRefusal(
            this.sideOf(id),
            { ...this.sideOf(targetId), username: them.username },
            distance,
            kind,
          ) ??
          (kind === "duel" ? this.arena.refusal([id, targetId]) : undefined));
    if (refusal) {
      world.tell(id, refusal);
      return false;
    }
    if (answering) return true;
    this.requests.set(id, {
      to: targetId,
      expireTick: world.state.tick + TRADE_REQUEST_TICKS,
      kind,
    });
    world.tell(targetId, `${me.username} wishes to ${kind} with you.`);
    return false;
  }

  /** Drops every request that involves either player, so none reopens a window later. */
  forgetPair(one: string, other: string) {
    for (const [asker, { to }] of this.requests)
      if ([asker, to].some((p) => p === one || p === other))
        this.requests.delete(asker);
  }

  /** The asker left or dropped, so their request ends. */
  forget(id: string) {
    this.requests.delete(id);
  }

  /** Lets requests that nobody answered in time lapse. */
  lapse() {
    for (const [id, request] of this.requests)
      if (this.world.state.tick >= request.expireTick) this.requests.delete(id);
  }

  private sideOf(id: string): TradeSide {
    return {
      canAct: this.world.canAct(id),
      inCombatLock: this.world.lockRunning(id),
      trading: this.trading(id),
    };
  }
}
