import { TICK_MS, type WorldEvent } from "@runic/shared";

/** When each held player's hold ends by the wall clock, from the server's held events (#335). */
export class Holds {
  private endsAt = new Map<string, number>();

  /** A held event starts or restarts a player's hold; dying ends it. `now` is in ms. */
  apply(event: WorldEvent, now: number) {
    if (event.type === "held")
      this.endsAt.set(event.player, now + event.ticks * TICK_MS);
    else if (event.type === "playerDied") this.endsAt.delete(event.player);
  }

  /** Drops a player who left the room. */
  forget(player: string) {
    this.endsAt.delete(player);
  }

  /** Whole seconds of hold `player` has left at `now`, rounded up; 0 when not held. */
  secondsLeft(player: string, now: number) {
    const left = (this.endsAt.get(player) ?? now) - now;
    if (left > 0) return Math.ceil(left / 1000);
    this.endsAt.delete(player);
    return 0;
  }
}
