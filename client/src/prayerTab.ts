import { maxPrayerPoints, PRAYERS, prayersInLevelOrder } from "@runic/shared";
import type { SyncedPlayer } from "./characterSheet.ts";
import type { AbilitySource } from "./abilityBar.ts";
import { abilityEntryIcon } from "./abilityIcons.ts";
import type { SpellPrayerControls } from "./spellPrayerControls.ts";

/**
 * The Prayer tab: the points as a bar and a number, then the twelve prayers in level order, each
 * with its level, drain and effect. Each is a toggle button, greyed above the player's level and
 * lit while active; a click turns one on or off, or says in the chat why it can't be turned on
 * (Prayer spec §6). Returns what draws the player's own points, level and active prayers.
 */
export function showPrayerTab(
  controls: SpellPrayerControls,
  bindSource?: AbilitySource,
) {
  const rows = prayersInLevelOrder().map((prayer) => {
    const { name, level, drain, effect } = PRAYERS[prayer];
    const row = document.createElement("button");
    row.className = "prayer";
    row.type = "button";
    const parts = [
      name,
      `Prayer ${level} · Drains ${drain} a minute`,
      effect,
    ].map((text) => {
      const part = document.createElement("span");
      part.textContent = text;
      return part;
    });
    row.append(abilityEntryIcon(prayer), ...parts);
    row.setAttribute(
      "aria-label",
      `${name}: Prayer ${level}, ${effect}, drains ${drain} points a minute`,
    );
    // Off by aria-disabled, not disabled, so a click still says why.
    row.onclick = () => controls.activate(prayer, "tab");
    row.draggable = !!bindSource;
    bindSource?.(row, () => prayer);
    return { prayer, row };
  });
  document
    .getElementById("prayers")!
    .replaceChildren(...rows.map(({ row }) => row));
  const points = document.getElementById("prayer-tab-points")!;
  const bar = document.getElementById("prayer-tab-bar") as HTMLProgressElement;

  return (player: SyncedPlayer) => {
    const max = maxPrayerPoints(player.skills.prayerXp);
    points.textContent = `Prayer points ${player.prayerPoints} / ${max}`;
    bar.max = max;
    bar.value = player.prayerPoints;
    for (const { prayer, row } of rows) {
      const state = controls.state(prayer, "tab");
      if (!state) continue;
      row.setAttribute("aria-disabled", String(state.disabled));
      row.setAttribute("aria-pressed", String(state.pressed));
    }
  };
}
