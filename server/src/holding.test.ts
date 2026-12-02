import {
  EMPTY_SLOT,
  HELD_LINE,
  INVENTORY_SLOTS,
  MAGE_HOLD_TICKS,
  parseRegion,
  type WorldEvent,
} from "@runic/shared";
import { describe, expect, test } from "vitest";
import { newSave } from "./playerSave.ts";
import type { PlayerSave } from "./saves.ts";
import { Simulation } from "./simulation.ts";

const HIT = 0;
const MISS = 0.99;

// The player starts on the respawn tile (2,1), three tiles west of a Skeleton Mage at (5,1),
// close enough for it to notice them at once. Its first shot lands on tick 5.
const OPEN = ["TTTTTTTTTT", "T.R..Z...T", "T........T", "TTTTTTTTTT"];
const FIRST_SHOT_TICK = 5;

/** A player "a" against Skeleton Mages, with every roll `roll` until the test changes it. */
function held(fields: Partial<PlayerSave> = {}, rows = OPEN) {
  let roll = HIT;
  const sim = new Simulation(parseRegion(rows.join("\n")), () => roll);
  sim.addPlayer("a", {
    ...newSave({ x: 2, y: 1 }),
    health: 5000,
    hitpointsXp: 400_000,
    ...fields,
  });
  return {
    sim,
    player: sim.state.players.get("a")!,
    setRoll: (value: number) => {
      roll = value;
    },
  };
}

/** Ticks the simulation, and returns each event with the tick it came on. */
function run(sim: Simulation, ticks: number) {
  const seen: (WorldEvent & { tick: number })[] = [];
  for (let i = 0; i < ticks; i++) {
    sim.tick();
    for (const event of sim.events.splice(0))
      seen.push({ ...event, tick: sim.state.tick });
  }
  return seen;
}

const toldHeld = (events: ReturnType<typeof run>) =>
  events.filter((e) => e.type === "told" && e.line === HELD_LINE);

/** Each hold on player "a": the tick it landed and how long it runs. */
const holds = (events: ReturnType<typeof run>) =>
  events.flatMap((e) =>
    e.type === "held" && e.player === "a"
      ? [{ tick: e.tick, ticks: e.ticks }]
      : [],
  );

const FIRST_HOLD = { tick: FIRST_SHOT_TICK, ticks: MAGE_HOLD_TICKS };

/** A bag holding these items in its first slots, one of each. */
const bag = (...items: string[]) => ({
  inventory: [
    ...items,
    ...Array<string>(INVENTORY_SLOTS - items.length).fill(EMPTY_SLOT),
  ],
  inventoryCounts: [
    ...items.map(() => 1),
    ...Array<number>(INVENTORY_SLOTS - items.length).fill(0),
  ],
});

/**
 * Clicks a walk south on each of the next `ticks` ticks, each refused with the held line, then
 * once more on the tick after, which steps.
 */
function expectHeldFor(sim: Simulation, ticks: number) {
  const player = sim.state.players.get("a")!;
  const from = { x: player.x, y: player.y };
  for (let i = 0; i < ticks; i++) {
    sim.queueWalk("a", { x: from.x, y: from.y + 1 });
    expect(toldHeld(run(sim, 1))).toHaveLength(1);
    expect(player).toMatchObject({ ...from, action: "" });
  }
  expectFree(sim);
}

/** Clicks a walk south, which steps on the next tick with no held line. */
function expectFree(sim: Simulation) {
  const player = sim.state.players.get("a")!;
  const to = { x: player.x, y: player.y + 1 };
  sim.queueWalk("a", to);
  expect(toldHeld(run(sim, 1))).toEqual([]);
  expect(player).toMatchObject(to);
}

describe("a Skeleton Mage's hold", () => {
  test("a landed hit holds the player for 6 ticks", () => {
    const { sim, setRoll } = held();
    const events = run(sim, FIRST_SHOT_TICK);
    const shots = events.filter((e) => e.type === "enemySwing");
    expect(shots).toMatchObject([{ tick: FIRST_SHOT_TICK, blocked: false }]);
    expect(shots[0]!.damage).toBeGreaterThan(0);
    expect(MAGE_HOLD_TICKS).toBe(6);
    expect(holds(events)).toEqual([FIRST_HOLD]);
    setRoll(MISS);
    expectHeldFor(sim, MAGE_HOLD_TICKS);
  });

  test("a blocked hit does not hold", () => {
    const { sim, setRoll } = held({ shield: "copperShield" });
    const events = run(sim, FIRST_SHOT_TICK);
    expect(events.filter((e) => e.type === "enemySwing")).toMatchObject([
      { blocked: true, damage: 0 },
    ]);
    expect(holds(events)).toEqual([]);
    setRoll(MISS);
    expectFree(sim);
  });

  test("a missed shot does not hold", () => {
    const { sim, setRoll } = held();
    setRoll(MISS);
    expect(holds(run(sim, FIRST_SHOT_TICK))).toEqual([]);
    expectFree(sim);
  });

  test("a second hold restarts the timer from its own hit", () => {
    const { sim, setRoll } = held();
    const events = run(sim, FIRST_SHOT_TICK + 8);
    expect(holds(events)).toEqual([
      FIRST_HOLD,
      { tick: FIRST_SHOT_TICK + 8, ticks: MAGE_HOLD_TICKS },
    ]);
    setRoll(MISS);
    expectHeldFor(sim, MAGE_HOLD_TICKS);
  });

  test("two holds on one tick never stack", () => {
    // Mage "1" at (4,2) answers the first arrow; Mage "0" at (5,1) answers the arrow on
    // tick 9, so both first cast on tick 13.
    const { sim, setRoll } = held(
      {
        weapon: "birchBow",
        weaponCount: 1,
        ammo: "copperArrow",
        ammoCount: 50,
      },
      ["TTTTTTTTTT", "T.R..Z...T", "T...Z....T", "T........T", "TTTTTTTTTT"],
    );
    sim.queueTarget("a", "1");
    const events = run(sim, 7);
    sim.queueTarget("a", "0");
    events.push(...run(sim, 6));
    const second = { tick: 13, ticks: MAGE_HOLD_TICKS };
    expect(holds(events)).toEqual([FIRST_HOLD, second, second]);
    setRoll(MISS);
    expectHeldFor(sim, MAGE_HOLD_TICKS);
  });

  test("an elite Mage holds the same", () => {
    const { sim, setRoll } = held();
    sim.state.enemies.get("0")!.elite = true;
    expect(holds(run(sim, FIRST_SHOT_TICK))).toEqual([FIRST_HOLD]);
    setRoll(MISS);
    expectHeldFor(sim, MAGE_HOLD_TICKS);
  });

  test("no other enemy holds", () => {
    const { sim, setRoll } = held({}, ["TTTTTT", "T.RK.T", "T....T", "TTTTTT"]);
    const events = run(sim, 10);
    expect(events.some((e) => e.type === "enemySwing" && e.damage > 0)).toBe(
      true,
    );
    expect(holds(events)).toEqual([]);
    setRoll(MISS);
    expectFree(sim);
  });

  test("the hold ends early on death", () => {
    const { sim, setRoll } = held({ health: 50, hitpointsXp: 4050 });
    const events = run(sim, FIRST_SHOT_TICK);
    expect(events.filter((e) => e.type === "playerDied")).toMatchObject([
      { tick: FIRST_SHOT_TICK },
    ]);
    setRoll(MISS);
    // Back on the respawn tile on tick 10, still inside the 6 ticks the hold would have run.
    expect(run(sim, 5).some((e) => e.type === "playerRespawned")).toBe(true);
    expectFree(sim);
  });
});

describe("what a held player can still do", () => {
  test("an attack that needs a step is refused with the line, and the player stays put", () => {
    const { sim, player, setRoll } = held();
    expect(holds(run(sim, FIRST_SHOT_TICK))).toEqual([FIRST_HOLD]);
    setRoll(MISS);
    sim.queueTarget("a", "0");
    expect(toldHeld(run(sim, 1))).toHaveLength(1);
    expect(player).toMatchObject({ x: 2, y: 1, action: "", target: "" });
  });

  test("one walk click while held is refused once, and the walk does not resume after the hold", () => {
    const { sim, player, setRoll } = held();
    expect(holds(run(sim, FIRST_SHOT_TICK))).toEqual([FIRST_HOLD]);
    setRoll(MISS);
    sim.queueWalk("a", { x: 2, y: 2 });
    // Through tick 12, the first free one, before the Mage's next cast on tick 13.
    expect(toldHeld(run(sim, MAGE_HOLD_TICKS + 1))).toHaveLength(1);
    expect(player).toMatchObject({ x: 2, y: 1, action: "" });
  });

  test("an idle melee fighter out of reach starts to fight back, and that first step is refused with the line", () => {
    const { sim, player, setRoll } = held();
    const events = run(sim, FIRST_SHOT_TICK);
    expect(holds(events)).toEqual([FIRST_HOLD]);
    setRoll(MISS);
    const next = run(sim, 1);
    expect(toldHeld(next)).toEqual([
      expect.objectContaining({ tick: FIRST_SHOT_TICK + 1 }),
    ]);
    expect(player).toMatchObject({ x: 2, y: 1, action: "", target: "" });
  });

  test("a gathering walk is refused with the line too", () => {
    const { sim, player, setRoll } = held({}, [
      "TTTTTTTTTT",
      "T.R..Z...T",
      "T.......bT",
      "TTTTTTTTTT",
    ]);
    run(sim, FIRST_SHOT_TICK);
    setRoll(MISS);
    sim.queueGather("a", "herblaw", "8,2");
    expect(toldHeld(run(sim, 1))).toHaveLength(1);
    expect(player).toMatchObject({ x: 2, y: 1, action: "" });
  });

  test("a sword still swings at a Mage in reach", () => {
    const { sim, setRoll } = held({ weapon: "copperSword", weaponCount: 1 }, [
      "TTTTTT",
      "T.RZ.T",
      "TTTTTT",
    ]);
    sim.queueTarget("a", "0");
    const before = run(sim, FIRST_SHOT_TICK);
    expect(before.some((e) => e.type === "enemySwing" && e.damage > 0)).toBe(
      true,
    );
    setRoll(MISS);
    const during = run(sim, MAGE_HOLD_TICKS);
    expect(during.some((e) => e.type === "playerSwing")).toBe(true);
    expect(toldHeld(during)).toEqual([]);
  });

  test("a staff still casts at a Mage in reach", () => {
    const { sim, player, setRoll } = held({
      weapon: "birchStaff",
      weaponCount: 1,
      combatSpell: "airDart",
      inventory: ["airRune", "focusRune", ...bag().inventory.slice(2)],
      inventoryCounts: [10, 10, ...bag().inventoryCounts.slice(2)],
    });
    expect(holds(run(sim, FIRST_SHOT_TICK))).toEqual([FIRST_HOLD]);
    setRoll(MISS);
    sim.queueTarget("a", "0");
    const during = run(sim, MAGE_HOLD_TICKS);
    expect(during.some((e) => e.type === "playerSwing")).toBe(true);
    expect(toldHeld(during)).toEqual([]);
    expect(player).toMatchObject({ x: 2, y: 1, action: "fighting" });
  });

  test("a held archer fights back with a shot on tick 9 without stepping", () => {
    const { sim, player, setRoll } = held({
      weapon: "birchBow",
      weaponCount: 1,
      ammo: "copperArrow",
      ammoCount: 2,
    });
    expect(holds(run(sim, FIRST_SHOT_TICK))).toEqual([FIRST_HOLD]);
    expect(player).toMatchObject({
      x: 2,
      y: 1,
      action: "fighting",
      target: "0",
    });

    setRoll(MISS);
    const events = run(sim, MAGE_HOLD_TICKS);
    expect(events.filter((e) => e.type === "playerSwing")).toEqual([
      {
        type: "playerSwing",
        player: "a",
        enemy: "0",
        damage: 0,
        critical: false,
        tick: 9,
      },
    ]);
    expect(toldHeld(events)).toEqual([]);
    expect(player).toMatchObject({
      x: 2,
      y: 1,
      action: "fighting",
      target: "0",
    });
    expect(player.equipment.ammoCount).toBe(1);
  });

  test("eating still works", () => {
    const { sim, player, setRoll } = held(bag("berry"));
    expect(holds(run(sim, FIRST_SHOT_TICK))).toEqual([FIRST_HOLD]);
    setRoll(MISS);
    sim.queueEat("a", 0);
    const events = run(sim, 1);
    expect(events.some((e) => e.type === "eaten")).toBe(true);
    expect(player.inventory[0]).toBe(EMPTY_SLOT);
  });
});
