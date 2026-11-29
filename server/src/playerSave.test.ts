import { BANK_SLOTS, EMPTY_SLOT, GEAR_SLOTS, SKILLS } from "@runic/shared";
import { describe, expect, it } from "vitest";
import {
  newSave,
  playerFromSave,
  saveOf,
  syncedOf,
  syncedPlayerOf,
} from "./playerSave.ts";
import type { PlayerSave } from "./saves.ts";

/** A player built from `save`, as the room builds one at login. */
const playerFrom = (save: PlayerSave) => syncedPlayerOf(syncedOf(save));

describe("player save", () => {
  it("brings back every skill's experience and everything else a save holds", () => {
    const save: PlayerSave = {
      x: 12,
      y: 34,
      // A distinct amount per skill, so two fields swapped would show.
      ...(Object.fromEntries(
        SKILLS.map(([, field], i) => [field, 1000 + i]),
      ) as Record<(typeof SKILLS)[number][1], number>),
      masteryHundredths: 42,
      health: 1500,
      prayerPoints: 0,
      inventory: ["copperOre", EMPTY_SLOT, "cookedPerch"],
      inventoryCounts: [3, 0, 2],
      tools: ["pickaxe", "tinderbox"],
      pinnedSkills: ["Cooking", "Mining"],
      abilitySlots: ["earthDart", "cookedPerch", ...Array(8).fill("")],
      stance: "forceful",
      rangedStance: "longrange",
      combatSpell: "earthDart",
      knightColor: "violet",
      skinTone: "brown",
      riggedShortcuts: ["cragLine", "brambleSwing"],
      bank: Array.from({ length: BANK_SLOTS }, (_, slot) =>
        slot === 5 ? "coins" : EMPTY_SLOT,
      ),
      bankCounts: Array.from({ length: BANK_SLOTS }, (_, slot) =>
        slot === 5 ? 250 : 0,
      ),
      weapon: "copperSword:uncommon:fortitude",
      shield: "copperShield",
      head: "copperHelm",
      body: "copperChestplate",
      legs: "copperPlatelegs",
      hands: "copperGauntlets",
      feet: "copperBoots",
      cape: "",
      neck: "",
      ring: "",
      ammo: "steelArrow",
      weaponCount: 1,
      ammoCount: 13,
      // The quest columns' defaults: a save from before quests holds no progress (#231).
      quests: {},
      questPoints: 0,
      identifiesEssence: false,
    };
    expect(saveOf(playerFrom(save))).toEqual(save);
  });

  it("loads a save's experience columns into the player's skills and its gear columns into its equipment, and saves them back unchanged (#349)", () => {
    const save: PlayerSave = {
      ...newSave({ x: 3, y: 4 }),
      ...(Object.fromEntries(
        SKILLS.map(([, field], i) => [field, 2000 + i]),
      ) as Record<(typeof SKILLS)[number][1], number>),
      // A distinct item per slot, so two slots swapped would show.
      ...(Object.fromEntries(
        GEAR_SLOTS.map((slot) => [slot, `${slot}Item`]),
      ) as Record<(typeof GEAR_SLOTS)[number], string>),
      weaponCount: 7,
      ammoCount: 150,
    };
    const player = playerFromSave(save, "Loader");
    for (const [skill, field] of SKILLS)
      expect(player.skills[field], skill).toBe(save[field]);
    for (const slot of GEAR_SLOTS)
      expect(player.equipment[slot], slot).toBe(save[slot]);
    expect(player.equipment).toMatchObject({ weaponCount: 7, ammoCount: 150 });
    expect(saveOf(player)).toMatchObject(
      Object.fromEntries(
        [...SKILLS.map(([, field]) => field), ...GEAR_SLOTS].map((field) => [
          field,
          save[field],
        ]),
      ),
    );
  });

  it("gives a save from before stacks, tools, pins and the bank what it lacks", () => {
    const save = saveOf(
      playerFrom({ ...newSave({ x: 1, y: 2 }), inventory: ["perch", ""] }),
    );
    expect(save.inventoryCounts).toEqual([1, 0]);
    expect(save.tools).toEqual([]);
    expect(save.bank).toHaveLength(BANK_SLOTS);
    expect(save.bankCounts).toHaveLength(BANK_SLOTS);
    expect(save.pinnedSkills).not.toHaveLength(0);
  });

  it("gives a new account no combat spell picked, and keeps a picked one through saving (#329)", () => {
    const fresh = playerFrom(newSave({ x: 1, y: 2 }));
    expect(fresh.combatSpell).toBe("");
    fresh.combatSpell = "airDart";
    expect(saveOf(fresh).combatSpell).toBe("airDart");
    expect(playerFrom(saveOf(fresh)).combatSpell).toBe("airDart");
  });

  it("starts a save from before Ranged's stances Steady, keeping its melee stance (#280)", () => {
    const old = { ...newSave({ x: 1, y: 2 }), stance: "precise" as const };
    expect(saveOf(playerFrom(old))).toMatchObject({
      stance: "precise",
      rangedStance: "steady",
    });
  });

  it("counts a worn weapon from before slot counts as one, and an empty slot as none (Ranged spec §2)", () => {
    const old = { ...newSave({ x: 1, y: 2 }), weapon: "copperSword" };
    expect(syncedOf(old)).toMatchObject({ weaponCount: 1, ammoCount: 0 });
    expect(
      syncedOf({ ...old, weaponCount: 0, ammo: "", ammoCount: 0 }),
    ).toMatchObject({ weaponCount: 1, ammoCount: 0 });
    expect(
      syncedOf({ ...old, ammo: "ironArrow", ammoCount: 13 }),
    ).toMatchObject({ weaponCount: 1, ammoCount: 13 });
    expect(
      syncedOf({ ...newSave({ x: 1, y: 2 }), weaponCount: 4 }),
    ).toMatchObject({ weaponCount: 0 });
  });

  it("starts a new account with no experience but its starting Hitpoints", () => {
    const save = saveOf(playerFrom(newSave({ x: 1, y: 2 })));
    for (const [skill, field] of SKILLS)
      if (skill !== "Hitpoints") expect(save[field], skill).toBe(0);
    expect(save.hitpointsXp).toBeGreaterThan(0);
  });

  it("dresses a new account in the starter clothes, so it isn't naked at first login", () => {
    const save = saveOf(playerFrom(newSave({ x: 1, y: 2 })));
    expect([save.body, save.legs, save.feet]).toEqual([
      "leafTunic",
      "brownPants",
      "burlapBoots",
    ]);
  });
});
