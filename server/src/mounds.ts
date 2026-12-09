import {
  moundGatherRefusal,
  addItems,
  CAIRNSTONE_FRAGMENT,
  MOUND_GATHER_TICKS,
  type Tile,
} from "@runic/shared";
import { tilesNextTo } from "./pathfinding.ts";
import type { QueuedAction } from "./playerActions.ts";
import type { World } from "./worldContext.ts";

/** Players chipping cairnstone fragments from the burial mounds, which stay whole. */
export class Mounds {
  constructor(private readonly world: World) {}

  /** The gathering a click asks for. `at` comes straight off the network, so anything but the tile of a burial mound is ignored, as is a click the rules refuse. */
  intent(id: string, at: unknown): QueuedAction | undefined {
    const player = this.world.state.players.get(id);
    if (!player || !this.isMound(at)) return undefined;
    if (moundGatherRefusal(player)) return undefined;
    return { kind: "gatheringMound", mound: { x: at.x, y: at.y } };
  }

  /** After the steps, so the first fragment lands on the tick of arrival. */
  advance() {
    const { tick } = this.world.state;
    for (const [id, unsynced] of this.world.unsyncedPlayers) {
      const { action } = unsynced;
      if (action?.kind !== "gatheringMound" || unsynced.path.length) continue;
      const player = this.world.state.players.get(id)!;
      // A walk that could not be replanned leaves the player where they stand.
      if (
        !tilesNextTo(this.world.tiles, action.mound).some(
          ({ x, y }) => x === player.x && y === player.y,
        )
      ) {
        unsynced.action = undefined;
        continue;
      }
      if (tick < unsynced.nextAttemptTick) continue;
      unsynced.action = undefined;
      const refusal = moundGatherRefusal(player);
      if (refusal) {
        this.world.tell(id, refusal);
        continue;
      }
      unsynced.nextAttemptTick = tick + MOUND_GATHER_TICKS;
      addItems(
        player.inventory,
        player.inventoryCounts,
        CAIRNSTONE_FRAGMENT,
        1,
      );
      this.world.tell(id, "You chip a cairnstone fragment from the mound.");
    }
  }

  private isMound(at: unknown): at is Tile {
    if (typeof at !== "object" || at === null) return false;
    const { x, y } = at as Partial<Tile>;
    return (
      Number.isInteger(x) &&
      Number.isInteger(y) &&
      this.world.tiles[y!]?.[x!]?.prop === "burialMound"
    );
  }
}
