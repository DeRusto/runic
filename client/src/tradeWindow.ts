import { CLOSE_TRADE_INTENT } from "@runic/shared";
import { addPanel } from "./panels.ts";
import type { WorldConnection } from "./players.ts";

/**
 * The trade window the server opens once two players stand together. It has an empty side for
 * each player; offers come later. The server closes it on a cancel, and shutting it here
 * cancels the trade for both players.
 */
export function showTradeWindow(room: WorldConnection) {
  const panel = document.getElementById("trade")!;
  const title = document.getElementById("trade-title")!;
  const theirs = document.getElementById("trade-their-offer")!;

  const shut = () => {
    if (panel.hidden) return;
    panel.hidden = true;
    placed.closed();
  };
  const close = () => {
    if (panel.hidden) return;
    shut();
    room.send(CLOSE_TRADE_INTENT);
  };
  const placed = addPanel(panel, close);
  document.getElementById("trade-close")!.onclick = close;

  return {
    open(withName: string) {
      title.textContent = `Trading with ${withName}`;
      theirs.textContent = `${withName}'s offer`;
      if (!panel.hidden) return;
      panel.hidden = false;
      placed.opened();
    },
    shut,
  };
}
