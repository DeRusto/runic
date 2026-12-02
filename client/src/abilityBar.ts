import {
  ABILITY_BAR_INTENT,
  ABILITY_KEYS,
  abilityItemSupply,
  COMBAT_SPELLS,
  EAT_INTENT,
  flatPlayerOf,
  hasRunesFor,
  isCombatSpell,
  isPrayer,
  isUtilitySpell,
  itemName,
  OUT_OF_RUNES_LINE,
  PRAYERS,
  spellPickRefusal,
  UTILITY_SPELLS,
  utilitySpellRefusal,
  type CombatSpell,
  type UtilitySpell,
} from "@runic/shared";
import { abilityIconUrl } from "./abilityIcons.ts";
import type { SyncedPlayer } from "./characterSheet.ts";
import { iconUrl } from "./itemIcons.ts";
import type { WorldConnection } from "./players.ts";
import { prayerToggleRefusal, usePrayer } from "./prayerToggle.ts";
import type { InventoryClicks } from "./slotTakeover.ts";
import { addTip, tipLine } from "./tooltip.ts";

const ENTRY_DRAG_TYPE = "application/x-runic-ability";

export type AbilitySource = (
  button: HTMLElement,
  entry: () => string | undefined,
) => void;

/** Draws the saved shortcuts and turns clicks, hotkeys and drags into the usual intents. */
export function showAbilityBar(
  group: HTMLElement,
  send: WorldConnection["send"],
  useSpell: (spell: CombatSpell | UtilitySpell) => void,
  say: (line: string) => void,
  inventoryClicks: InventoryClicks,
) {
  let player: SyncedPlayer | undefined;
  let dragged: number | undefined;
  const descriptions: { name: string; count?: string; refusal?: string }[] = [];
  let lifted:
    | { button: HTMLElement; entry: string }
    | { button: HTMLElement; from: number }
    | undefined;

  const clearLift = () => {
    if (!lifted) return;
    delete lifted.button.dataset.moving;
    lifted = undefined;
  };
  const useSlot = (slot: number) => {
    const button = buttons[slot]!;
    if (!player) return;
    const entry = button.dataset.entry!;
    if (isPrayer(entry)) {
      usePrayer(player, entry, send, say);
      return;
    }
    if (button.ariaDisabled === "true") return;
    if (isCombatSpell(entry) || isUtilitySpell(entry)) {
      useSpell(entry);
    } else {
      const { first } = abilityItemSupply(player, entry);
      if (first >= 0) send(EAT_INTENT, first);
    }
  };

  const buttons = Array.from(ABILITY_KEYS, (key, slot) => {
    const button = document.createElement("button");
    const corner = document.createElement("kbd");
    corner.textContent = key;
    corner.setAttribute("aria-hidden", "true");
    button.append(corner);
    button.type = "button";
    button.ariaKeyShortcuts = `${key} M Delete`;
    addTip(
      button,
      () => {
        const details = descriptions[slot];
        if (!details) return "";
        const { name, count, refusal } = details;
        return [
          tipLine(name, "tip-name"),
          ...(count ? [tipLine(count, "tip-kind")] : []),
          ...(refusal ? [tipLine(refusal, "tip-refusal")] : []),
        ];
      },
      { keyboardFocus: true },
    );
    button.onclick = () => useSlot(slot);
    button.ondragstart = (event) => {
      if (!button.draggable) return;
      dragged = slot;
      event.dataTransfer?.setData("text/plain", String(slot));
    };
    button.ondragend = () => {
      dragged = undefined;
    };
    button.ondragover = (event) => event.preventDefault();
    button.ondrop = (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (dragged !== undefined) {
        if (dragged !== slot) send(ABILITY_BAR_INTENT, { from: dragged, slot });
        dragged = undefined;
      } else {
        const entry = event.dataTransfer?.getData(ENTRY_DRAG_TYPE);
        if (entry) send(ABILITY_BAR_INTENT, { slot, entry });
      }
    };
    button.onkeydown = (event) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey)
        return;
      if (event.key === "Delete" && button.draggable) {
        event.preventDefault();
        clearLift();
        send(ABILITY_BAR_INTENT, { slot });
      }
      if (event.key.toLowerCase() !== "m") return;
      event.preventDefault();
      if (lifted) {
        if ("entry" in lifted)
          send(ABILITY_BAR_INTENT, { slot, entry: lifted.entry });
        else if (lifted.from !== slot)
          send(ABILITY_BAR_INTENT, { slot, from: lifted.from });
        clearLift();
      } else if (button.draggable) {
        lifted = { button, from: slot };
        button.dataset.moving = "true";
      }
    };
    return button;
  });
  group.replaceChildren(...buttons);
  const drawCoinTurn = (
    button: HTMLButtonElement,
    armed: boolean,
    refusal: string | undefined,
  ) => {
    button.ariaPressed = String(armed);
    button.ariaDisabled = String(!armed && !!refusal);
  };
  inventoryClicks.onCoinTurnChange((armed) => {
    buttons.forEach((button, slot) => {
      if (button.dataset.entry === "coinTurn")
        drawCoinTurn(button, armed, descriptions[slot]?.refusal);
    });
  });

  // Only a drop clears a slot. Escape or releasing outside the window cancels the drag.
  document.ondragover = (event) => {
    if (dragged !== undefined) event.preventDefault();
  };
  document.ondrop = (event) => {
    if (dragged === undefined) return;
    event.preventDefault();
    if (!group.contains(event.target as Node))
      send(ABILITY_BAR_INTENT, { slot: dragged });
    dragged = undefined;
  };

  const bindSource: AbilitySource = (button, entryOf) => {
    const start = button.ondragstart;
    button.ondragstart = (event) => {
      start?.call(button, event);
      const entry = entryOf();
      if (entry) event.dataTransfer?.setData(ENTRY_DRAG_TYPE, entry);
    };
    const keyDown = button.onkeydown;
    button.ariaKeyShortcuts = [button.ariaKeyShortcuts, "Shift+M"]
      .filter(Boolean)
      .join(" ");
    button.onkeydown = (event) => {
      if (
        event.key.toLowerCase() !== "m" ||
        !event.shiftKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      )
        return keyDown?.call(button, event);
      event.preventDefault();
      if (event.repeat) return;
      const entry = entryOf();
      if (!entry) return;
      clearLift();
      lifted = { button, entry };
      buttons[0]!.focus();
    };
  };

  return {
    bindSource,
    keyDown(event: KeyboardEvent) {
      if (
        event.repeat ||
        event.defaultPrevented ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      )
        return;
      const field = (event.target as HTMLElement | null)?.closest?.(
        "input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox]",
      );
      if (field) return;
      if (event.key === "Escape") clearLift();
      const slot = ABILITY_KEYS.indexOf(event.key);
      if (event.key.length !== 1 || slot < 0) return;
      event.preventDefault();
      useSlot(slot);
    },
    draw(me: SyncedPlayer) {
      player = me;
      const flat = flatPlayerOf(me);
      buttons.forEach((button, slot) => {
        const entry = me.shortcuts.abilitySlots[slot] ?? "";
        const combat = isCombatSpell(entry);
        const utility = isUtilitySpell(entry);
        const spell = combat
          ? COMBAT_SPELLS[entry]
          : utility
            ? UTILITY_SPELLS[entry]
            : undefined;
        const prayer = isPrayer(entry) ? entry : undefined;
        const abilityId = prayer ?? (combat || utility ? entry : undefined);
        const ability = prayer ? PRAYERS[prayer] : spell;
        const name = ability?.name ?? (entry ? itemName(entry) : "Empty slot");
        const supply =
          entry && !ability ? abilityItemSupply(me, entry) : undefined;
        const refusal = combat
          ? (spellPickRefusal(me.skills, entry) ??
            (hasRunesFor(me, entry) ? undefined : OUT_OF_RUNES_LINE))
          : utility
            ? utilitySpellRefusal(flat, entry)
            : prayer
              ? prayerToggleRefusal(me, prayer)
              : undefined;
        if (entry === "coinTurn") {
          drawCoinTurn(button, inventoryClicks.coinTurnArmed(), refusal);
        } else {
          if (prayer) button.ariaPressed = String(me.prayers.includes(prayer));
          else if (combat)
            button.ariaPressed = String(me.combatSpell === entry);
          else button.removeAttribute("aria-pressed");
          button.ariaDisabled = String(
            !entry || supply?.count === 0 || !!refusal,
          );
        }
        button.draggable = !!entry;
        button.dataset.entry = entry;
        button.dataset.count = supply ? String(supply.count) : "";
        const icon = abilityId
          ? abilityIconUrl(abilityId)
          : supply
            ? iconUrl(entry)
            : "";
        button.style.setProperty("--icon", icon ? `url("${icon}")` : "");
        const count = supply && `${supply.count} in inventory`;
        descriptions[slot] = { name, count, refusal };
        const description = [name, count, refusal].filter(Boolean).join(". ");
        button.ariaLabel = `${ABILITY_KEYS[slot]}. ${description}`;
      });
    },
  };
}
