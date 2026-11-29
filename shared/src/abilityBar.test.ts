import { expect, test } from "vitest";
import {
  abilityBarEditOf,
  abilityItemKind,
  abilityItemSupply,
  abilitySlotsOf,
} from "./abilityBar.ts";

test("a bar always has ten slots and old saves start empty", () => {
  expect(abilitySlotsOf()).toEqual(Array(10).fill(""));
  expect(
    abilitySlotsOf([
      "airDart",
      "unknown",
      "berry",
      ...Array(10).fill("coinTurn"),
    ]),
  ).toEqual(["airDart", "", "berry", ...Array(7).fill("coinTurn")]);
});

test("the bar only accepts known spells, food and potions", () => {
  for (const entry of ["airDart", "coinTurn", "berry", "mightPotion"]) {
    expect(abilityBarEditOf({ slot: 9, entry })).toEqual({ slot: 9, entry });
  }
  for (const entry of [
    "",
    "unknown",
    "constructor",
    "airRune",
    "cookedPerch:delicious",
  ]) {
    expect(abilityBarEditOf({ slot: 0, entry })).toBeUndefined();
  }
  for (const slot of [-1, 0.5, 10, "0", null]) {
    expect(abilityBarEditOf({ slot, entry: "berry" })).toBeUndefined();
    expect(abilityBarEditOf({ slot: 0, from: slot })).toBeUndefined();
  }
  expect(abilityBarEditOf(null)).toBeUndefined();
  expect(abilityBarEditOf({ slot: 0, from: 9 })).toEqual({ slot: 0, from: 9 });
  expect(abilityBarEditOf({ slot: 0 })).toEqual({ slot: 0 });
});

test("a food shortcut uses the first matching kind and counts all its qualities", () => {
  expect(abilityItemKind("cookedPerch:delicious")).toBe("cookedPerch");
  expect(abilityItemKind("airRune")).toBeUndefined();
  expect(
    abilityItemSupply(
      {
        inventory: [
          "cookedPerch",
          "berry",
          "cookedPerch:delicious",
          "cookedPerch",
        ],
        inventoryCounts: [0, 3, 1, 2],
      },
      "cookedPerch",
    ),
  ).toEqual({ first: 2, count: 3 });
});
