import { expect, test } from "vitest";
import { playerOptionRefusal } from "./playerMenu.ts";

test("Trade, Follow, Examine, Message and Duel are never refused by the menu itself", () => {
  for (const option of [
    "Trade",
    "Follow",
    "Examine",
    "Message",
    "Duel",
  ] as const)
    expect(playerOptionRefusal(option)).toBeUndefined();
});

test("Attack is refused until Phase 12 lifts it", () => {
  expect(playerOptionRefusal("Attack")).toBe("You can't attack here.");
});
