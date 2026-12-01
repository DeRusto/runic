import {
  flatPlayerOf,
  CAST_INTENT,
  COIN_TURN_CHOOSE_LINE,
  COMBAT_SPELLS,
  coinTurnRefusal,
  combatSpellsInGateOrder,
  isCombatSpell,
  levelFor,
  runesLine,
  SPELL_INTENT,
  spellPickRefusal,
  UTILITY_SPELLS,
  utilityRunesLine,
  utilitySpellRefusal,
  utilitySpellsInGateOrder,
  type CombatSpell,
  type UtilitySpell,
} from "@runic/shared";
import type { AbilitySource } from "./abilityBar.ts";
import { abilityEntryIcon } from "./abilityIcons.ts";
import type { SyncedPlayer } from "./characterSheet.ts";
import type { WorldConnection } from "./players.ts";
import {
  slotTakeover,
  takeOverSlots,
  type SlotTakeover,
} from "./slotTakeover.ts";

/** A spell's button: its name, then its costs, then what it does, each a line; the label reads them all. */
function spellButton(
  spell: CombatSpell | UtilitySpell,
  name: string,
  costs: string[],
  does: string,
) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "spell";
  const parts = [name, costs.join(" · "), does].map((text) => {
    const part = document.createElement("span");
    part.textContent = text;
    return part;
  });
  button.append(abilityEntryIcon(spell), ...parts);
  button.setAttribute("aria-label", `${name}: ${[...costs, does].join(", ")}`);
  return button;
}

/**
 * The Spellbook tab: the combat spells in gate order, each a toggle button with its gate, runes,
 * hit bonus and effect, then the utility spells with their gate, runes and what they do. Those
 * above the player's Magic level show greyed, and the picked combat spell pressed (Magic spec §5,
 * §9). A click picks a combat spell or casts a utility spell, or says in the chat why it can't;
 * Coin-turn first asks for an item. Returns what draws the player's own level and pick.
 */
export function showSpellbook(
  room: WorldConnection,
  say: (line: string) => void,
  bindSource?: AbilitySource,
) {
  let me: SyncedPlayer | undefined;
  const coinTurn = pickForCoinTurn(room, say, () => me);
  const useSpell = (spell: CombatSpell | UtilitySpell, button: HTMLElement) => {
    if (!me) return;
    if (isCombatSpell(spell)) {
      const refusal = spellPickRefusal(me.skills, spell);
      if (refusal) say(refusal);
      else room.send(SPELL_INTENT, spell);
      return;
    }
    if (spell === "coinTurn") return coinTurn.toggle(button);
    const refusal = utilitySpellRefusal(flatPlayerOf(me), spell);
    if (refusal) say(refusal);
    else room.send(CAST_INTENT, { spell });
  };
  const prepare = (
    button: HTMLButtonElement,
    spell: CombatSpell | UtilitySpell,
  ) => {
    button.onclick = () => useSpell(spell, button);
    button.draggable = !!bindSource;
    bindSource?.(button, () => spell);
  };
  const spells = combatSpellsInGateOrder().map((spell) => {
    const { name, gate, hitBonus, effect } = COMBAT_SPELLS[spell];
    const button = spellButton(
      spell,
      name,
      [`Magic ${gate}`, runesLine(spell), `+${hitBonus} hit`],
      effect,
    );
    // Off by aria-disabled, not disabled, so a click still says why.
    prepare(button, spell);
    return { spell, gate, button };
  });
  document
    .getElementById("spellbook")!
    .replaceChildren(...spells.map(({ button }) => button));

  const utilities = utilitySpellsInGateOrder().map((spell) => {
    const { name, gate, does } = UTILITY_SPELLS[spell];
    const button = spellButton(
      spell,
      name,
      [`Magic ${gate}`, utilityRunesLine(spell)],
      does,
    );
    prepare(button, spell);
    return { spell, gate, button };
  });
  document
    .getElementById("utility-spells")!
    .replaceChildren(...utilities.map(({ button }) => button));

  const draw = (player: SyncedPlayer) => {
    me = player;
    const level = levelFor(player.skills.magicXp);
    for (const { spell, gate, button } of spells) {
      button.setAttribute("aria-disabled", String(level < gate));
      button.setAttribute("aria-pressed", String(player.combatSpell === spell));
    }
    for (const { gate, button } of utilities)
      button.setAttribute("aria-disabled", String(level < gate));
  };
  return { draw, useSpell };
}

/**
 * Coin-turn's two clicks: the spell, then an inventory slot, which casts on that slot. While it
 * waits, the spell shows pressed and it holds the slots' clicks; a second click on the spell, or
 * Cancel on a slot's menu, gives them back to whoever had them (Magic spec §9).
 */
function pickForCoinTurn(
  room: WorldConnection,
  say: (line: string) => void,
  player: () => SyncedPlayer | undefined,
) {
  const spell: UtilitySpell = "coinTurn";
  let waiting: { button: HTMLElement; before?: SlotTakeover } | undefined;
  const stop = () => {
    if (!waiting) return;
    waiting.button.setAttribute("aria-pressed", "false");
    // A window that shut meanwhile has let go of the slots already, and gets nothing back.
    if (slotTakeover() === pick) takeOverSlots(waiting.before);
    waiting = undefined;
  };
  const turn = (slot: number) => {
    stop();
    const me = player();
    if (!me) return;
    const refusal = coinTurnRefusal(flatPlayerOf(me), slot);
    if (refusal) say(refusal);
    else room.send(CAST_INTENT, { spell, slot });
  };
  const pick: SlotTakeover = {
    click: turn,
    menu: (slot) => [
      ["Coin-turn", () => turn(slot)],
      ["Cancel", stop],
    ],
  };
  return {
    toggle(button: HTMLElement) {
      if (waiting) return stop();
      const refusal = utilitySpellRefusal(flatPlayerOf(player()!), spell);
      if (refusal) return say(refusal);
      waiting = { button, before: takeOverSlots(pick) };
      button.setAttribute("aria-pressed", "true");
      say(COIN_TURN_CHOOSE_LINE);
    },
  };
}
