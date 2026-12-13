import {
  GEAR_SLOTS,
  itemName,
  levelFor,
  maxHealthOf,
  SKILLS,
  type InspectedSlot,
  type PlayerInspection,
} from "@runic/shared";
import { el } from "./adminPage.ts";
import { xpTip } from "./characterSheet.ts";
import { iconUrl } from "./itemIcons.ts";
import { shortCount } from "./inventorySlots.ts";

/** What `/api/admin/inspect` returns: `player` is null for an account that never played. */
export type Inspection = { live: boolean; player: PlayerInspection | null };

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

/** The read-only block under the drawer's actions, laid out like the game's own windows. */
export function inspectionBlock({ live, player }: Inspection) {
  if (!player)
    return el("p", { className: "dim", textContent: "Never played" });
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
  );
}
