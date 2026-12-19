import { expect, test } from "vitest";
import { pvpHit } from "./pvpHit.ts";
import { xpForLevel } from "./skills.ts";

/** A fresh fighter at Attack 1: a 40% chance to land before the triangle and Avoidance. */
const fresh = {
  attackXp: 0,
  strengthXp: 0,
  rangedXp: 0,
  magicXp: 0,
  agilityXp: 0,
  stance: "balanced" as const,
};
const target = (fields: object = {}) => ({
  defenseXp: 0,
  blockingXp: 0,
  health: 1000,
  ...fields,
});
const NO_BOOSTS = { might: 0, accuracy: 0 };
const UNDEFENDED = { avoidanceBonus: 0, warded: false };
const always = (roll: number) => () => roll;

test("the combat triangle reads the target's weapon in hand", () => {
  // A 0.45 roll lands only on a bow holder, whom melee beats for +10 points.
  const swingAt = (weapon: string) =>
    pvpHit(
      fresh,
      "melee",
      NO_BOOSTS,
      target({ weapon }),
      UNDEFENDED,
      always(0.45),
    ).damage;
  expect(swingAt("birchBow")).toBeGreaterThan(0);
  expect(swingAt("copperSword")).toBe(0);
  expect(swingAt("birchStaff")).toBe(0);
});

test("the target's Avoidance comes off the chance to land", () => {
  // Defense 41 is 10 Avoidance points, taking the 40% chance to 30%.
  const swingAt = (defenseXp: number, avoidanceBonus = 0) =>
    pvpHit(
      fresh,
      "melee",
      NO_BOOSTS,
      target({ defenseXp }),
      { avoidanceBonus, warded: false },
      always(0.35),
    ).damage;
  expect(swingAt(0)).toBeGreaterThan(0);
  expect(swingAt(xpForLevel(41))).toBe(0);
  expect(swingAt(0, 10)).toBe(0);
});

test("a blocked hit deals nothing and pays the target Blocking and Defense experience", () => {
  expect(
    pvpHit(
      fresh,
      "melee",
      NO_BOOSTS,
      target({ shield: "duskiteShield" }),
      UNDEFENDED,
      always(0.3),
    ),
  ).toEqual({
    damage: 0,
    missed: true,
    blocked: true,
    critical: false,
    attackerXp: [
      ["attackXp", 0],
      ["strengthXp", 0],
      ["hitpointsXp", 0],
    ],
    targetXp: [
      ["blockingXp", 40],
      ["defenseXp", 6],
    ],
  });
});

test("the damage stops at the target's health", () => {
  expect(
    pvpHit(
      fresh,
      "melee",
      NO_BOOSTS,
      target({ health: 50 }),
      UNDEFENDED,
      always(0.3),
    ).damage,
  ).toBe(50);
});
