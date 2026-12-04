import {
  ABILITY_BAR_INTENT,
  ABILITY_KEYS,
  abilityItemSupply,
  EAT_INTENT,
  itemName,
} from "@runic/shared";
import { abilityIconUrl } from "./abilityIcons.ts";
import type { SyncedPlayer } from "./characterSheet.ts";
import { iconUrl } from "./itemIcons.ts";
import type { WorldConnection } from "./players.ts";
import {
  isSpellOrPrayer,
  type SpellPrayerControls,
} from "./spellPrayerControls.ts";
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
  playerOf: () => SyncedPlayer | undefined,
  controls: SpellPrayerControls,
) {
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
    const player = playerOf();
    const entry = player?.shortcuts.abilitySlots[slot];
    if (!player || !entry) return;
    if (isSpellOrPrayer(entry)) {
      controls.activate(entry, "shortcut");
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
  controls.onCoinTurnChange(() => {
    const state = controls.state("coinTurn", "shortcut");
    for (const button of buttons) {
      if (button.dataset.entry !== "coinTurn") continue;
      button.ariaPressed = String(state?.pressed ?? false);
      if (state) button.ariaDisabled = String(state.disabled);
    }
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
      buttons.forEach((button, slot) => {
        const entry = me.shortcuts.abilitySlots[slot] ?? "";
        const abilityId = isSpellOrPrayer(entry) ? entry : undefined;
        const ability = abilityId && controls.state(abilityId, "shortcut");
        const name = ability?.name ?? (entry ? itemName(entry) : "Empty slot");
        const supply =
          entry && !abilityId ? abilityItemSupply(me, entry) : undefined;
        const refusal = ability?.refusal;
        const pressed = ability?.pressed;
        if (pressed === undefined) button.removeAttribute("aria-pressed");
        else button.ariaPressed = String(pressed);
        button.ariaDisabled = String(
          ability?.disabled ?? (!entry || supply?.count === 0),
        );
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
