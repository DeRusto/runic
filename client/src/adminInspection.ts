import {
  GEAR_SLOTS,
  itemName,
  levelFor,
  maxHealthOf,
  SKILLS,
  type InspectedSlot,
  type InspectedDuel,
  type InspectedTrade,
  DUEL_OPTIONS,
  type Inspection,
} from "@runic/shared";
import { el } from "./adminPage.ts";
import { iconUrl } from "./itemIcons.ts";
import { shortCount, xpTip } from "./numberText.ts";

/** One slot as the game draws it: the item's icon, its count over it, its name on hover. */
function slotBox(slot: InspectedSlot, label = "Empty") {
  const box = el("div", { className: "slot" });
  if (!slot) {
    box.title = label;
    return box;
  }
  const name = itemName(slot.item);
  box.title =
    slot.count > 1 ? `${slot.count.toLocaleString("en")} ${name}` : name;
  box.append(el("img", { src: iconUrl(slot.item), alt: name }));
  if (slot.count > 1)
    box.append(
      el("span", { className: "count", textContent: shortCount(slot.count) }),
    );
  return box;
}

const section = (title: string, ...body: Node[]) =>
  el("section", {}, el("h3", { textContent: title }), ...body);

const tradeDate = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "medium",
});

function recentTradesSection(trades: InspectedTrade[]) {
  const offerText = (offer: InspectedTrade["gave"]) =>
    offer
      .map(
        ({ item, count }) =>
          `${count.toLocaleString("en")} × ${itemName(item)}`,
      )
      .join(", ") || "Nothing";

  const rows = trades.map(({ tradedAt, partner, gave, received }) =>
    el(
      "li",
      {},
      el("strong", { textContent: partner }),
      el("time", {
        dateTime: tradedAt,
        title: tradedAt,
        textContent: tradeDate.format(new Date(tradedAt)),
      }),
      el("div", { textContent: `Gave: ${offerText(gave)}` }),
      el("div", { textContent: `Received: ${offerText(received)}` }),
    ),
  );
  return section(
    "Recent Trades",
    rows.length
      ? el("ol", { className: "recent-trades" }, ...rows)
      : el("p", { className: "dim", textContent: "No completed trades." }),
  );
}

const duelResultText = ({ result, winner }: InspectedDuel) => {
  if (result === "draw") return "Draw";
  if (result === "voided") return "Voided";
  return `${winner ?? "Unknown"} won${result === "forfeit" ? " by forfeit" : ""}`;
};

function recentDuelsSection(recent: InspectedDuel[]) {
  const stakeText = (stake: InspectedDuel["stake"]) =>
    stake
      .map(
        ({ item, count }) =>
          `${count.toLocaleString("en")} × ${itemName(item)}`,
      )
      .join(", ") || "Nothing";

  const rows = recent.map((duel) => {
    const rules = Object.entries(DUEL_OPTIONS)
      .filter(([key]) => duel.options[key as keyof typeof DUEL_OPTIONS])
      .map(([, label]) => label)
      .join(", ");
    return el(
      "li",
      {},
      el("strong", { textContent: duel.opponent }),
      el("time", {
        dateTime: duel.endedAt,
        title: duel.endedAt,
        textContent: tradeDate.format(new Date(duel.endedAt)),
      }),
      el("div", { textContent: `Staked: ${stakeText(duel.stake)}` }),
      el("div", {
        textContent: `Opponent staked: ${stakeText(duel.opponentStake)}`,
      }),
      el("div", { textContent: `Options: ${rules || "None"}` }),
      el("div", { textContent: `Result: ${duelResultText(duel)}` }),
    );
  });
  return section(
    "Recent Duels",
    rows.length
      ? el("ol", { className: "recent-trades" }, ...rows)
      : el("p", { className: "dim", textContent: "No finished duels." }),
  );
}

/** The read-only block under the drawer's actions, laid out like the game's own windows. */
export function inspectionBlock({
  live,
  player,
  recentTrades,
  recentDuels,
}: Inspection) {
  if (!player)
    return el(
      "div",
      { className: "inspection" },
      el("p", { className: "dim", textContent: "Never played" }),
      recentTradesSection(recentTrades),
      recentDuelsSection(recentDuels),
    );
  const worn = Object.fromEntries(
    GEAR_SLOTS.map((slot) => [slot, player.gear[slot]?.item ?? ""]),
  );
  const max = maxHealthOf({
    hitpointsXp: player.skills.Hitpoints ?? 0,
    ...worn,
  });
  const skills = SKILLS.map(([name]) => {
    const xp = player.skills[name] ?? 0;
    return el(
      "div",
      { className: "skill", title: xpTip(xp) },
      el("span", { textContent: name }),
      el("b", { textContent: String(levelFor(xp)) }),
    );
  });
  const gear = GEAR_SLOTS.map((slot) => {
    const box = slotBox(player.gear[slot], `${itemName(slot)}: Empty`);
    box.style.gridArea = slot;
    return box;
  });
  return el(
    "div",
    { className: "inspection" },
    el("p", {
      className: live ? "" : "dim",
      textContent: `${live ? "Live" : "Last save"} · at ${player.x}, ${player.y} · Health ${player.health} / ${max.skill + max.gear}`,
    }),
    section("Skills", el("div", { className: "skills" }, ...skills)),
    section("Gear", el("div", { className: "gear" }, ...gear)),
    section(
      "Inventory",
      el(
        "div",
        { className: "slots" },
        ...player.inventory.map((slot) => slotBox(slot)),
      ),
    ),
    section(
      "Bank",
      el(
        "div",
        { className: "slots bank" },
        ...player.bank.map((slot) => slotBox(slot)),
      ),
    ),
    recentTradesSection(recentTrades),
    recentDuelsSection(recentDuels),
  );
}
