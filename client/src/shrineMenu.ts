import {
  cairnsOfferingOf,
  cairnsOfferingRefusal,
  OFFER_INTENT,
  offeringRefusal,
  PRAY_INTENT,
  QUEST_OFFER_INTENT,
  type StationKind,
  type Tile,
} from "@runic/shared";
import { printChatLine } from "./bottomBar.ts";
import type { WorldConnection } from "./players.ts";

/** What clicking a shrine at `shrine` offers (Prayer spec §4). Offering with no bones is refused in the chat. */
export function shrineMenuChoices(
  room: WorldConnection,
  shrine: Tile,
  station: StationKind,
): [string, () => void][] {
  const at = { x: shrine.x, y: shrine.y };
  const choices: [string, () => void][] = [
    ["Pray", () => room.send(PRAY_INTENT, at)],
    [
      "Offer bones",
      () => {
        const me = room.state.players.get(room.sessionId);
        if (!me) return;
        const refusal = offeringRefusal(me);
        if (refusal) printChatLine(refusal);
        else room.send(OFFER_INTENT, at);
      },
    ],
  ];
  const me = room.state.players.get(room.sessionId);
  if (station === "cairnsShrine" && me && cairnsOfferingOf(me))
    choices.push([
      "Offer heavy bone (quest)",
      () => {
        const refusal = cairnsOfferingRefusal(me);
        if (refusal) printChatLine(refusal);
        else room.send(QUEST_OFFER_INTENT, at);
      },
    ]);
  return choices;
}
