import { expect, test } from "vitest";
import { flatPlayerOf } from "./flatPlayer.ts";

/** A synced player as the shared rules meet it: its own fields, with skills and gear in child schemas that turn to plain objects. */
const syncedPlayer = () => ({
  toJSON: () => ({
    health: 900,
    inventory: ["tinderbox"],
    skills: { firemakingXp: 50 },
    equipment: { weapon: "bronzeSword", weaponCount: 1 },
  }),
  skills: { toJSON: () => ({ firemakingXp: 50 }) },
  equipment: { toJSON: () => ({ weapon: "bronzeSword", weaponCount: 1 }) },
});

test("a rule reads a player's skill experience and worn gear beside its own fields", () => {
  const flat = flatPlayerOf(syncedPlayer());
  expect(flat.health).toBe(900);
  expect(flat.inventory).toEqual(["tinderbox"]);
  expect(flat.firemakingXp).toBe(50);
  expect(flat.weapon).toBe("bronzeSword");
  expect(flat.weaponCount).toBe(1);
});

test("the flat player keeps no nested skills or equipment for a rule to read by mistake", () => {
  const flat = flatPlayerOf(syncedPlayer());
  expect("skills" in flat).toBe(false);
  expect("equipment" in flat).toBe(false);
});

test("a plain player reads the same as a synced one", () => {
  const flat = flatPlayerOf({
    health: 900,
    skills: { firemakingXp: 50 },
    equipment: { weapon: "bronzeSword" },
  });
  expect(flat).toEqual({
    health: 900,
    firemakingXp: 50,
    weapon: "bronzeSword",
  });
});
