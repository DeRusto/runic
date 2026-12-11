import {
  abilityItemKind,
  flatPlayerOf,
  burialXp,
  BURY_INTENT,
  COINS,
  DROP_INTENT,
  EAT_INTENT,
  EQUIP_INTENT,
  fireOf,
  FOOD_HEALS,
  gearOf,
  gearRefusal,
  INVENTORY_SLOTS,
  itemParts,
  LIGHT_INTENT,
  lightRefusal,
  lightTileAt,
  MIX_INTENT,
  MOVE_INTENT,
  potionOf,
  potionFromPlant,
  potionMixedFrom,
  itemName,
  type TileKind,
} from "@runic/shared";
import type { AbilitySource } from "./abilityBar.ts";
import type { SyncedPlayer } from "./characterSheet.ts";
import { iconUrl } from "./itemIcons.ts";
import { itemTip, itemTipParts } from "./itemTip.ts";
import { amountChoices, dragToReorder } from "./movingItems.ts";
import type { WorldConnection } from "./players.ts";
import type { InventoryClicks } from "./slotTakeover.ts";
import { addTip } from "./tooltip.ts";

/** A slot's count of coins in short form: `999`, `12K`, `3.4M` (village spec §3). */
export const shortCount = (count: number) =>
  count < 1e3
    ? String(count)
    : count < 1e6
      ? `${Math.floor(count / 1e3)}K`
      : `${Math.floor(count / 1e5) / 10}M`;

/** Sets up the inventory's controls and returns what draws the current bag. */
export function showInventory(
  room: WorldConnection,
  tiles: TileKind[][],
  inventoryClicks: InventoryClicks,
  say: (line: string) => void,
  bindSource: AbilitySource,
) {
  /** The player the slots last showed, whose levels decide what they refuse. */
  let shown: SyncedPlayer | undefined;
  /** What the player's own tile is like for lighting a fire on it, from the map and the state (#224). */
  const lightTileOf = (me: SyncedPlayer) =>
    lightTileAt(me, {
      tiles,
      fires: room.state.fires,
      enemies: room.state.enemies.values(),
    });
  const slots = Array.from({ length: INVENTORY_SLOTS }, (_, i) => {
    const slot = document.createElement("button");
    slot.type = "button";
    const bury = () => room.send(BURY_INTENT, i);
    const eat = () => room.send(EAT_INTENT, i);
    const equip = () => room.send(EQUIP_INTENT, i);
    const mix = () => room.send(MIX_INTENT, { slot: i });
    /** One choice per plain potion held that this plant strengthens (#397). */
    const strengthenChoices = (plant: string) =>
      [...new Set(shown?.inventory ?? [])]
        .filter((base) => potionMixedFrom(plant, base))
        .map(
          (base) =>
            [
              `Strengthen ${itemName(base)}`,
              () => room.send(MIX_INTENT, { slot: i, base }),
            ] as const,
        );
    // The same checks the server makes, so a refused click says so at once (#224).
    const light = () => {
      if (!shown) return;
      const refusal = lightRefusal(
        slot.dataset.item,
        lightTileOf(shown),
        flatPlayerOf(shown),
      );
      if (refusal) say(refusal);
      else room.send(LIGHT_INTENT, i);
    };
    // Not the slot's text, which shows coins in short form.
    const count = () => shown?.inventoryCounts[i] ?? 1;
    slot.onclick = () => {
      const item = slot.dataset.item ?? "";
      inventoryClicks.click(i, item, () => {
        if (FOOD_HEALS.has(itemParts(item).base) || potionOf(item)) eat();
        if (gearOf(item)) equip();
        if (burialXp(item) !== undefined) bury();
      });
    };
    slot.oncontextmenu = (event) => {
      event.preventDefault();
      const item = slot.dataset.item ?? "";
      inventoryClicks.menu(event, i, item, () => [
        ...(FOOD_HEALS.has(itemParts(item).base)
          ? ([["Eat", eat]] as const)
          : []),
        ...(burialXp(item) !== undefined ? ([["Bury", bury]] as const) : []),
        ...(potionOf(item) ? ([["Drink", eat]] as const) : []),
        ...(potionFromPlant(item) ? ([["Mix potion", mix]] as const) : []),
        ...strengthenChoices(item),
        ...(fireOf(itemParts(item).base)
          ? ([["Light fire", light]] as const)
          : []),
        ...(gearOf(item) ? ([["Equip", equip]] as const) : []),
        ...amountChoices("Drop", count(), (amount) =>
          room.send(DROP_INTENT, { slot: i, amount }),
        ),
      ]);
    };
    addTip(slot, () => {
      const item = slot.dataset.item;
      if (!item || !shown) return "";
      const tip = itemTip(item, shown.skills);
      // The slot shows a short form, so the tip gives the exact count.
      const count = shown.inventoryCounts[i] ?? 0;
      if (item === COINS) tip.kind = `${count.toLocaleString("en")} coins`;
      return itemTipParts(tip);
    });
    return slot;
  });
  document.getElementById("slots")!.replaceChildren(...slots);
  dragToReorder(slots, (from, to) => room.send(MOVE_INTENT, { from, to }));

  for (const slot of slots)
    bindSource(slot, () => abilityItemKind(slot.dataset.item ?? ""));

  return (me: SyncedPlayer) => {
    shown = me;
    slots.forEach((slot, i) => {
      const item = me.inventory[i] ?? "";
      slot.dataset.item = item;
      const refusal = gearRefusal(item, me.skills);
      slot.dataset.locked = String(!!refusal);
      slot.ariaLabel = refusal
        ? `${itemName(item)}. ${refusal}`
        : item
          ? itemName(item)
          : "Empty slot";
      // A custom property, so the CSS can lay the icon over the slot's face.
      slot.style.setProperty("--icon", item && `url("${iconUrl(item)}")`);
      // Not disabled: a disabled slot can't catch a drag, and an empty one must.
      slot.ariaDisabled = String(!item);
      slot.draggable = !!item;
      const count = me.inventoryCounts[i] ?? 0;
      slot.dataset.count =
        item === COINS ? shortCount(count) : count > 1 ? String(count) : "";
    });
  };
}
