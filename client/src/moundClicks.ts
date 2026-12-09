import { moundRestored, type Tile } from "@runic/shared";
import type * as THREE from "three";
import type { WorldConnection } from "./players.ts";
import { propClicks } from "./propClicks.ts";

/**
 * Makes each burial mound clickable, on its own tile and its model, and keeps the damaged one
 * drawn damaged until the player finishes Nessa's restoration. Returns what finds the mound's
 * tile under a click's ray.
 */
export function showMounds(
  room: WorldConnection,
  moundModels: ReadonlyMap<string, THREE.Object3D>,
  setMoundRestored: (restored: boolean) => void,
) {
  const clicks = propClicks<Tile>();
  for (const [id, model] of moundModels) {
    const [x, y] = id.split(",").map(Number) as [number, number];
    clicks.add({ x, y }, [{ x, y }], model);
  }
  let restored: boolean | undefined;
  room.onStateChange((state) => {
    const me = state.players.get(room.sessionId);
    if (!me || moundRestored(me) === restored) return;
    restored = moundRestored(me);
    setMoundRestored(restored);
  });
  return (raycaster: THREE.Raycaster) => clicks.under(raycaster)?.target;
}
