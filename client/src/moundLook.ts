import type * as THREE from "three";

/** How far the damaged mound leans, in radians, and how much of its height is left. */
export const DAMAGED_MOUND_LEAN = 0.3;
export const DAMAGED_MOUND_HEIGHT = 0.6;

/** Draws the damaged mound slumped and leaning, or whole once the player has restored it. */
export function showMoundRestored(
  model: THREE.Object3D,
  restored: boolean,
): void {
  model.rotation.z = restored ? 0 : DAMAGED_MOUND_LEAN;
  model.scale.y = restored ? 1 : DAMAGED_MOUND_HEIGHT;
}
