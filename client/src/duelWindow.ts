import {
  DUEL_OPTIONS,
  itemName,
  type DuelOption,
  type TradeKind,
  type WorldEvent,
} from "@runic/shared";

type Offers = Extract<WorldEvent, { type: "tradeOffers" }>;
type DuelState = NonNullable<Offers["duel"]>;

/** The window's title: a Duel window's starts with "Duel". */
export const tradeWindowTitle = (
  kind: TradeKind,
  confirming: boolean,
  name: string,
) =>
  kind === "duel"
    ? confirming
      ? `Confirm duel with ${name}`
      : `Duel with ${name}`
    : confirming
      ? `Confirm trade with ${name}`
      : `Trading with ${name}`;

/** The line under the other player's offer naming their latest change: a toggled option, else an item. */
export function offerChangeLine({ changed, duel }: Offers) {
  const toggled = duel?.changed;
  if (toggled)
    return `${DUEL_OPTIONS[toggled]} turned ${duel.options[toggled] ? "on" : "off"}`;
  if (!changed) return "";
  return changed.count === 0
    ? `${itemName(changed.item)} withdrawn`
    : `${changed.count.toLocaleString("en")} × ${itemName(changed.item)} now offered`;
}

/** Draws a Duel window's options row: toggles on the offer screen, a plain list on the confirm screen. */
export function drawDuelOptions(
  row: HTMLElement,
  { options, changed }: DuelState,
  confirming: boolean,
  toggle: (option: DuelOption) => void,
) {
  const keys = Object.keys(DUEL_OPTIONS) as DuelOption[];
  if (confirming) {
    const chosen = keys.filter((key) => options[key]);
    row.replaceChildren();
    row.textContent = `Options: ${chosen.map((key) => DUEL_OPTIONS[key]).join(", ") || "none"}`;
    return;
  }
  const focused = row.contains(document.activeElement)
    ? (document.activeElement as HTMLElement).dataset.option
    : undefined;
  const buttons = keys.map((key) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.option = key;
    button.textContent = DUEL_OPTIONS[key];
    button.setAttribute("aria-pressed", String(options[key]));
    button.classList.toggle("changed", changed === key);
    button.onclick = () => toggle(key);
    return button;
  });
  row.replaceChildren(...buttons);
  buttons.find((button) => button.dataset.option === focused)?.focus();
}
