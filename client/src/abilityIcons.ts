import type { CombatSpell, PrayerId, UtilitySpell } from "@runic/shared";

type AbilityId = PrayerId | CombatSpell | UtilitySpell;

/** The same committed icon serves the entry and its saved shortcut. */
export const abilityIconUrl = (id: AbilityId) => `/ability-icons/${id}.png`;

/** The row button supplies the accessible name and owns dragging. */
export function abilityEntryIcon(id: AbilityId) {
  const icon = document.createElement("img");
  icon.className = "ability-entry-icon";
  icon.src = abilityIconUrl(id);
  icon.alt = "";
  icon.draggable = false;
  return icon;
}
