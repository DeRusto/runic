import {
  CAST_INTENT,
  COIN_TURN_CHOOSE_LINE,
  COMBAT_SPELLS,
  coinTurnRefusal,
  hasRunesFor,
  isCombatSpell,
  isPrayer,
  isUtilitySpell,
  levelFor,
  OUT_OF_RUNES_LINE,
  PRAYER_INTENT,
  prayerRefusal,
  PRAYERS,
  SPELL_INTENT,
  spellPickRefusal,
  UTILITY_SPELLS,
  utilitySpellRefusal,
  type CombatSpell,
  type PrayerId,
  type UtilitySpell,
} from "@runic/shared";
import type { SyncedPlayer } from "./characterSheet.ts";
import type { WorldConnection } from "./players.ts";
import type { InventoryClicks, SlotTakeover } from "./slotTakeover.ts";

type SpellOrPrayer = CombatSpell | UtilitySpell | PrayerId;
type ControlPurpose = "tab" | "shortcut";

export const isSpellOrPrayer = (entry: string): entry is SpellOrPrayer =>
  isCombatSpell(entry) || isUtilitySpell(entry) || isPrayer(entry);

export type SpellPrayerControls = ReturnType<typeof createSpellPrayerControls>;

const utilityCaster = (player: SyncedPlayer) => ({
  magicXp: player.skills.magicXp,
  inventory: player.inventory,
  inventoryCounts: player.inventoryCounts,
  quests: player.quests,
  questStages: player.questStages,
});

/** Reads synced state for the tabs and shortcuts, and sends their existing spell and prayer intents. */
export function createSpellPrayerControls(
  playerOf: () => SyncedPlayer | undefined,
  send: WorldConnection["send"],
  say: (line: string) => void,
  inventoryClicks: InventoryClicks,
) {
  const state = (entry: SpellOrPrayer, purpose: ControlPurpose) => {
    const player = playerOf();
    if (!player) return;
    const shortcut = purpose === "shortcut";
    if (isPrayer(entry)) {
      const { name, level } = PRAYERS[entry];
      const prayerXp = player.skills.prayerXp;
      const pressed = player.prayers.includes(entry);
      const refusal = pressed
        ? undefined
        : prayerRefusal({ prayerXp, prayerPoints: player.prayerPoints }, entry);
      return {
        name,
        pressed,
        disabled: shortcut ? !!refusal : levelFor(prayerXp) < level,
        refusal,
      };
    }
    if (isCombatSpell(entry)) {
      const refusal =
        spellPickRefusal(player.skills, entry) ??
        (shortcut && !hasRunesFor(player, entry)
          ? OUT_OF_RUNES_LINE
          : undefined);
      return {
        name: COMBAT_SPELLS[entry].name,
        pressed: player.combatSpell === entry,
        disabled: !!refusal,
        refusal,
      };
    }
    const { name, gate } = UTILITY_SPELLS[entry];
    const pressed =
      entry === "coinTurn" ? inventoryClicks.coinTurnArmed() : undefined;
    const refusal = utilitySpellRefusal(utilityCaster(player), entry);
    return {
      name,
      pressed,
      disabled: shortcut
        ? !pressed && !!refusal
        : levelFor(player.skills.magicXp) < gate,
      refusal,
    };
  };

  const cancelCoinTurn = () => inventoryClicks.setCoinTurn(undefined);
  const turn = (slot: number) => {
    cancelCoinTurn();
    const player = playerOf();
    if (!player) return;
    const refusal = coinTurnRefusal(utilityCaster(player), slot);
    if (refusal) say(refusal);
    else send(CAST_INTENT, { spell: "coinTurn", slot });
  };
  const coinTurn: SlotTakeover = {
    click: turn,
    menu: (slot) => [
      ["Coin-turn", () => turn(slot)],
      ["Cancel", cancelCoinTurn],
    ],
  };

  return {
    state,
    activate(entry: SpellOrPrayer, purpose: ControlPurpose) {
      const control = state(entry, purpose);
      if (!control) return;
      if (entry === "coinTurn" && control.pressed) {
        cancelCoinTurn();
        return;
      }
      if (control.refusal) {
        if (purpose === "tab" || isPrayer(entry)) say(control.refusal);
        return;
      }
      if (isPrayer(entry)) send(PRAYER_INTENT, entry);
      else if (isCombatSpell(entry)) send(SPELL_INTENT, entry);
      else if (entry === "coinTurn") {
        inventoryClicks.setCoinTurn(coinTurn);
        say(COIN_TURN_CHOOSE_LINE);
      } else send(CAST_INTENT, { spell: entry });
    },
    onCoinTurnChange: (draw: () => void) =>
      inventoryClicks.onCoinTurnChange(draw),
  };
}
