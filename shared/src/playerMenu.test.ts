import { expect, test } from "vitest";
import { playerOptionRefusal } from "./playerMenu.ts";

test("no option is refused by the menu itself", () => {
  for (const option of [
    "Trade",
    "Follow",
    "Attack",
    "Examine",
    "Message",
    "Duel",
  ] as const)
    expect(playerOptionRefusal(option)).toBeUndefined();
});
