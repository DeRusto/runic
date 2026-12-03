import {
  COMBAT_SPELLS,
  combatSpellsInGateOrder,
  runesLine,
  UTILITY_SPELLS,
  utilityRunesLine,
  utilitySpellsInGateOrder,
  type CombatSpell,
  type UtilitySpell,
} from "@runic/shared";
import type { AbilitySource } from "./abilityBar.ts";
import { abilityEntryIcon } from "./abilityIcons.ts";
import type { SpellPrayerControls } from "./spellPrayerControls.ts";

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
  controls: SpellPrayerControls,
  bindSource?: AbilitySource,
) {
  const prepare = (
    button: HTMLButtonElement,
    spell: CombatSpell | UtilitySpell,
  ) => {
    button.onclick = () => controls.activate(spell, "tab");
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
    return { spell, button };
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
    if (spell === "coinTurn")
      controls.onCoinTurnChange(() => {
        button.ariaPressed = String(
          controls.state(spell, "tab")?.pressed ?? false,
        );
      });
    return { spell, button };
  });
  document
    .getElementById("utility-spells")!
    .replaceChildren(...utilities.map(({ button }) => button));

  return () => {
    for (const { spell, button } of [...spells, ...utilities]) {
      const state = controls.state(spell, "tab");
      if (!state) continue;
      button.setAttribute("aria-disabled", String(state.disabled));
      if (state.pressed !== undefined)
        button.setAttribute("aria-pressed", String(state.pressed));
    }
  };
}
