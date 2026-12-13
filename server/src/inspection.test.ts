import { expect, test } from "vitest";
import { inspectionOf } from "./inspection.ts";
import type { PlayerSave } from "./saves.ts";

/** A save with only what these tests look at; every other column takes its default. */
const save = (fields: Partial<PlayerSave>) =>
  ({
    x: 3,
    y: 4,
    health: 900,
    defenseXp: 0,
    herblawXp: 0,
    hitpointsXp: 4050,
    inventory: [],
    ...fields,
  }) as PlayerSave;

test("inventory and bank keep empty slots, and a filled slot with no count is a stack of 1", () => {
  const inspected = inspectionOf(
    save({
      inventory: ["", "coins", "bronzeBar"],
      inventoryCounts: [0, 250],
      bank: ["ashes", ""],
      bankCounts: [7, 0],
    }),
  );
  expect(inspected.inventory).toEqual([
    null,
    { item: "coins", count: 250 },
    { item: "bronzeBar", count: 1 },
  ]);
  expect(inspected.bank).toEqual([{ item: "ashes", count: 7 }, null]);
});

test("gear carries a stacking slot's count, one for the rest, and null when empty", () => {
  const { gear } = inspectionOf(
    save({ body: "leafTunic", ammo: "bronzeArrow", ammoCount: 42 }),
  );
  expect(gear.body).toEqual({ item: "leafTunic", count: 1 });
  expect(gear.ammo).toEqual({ item: "bronzeArrow", count: 42 });
  expect(gear.head).toBeNull();
});

test("skills are keyed by name, with a missing column read as no experience", () => {
  const { skills, x, y, health } = inspectionOf(save({ hitpointsXp: 4050 }));
  expect(skills.Hitpoints).toBe(4050);
  expect(skills.Mastery).toBe(0);
  expect({ x, y, health }).toEqual({ x: 3, y: 4, health: 900 });
});
