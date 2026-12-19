import {
  ACCEPT_TRADE_INTENT,
  CLOSE_TRADE_INTENT,
  heldCount,
  itemName,
  noDuelOptions,
  OFFER_TRADE_ITEM_INTENT,
  TOGGLE_DUEL_OPTION_INTENT,
  WITHDRAW_TRADE_ITEM_INTENT,
  type DuelOption,
  type TradeOfferEntry,
  type WorldEvent,
} from "@runic/shared";
import {
  drawDuelOptions,
  offerChangeLine,
  tradeWindowTitle,
} from "./duelWindow.ts";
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
  const yourTitle = document.getElementById("trade-your-offer")!;
  const theirTitle = document.getElementById("trade-their-offer")!;
  const optionsRow = document.getElementById("trade-options")!;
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
  let duel = false;
  accept.onclick = () => room.send(ACCEPT_TRADE_INTENT, revision);
  const toggle = (option: DuelOption) =>
    room.send(TOGGLE_DUEL_OPTION_INTENT, option);
  function update(
    screen: "offer" | "confirm",
    accepted: boolean,
    theyAccepted: boolean,
  ) {
    if (!confirming && screen === "confirm") inventoryClicks.invalidateMenu();
    confirming = screen === "confirm";
    panel.classList.toggle("confirm", confirming);
    title.textContent = tradeWindowTitle(
      duel ? "duel" : "trade",
      confirming,
      name,
    );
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
    open(withName: string, isDuel = false) {
      if (!panel.hidden) return;
      name = withName;
      revision = 0;
      duel = isDuel;
      update("offer", false, false);
      const offerWord = duel ? "stake" : "offer";
      yourTitle.textContent = `Your ${offerWord}`;
      yourTitle.parentElement!.ariaLabel = yourTitle.textContent;
      theirTitle.textContent = `${withName}'s ${offerWord}`;
      theirTitle.parentElement!.ariaLabel = theirTitle.textContent;
      optionsRow.hidden = !duel;
      optionsRow.replaceChildren();
      if (duel)
        drawDuelOptions(
          optionsRow,
          { options: noDuelOptions() },
          false,
          toggle,
        );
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
      if (event.duel)
        drawDuelOptions(optionsRow, event.duel, confirming, toggle);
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
      changedLine.textContent = offerChangeLine(event);
    },
    shut,
  };
}
