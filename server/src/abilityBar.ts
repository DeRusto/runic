import { ArraySchema } from "@colyseus/schema";
import { abilityBarEditOf } from "@runic/shared";
import type { World } from "./worldContext.ts";

/** Applies a checked bar edit to the sender's own slots. */
export function editAbilityBar(world: World, id: string, intent: unknown) {
  const shortcuts = world.state.players.get(id)?.shortcuts;
  const edit = abilityBarEditOf(intent);
  if (!shortcuts || !edit) return;
  const slots = [...shortcuts.abilitySlots];
  const { slot } = edit;
  if ("from" in edit) {
    const { from } = edit;
    if (slots[from] === slots[slot]) return;
    [slots[slot], slots[from]] = [slots[from]!, slots[slot]!];
  } else {
    const entry = "entry" in edit ? edit.entry : "";
    if (slots[slot] === entry) return;
    slots[slot] = entry;
  }
  // Publish one layout so multiple edits before a patch cannot insert duplicate slots.
  shortcuts.abilitySlots = new ArraySchema(...slots);
}
