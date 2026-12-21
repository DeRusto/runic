import { INVENTORY_SLOTS, type DuelOption, xpForLevel } from "@runic/shared";
import { expect, test } from "vitest";
import { newSave } from "./playerSave.ts";
import { Simulation } from "./simulation.ts";
import { ARENA_RESPAWN, arenaWith } from "./testArena.ts";

const TILES = arenaWith([{ type: "duelPen", x: 4, y: 0, width: 4, height: 3 }]);

function duel(
  option: DuelOption | undefined,
  save: Partial<ReturnType<typeof newSave>> = {},
  bag: [string, number][] = [],
  beforeDuel?: (sim: Simulation) => void,
) {
  const sim = new Simulation(TILES, () => 0);
  sim.addPlayer(
    "a",
    {
      ...newSave(ARENA_RESPAWN),
      ...save,
      inventory: Array.from(
        { length: INVENTORY_SLOTS },
        (_, i) => bag[i]?.[0] ?? "",
      ),
      inventoryCounts: Array.from(
        { length: INVENTORY_SLOTS },
        (_, i) => bag[i]?.[1] ?? 0,
      ),
    },
    "Ann",
  );
  sim.addPlayer("b", undefined, "Bob");
  beforeDuel?.(sim);
  sim.trade("a", "b", "duel");
  sim.trade("b", "a", "duel");
  sim.tick();
  if (option) sim.toggleDuelOption("b", option);
  const revision = option ? 1 : 0;
  for (const screen of [revision, revision + 1]) {
    sim.acceptTrade("a", screen);
    sim.acceptTrade("b", screen);
  }
  expect(sim.events).toContainEqual(
    expect.objectContaining({
      type: "duelStarted",
      player: "a",
      opponent: "Bob",
    }),
  );
  sim.tick();
  sim.events.length = 0;
  return sim;
}

function told(sim: Simulation) {
  return sim.events.flatMap((event) =>
    event.type === "told" && event.player === "a" ? [event.line] : [],
  );
}

test.each([
  ["noFood", "berry", "You can't eat in this duel."],
  ["noPotions", "mightPotion", "You can't drink potions in this duel."],
] as const)("%s refuses only its matching consumable", (option, item, line) => {
  const other = item === "berry" ? "mightPotion" : "berry";
  const restricted = duel(option, {}, [
    [item, 1],
    [other, 1],
  ]);
  const allowed = duel(undefined, {}, [[item, 1]]);
  for (const sim of [restricted, allowed]) {
    sim.queueEat("a", 0);
    sim.tick();
  }
  expect(told(restricted)).toEqual([line]);
  expect(restricted.saveOf("a")?.inventoryCounts?.slice(0, 2)).toEqual([1, 1]);
  expect(allowed.saveOf("a")?.inventoryCounts?.[0]).toBe(0);
  expect(told(allowed)).toEqual([]);

  restricted.queueEat("a", 1);
  restricted.tick();
  expect(restricted.saveOf("a")?.inventoryCounts?.slice(0, 2)).toEqual([1, 0]);
});

test("no prayer ends both duellists' prayers and refuses to turn them back on", () => {
  for (const option of ["noPrayer", undefined] as const) {
    const sim = duel(option, {}, [], (sim) => {
      for (const id of ["a", "b"]) {
        sim.togglePrayer(id, "sureHand");
        expect([...sim.state.players.get(id)!.prayers]).toEqual(["sureHand"]);
      }
    });
    for (const id of ["a", "b"]) {
      expect([...sim.state.players.get(id)!.prayers]).toEqual(
        option ? [] : ["sureHand"],
      );
      sim.togglePrayer(id, "sureHand");
      expect([...sim.state.players.get(id)!.prayers]).toEqual([]);
      sim.togglePrayer(id, "sureHand");
      expect([...sim.state.players.get(id)!.prayers]).toEqual(
        option ? [] : ["sureHand"],
      );
    }
    expect(told(sim)).toEqual(
      option ? Array(2).fill("You can't turn on prayers in this duel.") : [],
    );
  }
});

test("no gear changes refuses both wearing and taking off gear", () => {
  for (const option of ["noGearChanges", undefined] as const) {
    const sim = duel(option, {}, [["copperSword", 1]]);
    const before = sim.saveOf("a")!;
    sim.equip("a", 0);
    sim.takeOff("a", "body");
    sim.tick();
    const after = sim.saveOf("a")!;
    if (option) {
      expect(told(sim)).toEqual(
        Array(2).fill("You can't change gear in this duel."),
      );
      expect(after).toMatchObject({
        weapon: before.weapon,
        body: before.body,
        inventory: before.inventory,
        inventoryCounts: before.inventoryCounts,
      });
    } else {
      expect(told(sim)).toEqual([]);
      expect(after.weapon).toBe("copperSword");
      expect(after.body).toBe("");
      expect(after.inventory).toContain(before.body);
    }
  }
});

test("no magic refuses Coin-turn and leaves the item and runes alone", () => {
  for (const option of ["noMagic", undefined] as const) {
    const sim = duel(option, { magicXp: xpForLevel(20) }, [
      ["oakLog", 3],
      ["fireRune", 10],
      ["focusRune", 10],
    ]);
    sim.queueCast("a", { spell: "coinTurn", slot: 0 });
    sim.tick();
    expect(told(sim)).toEqual(
      option ? ["You can't use magic in this duel."] : [],
    );
    expect(sim.saveOf("a")?.inventoryCounts?.slice(0, 3)).toEqual(
      option ? [3, 10, 10] : [2, 7, 9],
    );
  }
});

const ATTACKS = [
  ["noMagic", "birchStaff", "You can't use magic in this duel."],
  ["noRanged", "birchBow", "You can't use ranged attacks in this duel."],
  [
    "noRanged",
    "copperThrowingKnife",
    "You can't use ranged attacks in this duel.",
  ],
] as const;

test.each(ATTACKS)(
  "%s stops an attack with a %s and spends nothing",
  (option, weapon, line) => {
    for (const rule of [option, undefined]) {
      const sim = duel(
        rule,
        {
          weapon,
          weaponCount: 5,
          ammo: "copperArrow",
          ammoCount: 5,
          combatSpell: "airDart",
        },
        [
          ["airRune", 5],
          ["focusRune", 5],
        ],
      );
      const before = sim.saveOf("a")!;
      sim.queueAttackPlayer("a", "b");
      for (let i = 0; i < 5; i++) sim.tick();
      const swings = sim.events.filter(
        (event) => event.type === "playerSwing" && event.player === "a",
      );
      if (rule) {
        expect(told(sim)).toEqual([line]);
        expect(swings).toHaveLength(0);
        expect(sim.state.players.get("a")).toMatchObject({
          action: "",
          target: "",
        });
        expect(sim.saveOf("a")).toMatchObject({
          ammoCount: before.ammoCount,
          weaponCount: before.weaponCount,
          inventoryCounts: before.inventoryCounts,
        });
      } else {
        expect(told(sim)).toEqual([]);
        expect(swings.length).toBeGreaterThan(0);
      }
    }
  },
);

test("switching from melee to a bow mid-duel ends the attack before the next shot", () => {
  const sim = duel(
    "noRanged",
    { weapon: "copperSword", ammo: "copperArrow", ammoCount: 5 },
    [["birchBow", 1]],
  );
  sim.queueAttackPlayer("a", "b");
  sim.tick();
  expect(sim.events).toContainEqual(
    expect.objectContaining({ type: "playerSwing", player: "a" }),
  );
  sim.equip("a", 0);
  sim.events.length = 0;
  for (let i = 0; i < 12; i++) sim.tick();
  expect(told(sim)).toEqual(["You can't use ranged attacks in this duel."]);
  expect(
    sim.events.filter(
      (event) => event.type === "playerSwing" && event.player === "a",
    ),
  ).toEqual([]);
  expect(sim.state.players.get("a")).toMatchObject({ action: "", target: "" });
  expect(sim.saveOf("a")?.ammoCount).toBe(5);
});
