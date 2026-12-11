import {
  BARTER_INTENT,
  BARTER_LIST_LENGTH,
  barterRefusal,
  CLOSE_BARTER_INTENT,
  itemName,
  type HasInventory,
  type ItemId,
} from "@runic/shared";
import { iconUrl } from "./itemIcons.ts";
import { addPanel } from "./panels.ts";
import type { WorldConnection } from "./players.ts";

/** Jory's synced barter list: four parallel arrays, one entry per swap (#391). */
type BarterList = {
  gives: Iterable<string>;
  giveCounts: Iterable<number>;
  gets: Iterable<string>;
  getCounts: Iterable<number>;
};

/** One row of the barter window: the swap in words, its two items for their icons, and why the player can't make it, if they can't. */
export type BarterLine = {
  text: string;
  give: string;
  get: string;
  refusal?: string;
};

/** Jory's list as the window shows it to `player`, in his order. */
export function barterLines(jory: BarterList, player: HasInventory) {
  const giveCounts = [...jory.giveCounts];
  const gets = [...jory.gets];
  const getCounts = [...jory.getCounts];
  return [...jory.gives].map((give, at): BarterLine => {
    const get = gets[at]!;
    const swap = {
      give: { item: give as ItemId, count: giveCounts[at]! },
    };
    return {
      text: `${giveCounts[at]} × ${itemName(give)} for ${getCounts[at]} × ${itemName(get)}`,
      give,
      get,
      refusal: barterRefusal(swap, player),
    };
  });
}

/**
 * Jory's barter window (#391): his swaps for this stay, one row each. A row sends only which swap
 * it is and the arrival whose list it was; the server checks the rest. The server opens it, and
 * closes it on a walk away, a hit or Jory moving on. Rows change in place, so a patch landing
 * between a press and its release can't lose the click.
 */
export function showBarterWindow(room: WorldConnection) {
  const panel = document.getElementById("barter")!;
  const list = document.getElementById("barter-rows")!;
  const status = document.getElementById("barter-status")!;
  /** Why the last swap clicked can't be made, while it still can't. */
  let note = "";

  const rows = Array.from({ length: BARTER_LIST_LENGTH }, (_, swap) => {
    const row = document.createElement("button");
    row.type = "button";
    row.onclick = () => {
      if (row.ariaDisabled === "true") {
        note = row.title;
        return draw();
      }
      note = "";
      room.send(BARTER_INTENT, { swap, arrival: room.state.jory.arrival });
    };
    return row;
  });
  list.replaceChildren(...rows);

  const draw = () => {
    const me = room.state.players.get(room.sessionId);
    const jory = room.state.jory;
    const lines = me && jory ? barterLines(jory, me) : [];
    rows.forEach((row, at) => {
      const line = lines[at];
      row.hidden = !line;
      if (!line) return;
      row.textContent = line.text;
      row.style.setProperty("--give", `url("${iconUrl(line.give)}")`);
      row.style.setProperty("--get", `url("${iconUrl(line.get)}")`);
      row.ariaDisabled = String(!!line.refusal);
      row.title = line.refusal ?? "Swap";
    });
    // Once no swap is refused for that reason, as when the player now holds enough, it goes.
    if (!lines.some(({ refusal }) => refusal === note)) note = "";
    status.classList.toggle("refused", !!note);
    status.textContent =
      note ||
      (lines.length
        ? "Click a swap to make it. Jory swaps items only, never coins."
        : "Jory has nothing to swap.");
  };

  const shut = () => {
    if (panel.hidden) return;
    panel.hidden = true;
    placed.closed();
  };
  const close = () => {
    if (panel.hidden) return;
    shut();
    room.send(CLOSE_BARTER_INTENT);
  };
  const placed = addPanel(panel, close);
  document.getElementById("barter-close")!.onclick = close;

  room.onStateChange(() => {
    if (!panel.hidden) draw();
  });
  return {
    open() {
      note = "";
      draw();
      if (!panel.hidden) return;
      panel.hidden = false;
      placed.opened();
    },
    shut,
  };
}
