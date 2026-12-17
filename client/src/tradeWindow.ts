import {
  ACCEPT_TRADE_INTENT,
  CLOSE_TRADE_INTENT,
  heldCount,
  itemName,
  OFFER_TRADE_ITEM_INTENT,
  WITHDRAW_TRADE_ITEM_INTENT,
  type TradeOfferEntry,
  type WorldEvent,
} from "@runic/shared";
import { iconUrl } from "./itemIcons.ts";
import { amountChoices } from "./movingItems.ts";
import { shortCount } from "./numberText.ts";
import { addPanel } from "./panels.ts";
import type { WorldConnection } from "./players.ts";
import type { InventoryClicks, SlotTakeover } from "./slotTakeover.ts";

function showEntry({ item, count }: TradeOfferEntry, changed: boolean) {
  const slot = document.createElement("div");
  slot.className = "trade-entry";
  slot.style.setProperty("--icon", `url("${iconUrl(item)}")`);
  slot.dataset.count = count > 1 ? shortCount(count) : count === 0 ? "−" : "";
  slot.classList.toggle("changed", changed);
  slot.classList.toggle("withdrawn", count === 0);
  const name = itemName(item);
  slot.title =
    count === 0
      ? `${name} withdrawn`
      : `${count.toLocaleString("en")} × ${name}`;
  slot.setAttribute("role", "img");
  slot.ariaLabel = slot.title;
  return slot;
}

/** Draws the trade window from server events and routes inventory clicks into the player's offer. */
export function showTradeWindow(
  room: WorldConnection,
  inventoryClicks: InventoryClicks,
) {
  const panel = document.getElementById("trade")!;
  const title = document.getElementById("trade-title")!;
  const theirTitle = document.getElementById("trade-their-offer")!;
  const yours = document.getElementById("trade-yours")!;
  const theirs = document.getElementById("trade-theirs")!;
  const changedLine = document.getElementById("trade-change")!;
  const closeButton = document.getElementById("trade-close")!;
  let displayed: TradeOfferEntry[] = [];

  const accept = document.getElementById("trade-accept") as HTMLButtonElement;
  const status = document.getElementById("trade-status")!;
  let name = "";
  let revision = 0;
  let confirming = false;
  accept.onclick = () => room.send(ACCEPT_TRADE_INTENT, revision);
  function update(
    screen: "offer" | "confirm",
    accepted: boolean,
    theyAccepted: boolean,
  ) {
    if (!confirming && screen === "confirm") inventoryClicks.invalidateMenu();
    confirming = screen === "confirm";
    panel.classList.toggle("confirm", confirming);
    title.textContent = confirming
      ? `Confirm trade with ${name}`
      : `Trading with ${name}`;
    status.textContent = `You ${accepted ? "accepted" : "haven't accepted"}\n${name} ${theyAccepted ? "accepted" : "hasn't accepted"}`;
    accept.disabled = accepted;
  }
  const describe = (entries: TradeOfferEntry[]) =>
    entries
      .map(
        ({ item, count }) =>
          `${count.toLocaleString("en")} × ${itemName(item)}`,
      )
      .join("\n") || "Nothing";

  const trade: SlotTakeover = {
    click: "menu",
    menu(slot, item) {
      if (confirming) return [];
      const me = room.state.players.get(room.sessionId);
      if (!me || me.inventory[slot] !== item) return [];
      const held = heldCount(me.inventory, me.inventoryCounts, item);
      const offered =
        displayed.find((entry) => entry.item === item)?.count ?? 0;
      const available = held - offered;
      if (available <= 0) return [];
      return amountChoices("Offer", available, (amount) =>
        room.send(OFFER_TRADE_ITEM_INTENT, { slot, item, amount }),
      );
    },
  };
  const shut = () => {
    if (panel.hidden) return;
    panel.hidden = true;
    placed.closed();
    inventoryClicks.closeWindow(trade, "trade");
  };
  const close = () => {
    if (panel.hidden) return;
    shut();
    room.send(CLOSE_TRADE_INTENT);
  };
  const placed = addPanel(panel, close, "right");
  closeButton.onclick = close;

  return {
    open(withName: string) {
      if (!panel.hidden) return;
      name = withName;
      revision = 0;
      update("offer", false, false);
      theirTitle.textContent = `${withName}'s offer`;
      displayed = [];
      yours.replaceChildren();
      theirs.replaceChildren();
      changedLine.textContent = "";
      panel.hidden = false;
      placed.opened();
      inventoryClicks.openWindow(trade, "trade");
    },
    draw(event: Extract<WorldEvent, { type: "tradeOffers" }>) {
      if (panel.hidden) return;
      revision = event.revision;
      update(event.screen, event.accepted, event.theyAccepted);
      if (confirming) {
        yours.textContent = describe(event.yours);
        theirs.textContent = describe(event.theirs);
        changedLine.textContent = "";
        return;
      }
      const focused = yours.contains(document.activeElement)
        ? (document.activeElement as HTMLElement).dataset.item
        : undefined;
      displayed = event.yours;
      const buttons = displayed.map((entry, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.item = entry.item;
        const slot = showEntry(entry, false);
        button.append(slot);
        button.ariaLabel = `Withdraw ${slot.title}`;
        button.onclick = () =>
          room.send(WITHDRAW_TRADE_ITEM_INTENT, {
            index,
            item: entry.item,
            amount: entry.count,
          });
        return button;
      });
      yours.replaceChildren(...buttons);
      if (focused)
        (
          buttons.find((button) => button.dataset.item === focused) ??
          buttons[0] ??
          closeButton
        ).focus();

      const { changed } = event;
      const entries = event.theirs.map((entry) =>
        showEntry(entry, changed?.item === entry.item),
      );
      if (changed?.count === 0) entries.push(showEntry(changed, true));
      theirs.replaceChildren(...entries);
      changedLine.textContent = changed
        ? changed.count === 0
          ? `${itemName(changed.item)} withdrawn`
          : `${changed.count.toLocaleString("en")} × ${itemName(changed.item)} now offered`
        : "";
    },
    shut,
  };
}
