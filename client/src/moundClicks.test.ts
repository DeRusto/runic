import { QUEST_DONE } from "@runic/shared";
import { expect, test, vi } from "vitest";
import { showMounds } from "./moundClicks.ts";
import type { WorldConnection } from "./players.ts";

test("the damaged mound shows restored for the player who finished the quest and damaged for another", () => {
  const players = new Map([
    ["me", { quests: ["cairnsRestoration"], questStages: ["fragments"] }],
    ["them", { quests: ["cairnsRestoration"], questStages: [QUEST_DONE] }],
  ]);
  let change = (_state: unknown) => {};
  const room = {
    sessionId: "me",
    state: { players },
    onStateChange: (listener: typeof change) => (change = listener),
  } as unknown as WorldConnection;
  const setMoundRestored = vi.fn();
  showMounds(room, new Map(), setMoundRestored);

  change(room.state);
  expect(setMoundRestored).toHaveBeenLastCalledWith(false);

  players.get("me")!.questStages = [QUEST_DONE];
  change(room.state);
  expect(setMoundRestored).toHaveBeenLastCalledWith(true);
  expect(setMoundRestored).toHaveBeenCalledTimes(2);
});
