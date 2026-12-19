import { duelArenaRefusal } from "@runic/shared";
import type { World } from "./worldContext.ts";

/** Where duels may be asked for, and whether a pen is free for one (#470). */
export class DuelArena {
  /** The number of every pen on the map. */
  private readonly pens = new Set<number>();

  constructor(private readonly world: World) {
    for (const row of world.tiles)
      for (const { duelPen } of row)
        if (duelPen !== undefined) this.pens.add(duelPen);
  }

  /** Why these players can't ask for or agree a duel where they stand, or undefined. */
  refusal(ids: string[]) {
    const tileOf = (id: string) => {
      const { x, y } = this.world.player(id);
      return this.world.tiles[y]?.[x];
    };
    const bothOnGrounds = ids.every((id) => tileOf(id)?.duelArena);
    // A pen holds a duel while anyone stands in it: its fence lets nobody else in.
    const inUse = new Set<number | undefined>();
    for (const id of this.world.state.players.keys())
      inUse.add(tileOf(id)?.duelPen);
    const penFree = [...this.pens].some((pen) => !inUse.has(pen));
    return duelArenaRefusal(bothOnGrounds, penFree);
  }
}
