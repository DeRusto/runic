import { EVENTS, FORFEIT_INTENT, type WorldEvent } from "@runic/shared";
import type { WorldConnection } from "./players.ts";

/** The Forfeit button shows from the moment the player's duel starts until it ends (#479). */
export function showForfeitButton(room: WorldConnection) {
  const button = document.getElementById("forfeit")!;
  button.hidden = true;
  button.onclick = () => room.send(FORFEIT_INTENT);
  room.onMessage(EVENTS, (events: WorldEvent[]) => {
    for (const event of events) {
      if (!("player" in event) || event.player !== room.sessionId) continue;
      if (event.type === "duelStarted") button.hidden = false;
      if (event.type === "duelEnded") button.hidden = true;
    }
  });
  room.onLeave(() => (button.hidden = true));
}
