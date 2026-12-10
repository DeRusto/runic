import * as THREE from "three";
import { expect, test } from "vitest";
import { showMoundRestored } from "./moundLook.ts";

test("the damaged mound leans and sinks until restored, then stands upright and full height", () => {
  const model = new THREE.Group();
  showMoundRestored(model, false);
  expect(model.rotation.z).toBeGreaterThan(0);
  expect(model.scale.y).toBeLessThan(1);

  showMoundRestored(model, true);
  expect(model.rotation.z).toBe(0);
  expect(model.scale.y).toBe(1);
});
