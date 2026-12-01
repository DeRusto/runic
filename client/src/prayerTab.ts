import {
  levelFor,
  maxPrayerPoints,
  PRAYERS,
  prayersInLevelOrder,
} from "@runic/shared";
import type { SyncedPlayer } from "./characterSheet.ts";
import type { WorldConnection } from "./players.ts";
import type { AbilitySource } from "./abilityBar.ts";
import { abilityEntryIcon } from "./abilityIcons.ts";
import { usePrayer } from "./prayerToggle.ts";

/**
 * The Prayer tab: the points as a bar and a number, then the twelve prayers in level order, each
 * with its level, drain and effect. Each is a toggle button, greyed above the player's level and
 * lit while active; a click turns one on or off, or says in the chat why it can't be turned on
 * (Prayer spec §6). Returns what draws the player's own points, level and active prayers.
 */
export function showPrayerTab(
  room: WorldConnection,
  say: (line: string) => void,
  bindSource?: AbilitySource,
) {
  let me: SyncedPlayer | undefined;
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
    row.onclick = () => {
      if (!me) return;
      usePrayer(me, prayer, room.send.bind(room), say);
    };
    row.draggable = !!bindSource;
    bindSource?.(row, () => prayer);
    return { prayer, level, row };
  });
  document
    .getElementById("prayers")!
    .replaceChildren(...rows.map(({ row }) => row));
  const points = document.getElementById("prayer-tab-points")!;
  const bar = document.getElementById("prayer-tab-bar") as HTMLProgressElement;

  return (player: SyncedPlayer) => {
    me = player;
    const max = maxPrayerPoints(player.skills.prayerXp);
    points.textContent = `Prayer points ${player.prayerPoints} / ${max}`;
    bar.max = max;
    bar.value = player.prayerPoints;
    const level = levelFor(player.skills.prayerXp);
    for (const { prayer, level: needs, row } of rows) {
      row.setAttribute("aria-disabled", String(level < needs));
      row.setAttribute("aria-pressed", String(player.prayers.includes(prayer)));
    }
  };
}
