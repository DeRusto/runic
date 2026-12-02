import { TAKE_INTENT, WALK_INTENT, type Tile } from "@runic/shared";
import { groundItemLine } from "./groundItems.ts";
import { itemTip, itemTipParts } from "./itemTip.ts";
import { addPanel } from "./panels.ts";
import type { WorldConnection } from "./players.ts";
import { addTip, hidePointerTip } from "./tooltip.ts";

/**
 * The window a click on a pile opens, once the player stands on its tile. It lists only the
 * ground items the player can see (the server sends no others), and a row takes that one.
 * It opens beside the pile, where `screenOf` says the tile is on screen.
 * Returns how to ask for it. Rows are only ever changed in place, or a patch landing between
 * a press and its release would lose the click.
 */
/** How far right of the pile's place on screen the window opens, clear of the bag and the player on it. */
const BESIDE_PX = 48;

export function showPileWindow(
  room: WorldConnection,
  screenOf?: (tile: Tile) => { x: number; y: number },
) {
  const panel = document.getElementById("pile")!;
  const list = document.getElementById("pile-rows")!;
  const rows = new Map<string, HTMLButtonElement>();
  /** The pile's tile while the window is open. */
  let open: Tile | undefined;
  /** The pile being walked to, whose window opens on arrival. */
  let walkingTo: Tile | undefined;
  /** Whether the walk to `walkingTo` has begun, so its end short of the tile can be told from its start. */
  let walked = false;
  const on = (me: Tile, tile: Tile) => me.x === tile.x && me.y === tile.y;

  const close = () => {
    open = walkingTo = undefined;
    panel.hidden = true;
    placed.closed();
    rows.clear();
    list.replaceChildren();
  };
  const placed = addPanel(panel, close);

  const draw = (tile: Tile) => {
    const state = room.state;
    const me = state.players.get(room.sessionId)?.username ?? "";
    const here = new Set<string>();
    for (const [id, groundItem] of state.groundItems ?? []) {
      if (!on(groundItem, tile)) continue;
      here.add(id);
      if (!rows.has(id)) {
        const row = document.createElement("button");
        row.type = "button";
        row.onclick = () => room.send(TAKE_INTENT, id);
        addTip(row, () => itemTipParts(itemTip(groundItem.item)));
        list.append(row);
        rows.set(id, row);
      }
      rows.get(id)!.textContent = groundItemLine(groundItem, me);
    }
    for (const [id, row] of rows) {
      if (here.has(id)) continue;
      // A removed row gets no pointerleave, so its tip would stay up.
      hidePointerTip(row);
      row.remove();
      rows.delete(id);
    }
    if (!rows.size) close();
  };

  const show = (tile: Tile) => {
    walkingTo = undefined;
    open = tile;
    panel.hidden = false;
    draw(tile);
    // After its rows, so it is measured with them; an empty pile has closed it already.
    if (panel.hidden) return;
    const at = screenOf?.(tile);
    placed.opened(
      at && { left: at.x + BESIDE_PX, top: at.y - panel.offsetHeight / 2 },
    );
  };

  close();
  document.getElementById("pile-close")!.onclick = close;
  room.onStateChange((state) => {
    const me = state.players.get(room.sessionId);
    if (!me) return;
    if (me.dead) close();
    else if (walkingTo && on(me, walkingTo)) show(walkingTo);
    // A walk that ends short forgets the pile, or standing there later would open it unasked.
    else if (walkingTo && me.action === "walking") walked = true;
    else if (walkingTo && walked) walkingTo = undefined;
    else if (open && !on(me, open)) close();
    else if (open) draw(open);
  });

  // A press on the way changes the player's mind, so the window doesn't open on arrival.
  // An open window stays through presses; walking off the tile closes it (spec §6).
  // Any press counts, even on another panel: this window is shut on the way, so none lands on it.
  const onPress = () => (walkingTo = undefined);
  document.addEventListener("pointerdown", onPress);
  room.onLeave(() => {
    close();
    document.removeEventListener("pointerdown", onPress);
  });

  return ({ x, y }: Tile) => {
    const me = room.state.players.get(room.sessionId);
    if (!me || me.dead) return;
    if (on(me, { x, y })) return show({ x, y });
    close();
    walkingTo = { x, y };
    walked = false;
    room.send(WALK_INTENT, { x, y });
  };
}
