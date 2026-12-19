import { expect, test } from "vitest";
import {
  DEEP_WILDERNESS_LEVEL_GAP,
  WILDERNESS_LEVEL_GAP,
  wildernessAttackRefusal,
} from "./wildernessGap.ts";
import type { WildernessBand } from "./region.ts";

const fighter = (combatLevel: number, band?: WildernessBand) => ({
  combatLevel,
  band,
});

test("the limits are 8, and 15 in the deep band", () => {
  expect(WILDERNESS_LEVEL_GAP).toBe(8);
  expect(DEEP_WILDERNESS_LEVEL_GAP).toBe(15);
});

test("either player outside the Wilderness can't attack or be attacked", () => {
  for (const [attacker, target] of [
    [undefined, undefined],
    [undefined, "shallow"],
    ["deep", undefined],
  ] as const)
    expect(
      wildernessAttackRefusal(fighter(30, attacker), fighter(30, target)),
    ).toBe("You can't attack here.");
});

test("both in the deep band allows a gap of 15 and refuses 16", () => {
  expect(
    wildernessAttackRefusal(fighter(30, "deep"), fighter(45, "deep")),
  ).toBeUndefined();
  expect(
    wildernessAttackRefusal(fighter(46, "deep"), fighter(30, "deep")),
  ).toBe("Your combat level differs from theirs by 16; the limit here is 15.");
});

test("any pair with a shallow tile allows a gap of 8 and refuses 9", () => {
  for (const [attacker, target] of [
    ["shallow", "shallow"],
    ["shallow", "deep"],
    ["deep", "shallow"],
  ] as const) {
    expect(
      wildernessAttackRefusal(fighter(30, attacker), fighter(38, target)),
    ).toBeUndefined();
    expect(
      wildernessAttackRefusal(fighter(39, attacker), fighter(30, target)),
    ).toBe("Your combat level differs from theirs by 9; the limit here is 8.");
  }
});

test("a gap of 12 in the shallow band reads as the spec's example", () => {
  expect(
    wildernessAttackRefusal(fighter(20, "shallow"), fighter(32, "shallow")),
  ).toBe("Your combat level differs from theirs by 12; the limit here is 8.");
});
