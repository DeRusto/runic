import { expect, test } from "vitest";
import { playerOptionRefusal } from "./playerMenu.ts";

test("Trade, Follow, Examine and Message are never refused by the menu itself", () => {
  for (const option of ["Trade", "Follow", "Examine", "Message"] as const)
    expect(playerOptionRefusal(option)).toBeUndefined();
});

test("Attack and Duel are refused until Phase 12", () => {
  for (const option of ["Attack", "Duel"] as const)
    expect(playerOptionRefusal(option)).toMatch(/\.$/);
});
