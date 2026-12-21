import { EVENTS, FORFEIT_INTENT, type WorldEvent } from "@runic/shared";
import { beforeEach, expect, test, vi } from "vitest";
import { showForfeitButton } from "./forfeitButton.ts";
import type { WorldConnection } from "./players.ts";

const button = {
  hidden: false,
  onclick: undefined as undefined | (() => void),
};
vi.stubGlobal("document", { getElementById: () => button });

let deliver: (events: WorldEvent[]) => void;
let leave: () => void;
const room = {
  sessionId: "me",
  send: vi.fn(),
  onMessage: (type: string, handler: typeof deliver) => {
    if (type === EVENTS) deliver = handler;
  },
  onLeave: (handler: () => void) => (leave = handler),
};

beforeEach(() => {
  button.hidden = false;
  room.send.mockClear();
  showForfeitButton(room as unknown as WorldConnection);
});

const started = (player: string): WorldEvent => ({
  type: "duelStarted",
  player,
  opponent: "Bob",
  options: {} as never,
});

test("the Forfeit button is hidden until the player's own duel starts", () => {
  expect(button.hidden).toBe(true);
  deliver([started("other")]);
  expect(button.hidden).toBe(true);
  deliver([started("me")]);
  expect(button.hidden).toBe(false);
});

test("the Forfeit button hides when the duel ends or the room is left", () => {
  deliver([started("me")]);
  deliver([
    { type: "duelEnded", player: "me", opponent: "Bob", result: "lost" },
  ]);
  expect(button.hidden).toBe(true);
  deliver([started("me")]);
  leave();
  expect(button.hidden).toBe(true);
});

test("clicking Forfeit sends the forfeit intent", () => {
  button.onclick!();
  expect(room.send).toHaveBeenCalledWith(FORFEIT_INTENT);
});
