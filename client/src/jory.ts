import { VILLAGERS, type Tile } from "@runic/shared";
import type * as THREE from "three";
import { loadVillager } from "./characters.ts";
import { HIT_BOX_HEIGHT, newHitBox } from "./hitBoxes.ts";
import { Overhead } from "./overhead.ts";
import type { WorldConnection } from "./players.ts";
import { scene } from "./scene.ts";

const { name, role } = VILLAGERS.jory;

/**
 * Jory, who stands wherever his round has him (#391): unlike the other villagers, his tile comes
 * from the synced state, not the map. He loads once and stays across rejoins; each room moves him.
 * Returns what finds him under a click's ray, and what follows a room's state.
 */
export async function addJory() {
  const figure = await loadVillager({ x: 0, y: 0 }, "jory");
  figure.model.visible = false;
  scene.add(figure.model);
  const hitBox = newHitBox();
  let nameplate: Overhead | undefined;
  /** Where he stands, once the server has said. */
  let at: Tile | undefined;
  const frame = (now: number) => {
    figure.update(now);
    nameplate?.place(figure.model.position);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  /** Puts him on `tile`, rising from the ground as one who has just arrived. */
  const standAt = (tile: Tile) => {
    at = { x: tile.x, y: tile.y };
    Object.assign(figure.tile, at);
    hitBox.position.set(at.x, HIT_BOX_HEIGHT / 2, at.y);
    figure.model.visible = true;
    nameplate ??= new Overhead(`${name}, ${role}`);
    figure.teleport();
  };

  return {
    under(
      raycaster: THREE.Raycaster,
    ): { villager: "jory"; x: number; y: number } | undefined {
      if (!at || !raycaster.intersectObject(hitBox).length) return undefined;
      return { villager: "jory", ...at };
    },
    follow(room: WorldConnection) {
      room.onStateChange((state) => {
        const jory = state.jory;
        if (!jory?.stop) return;
        if (at?.x === jory.x && at.y === jory.y) return;
        standAt(jory);
      });
    },
  };
}
