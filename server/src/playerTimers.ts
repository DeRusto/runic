/**
 * Countdowns kept per player and per thing in the world, such as a stall emptied for one thief
 * or closed to one Marta caught (#252), and a strongbox emptied for one player (#253).
 * Other players and other things are unaffected. Keyed by username, so leaving and joining
 * again can't end one early. Counted in ticks, like every game timer.
 */
const key = (player: string, thing: string) => `${player}\u0000${thing}`;

export class PlayerTimers {
  /** The tick each timer ends on, by player and thing. */
  private endTicks = new Map<string, number>();

  /** Starts, or restarts, `player`'s timer on `thing`, running `ticks` from `tick`. */
  start(player: string, thing: string, tick: number, ticks: number) {
    this.endTicks.set(key(player, thing), tick + ticks);
  }

  /** Whether `player`'s timer on `thing` is still running on `tick`. */
  running(player: string, thing: string, tick: number) {
    return this.remaining(player, thing, tick) > 0;
  }

  /** Ticks left on `player`'s timer for `thing`. */
  remaining(player: string, thing: string, tick: number) {
    const end = this.endTicks.get(key(player, thing));
    return Math.max(0, (end ?? tick) - tick);
  }

  /** Forgets every timer that has ended by `tick`, so the map holds only running ones. */
  forgetEnded(tick: number) {
    for (const [key, endTick] of this.endTicks)
      if (endTick <= tick) this.endTicks.delete(key);
  }

  /** How many timers are kept. */
  get size() {
    return this.endTicks.size;
  }
}

/**
 * Counts kept per player and per thing in the world, such as the picks a player has taken from one
 * target's pockets since they last filled (#61). Each count lasts a window from the last time it
 * went up, then starts again from 0. Keyed by username, like `PlayerTimers`, and not saved.
 */
export class PlayerCounts {
  /** Each count, and the tick its window ends on, by player and thing. */
  private counts = new Map<string, { count: number; endTick: number }>();

  /** How many `player` has counted on `thing` within its window, on `tick`. */
  count(player: string, thing: string, tick: number) {
    const kept = this.counts.get(key(player, thing));
    return kept && tick < kept.endTick ? kept.count : 0;
  }

  /** Counts one more for `player` on `thing` on `tick`, and keeps the count for `ticks` from then. */
  add(player: string, thing: string, tick: number, ticks: number) {
    this.counts.set(key(player, thing), {
      count: this.count(player, thing, tick) + 1,
      endTick: tick + ticks,
    });
  }

  /** Forgets `player`'s count on `thing`, so it starts again from 0. */
  forget(player: string, thing: string) {
    this.counts.delete(key(player, thing));
  }

  /** Forgets every count whose window has ended by `tick`, so the map holds only live ones. */
  forgetEnded(tick: number) {
    for (const [k, { endTick }] of this.counts)
      if (endTick <= tick) this.counts.delete(k);
  }

  /** How many counts are kept. */
  get size() {
    return this.counts.size;
  }
}
