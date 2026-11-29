import { PRAYER_INTENT, prayerRefusal, type PrayerId } from "@runic/shared";
import type { SyncedPlayer } from "./characterSheet.ts";
import type { WorldConnection } from "./players.ts";

/** Why the prayer cannot be turned on. An active prayer can be turned off. */
export function prayerToggleRefusal(player: SyncedPlayer, prayer: PrayerId) {
  if (player.prayers.includes(prayer)) return undefined;
  return prayerRefusal(
    { prayerXp: player.skills.prayerXp, prayerPoints: player.prayerPoints },
    prayer,
  );
}

/** Gives the same refusal or sends the same toggle intent from either prayer control. */
export function usePrayer(
  player: SyncedPlayer,
  prayer: PrayerId,
  send: WorldConnection["send"],
  say: (line: string) => void,
) {
  const refusal = prayerToggleRefusal(player, prayer);
  if (refusal) say(refusal);
  else send(PRAYER_INTENT, prayer);
}
