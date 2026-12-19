import {
  combatLevel,
  INVENTORY_SLOTS,
  MAX_XP,
  parseRegion,
  xpForLevel,
  type WildernessBand,
  type WorldEvent,
} from "@runic/shared";
import { expect, test } from "vitest";
import { newSave } from "./playerSave.ts";
import type { PlayerSave } from "./saves.ts";
import { Simulation } from "./simulation.ts";

/** Columns 0-1 are outside the Wilderness, 2-6 the shallow band and 7-11 the deep band. */
const bandAt = (x: number): WildernessBand | undefined =>
  x < 2 ? undefined : x < 7 ? "shallow" : "deep";

/** A two-row strip across the Wilderness border and both bands. */
function strip() {
  const tiles = parseRegion("R" + ".".repeat(11) + "\n" + ".".repeat(12));
  tiles.forEach((row) =>
    row.forEach((tile, x) => {
      const wilderness = bandAt(x);
      if (wilderness) row[x] = { ...tile, wilderness };
    }),
  );
  return tiles;
}

/** Melee skills that give exactly `level` on top of the other fields of a new save. */
function meleeForLevel(level: number, base: Partial<PlayerSave> = {}) {
  for (let attack = 1; attack <= 99; attack++)
    for (let strength = attack; strength <= 99; strength++) {
      const skills = {
        ...newSave({ x: 0, y: 0 }),
        ...base,
        attackXp: xpForLevel(attack),
        strengthXp: xpForLevel(strength),
      };
      if (combatLevel(skills) === level)
        return { attackXp: skills.attackXp, strengthXp: skills.strengthXp };
    }
  throw new Error(`no melee skills give combat level ${level}`);
}

/** A sturdy fighter at `x` on the top row, with plenty of health. */
const fighter = (x: number, fields: Partial<PlayerSave> = {}): PlayerSave => ({
  ...newSave({ x, y: 0 }),
  hitpointsXp: MAX_XP,
  health: 9900,
  ...fields,
});

/** Attacker "a" and target "b" on the strip, each made from `fighter`, with every roll `roll`. */
function duo(
  attacker: PlayerSave,
  target: PlayerSave,
  roll: number | (() => number) = 0.3,
) {
  const random = typeof roll === "number" ? () => roll : roll;
  const sim = new Simulation(strip(), random);
  sim.addPlayer("a", attacker, "Ada");
  sim.addPlayer("b", target, "Bo");
  return sim;
}

/** Ticks the simulation, and returns each event it sent. */
function run(sim: Simulation, ticks: number) {
  const seen: WorldEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    sim.tick();
    seen.push(...sim.events.splice(0));
  }
  return seen;
}

/** The swings, shots and casts any player aimed at the player `target`. */
const swingsAt = (events: WorldEvent[], target: string) =>
  events.flatMap((event) =>
    event.type === "playerSwing" &&
    "targetPlayer" in event &&
    event.targetPlayer === target
      ? [event]
      : [],
  );

const toldA = (events: WorldEvent[]) =>
  events.flatMap((event) =>
    event.type === "told" && event.player === "a" ? [event.line] : [],
  );

const MAXED_MELEE = { attackXp: MAX_XP, strengthXp: MAX_XP };

test("an attack inside the gap in the shallow band swings at the player and lands", () => {
  const sim = duo(fighter(4, MAXED_MELEE), fighter(5, MAXED_MELEE));
  sim.queueAttackPlayer("a", "b");
  const events = run(sim, 2);
  const [swing] = swingsAt(events, "b");
  expect(swing).toMatchObject({
    type: "playerSwing",
    player: "a",
    targetPlayer: "b",
    blocked: false,
  });
  expect(swing!.damage).toBeGreaterThan(0);
  expect(sim.state.players.get("b")!.health).toBe(9900 - swing!.damage);
  expect(sim.state.players.get("a")!.target).toBe("b");
});

test("the attacker walks into reach before the first swing", () => {
  const sim = duo(fighter(2, MAXED_MELEE), fighter(6, MAXED_MELEE));
  sim.queueAttackPlayer("a", "b");
  const events = run(sim, 6);
  expect(swingsAt(events, "b").length).toBeGreaterThan(0);
  expect(sim.state.players.get("a")!.x).toBe(5);
});

test("an attack outside the gap is refused with the gap and the limit, and nobody is hit", () => {
  const sim = duo(
    fighter(4, meleeForLevel(60, { hitpointsXp: MAX_XP })),
    fighter(5, meleeForLevel(51, { hitpointsXp: MAX_XP })),
  );
  sim.queueAttackPlayer("a", "b");
  const events = run(sim, 4);
  expect(toldA(events)).toEqual([
    "Your combat level differs from theirs by 9; the limit here is 8.",
  ]);
  expect(swingsAt(events, "b")).toEqual([]);
  expect(sim.state.players.get("a")!.action).toBe("");
});

test("an attack on a player outside the Wilderness is refused", () => {
  const sim = duo(fighter(1, MAXED_MELEE), fighter(2, MAXED_MELEE));
  sim.queueAttackPlayer("a", "b");
  const events = run(sim, 4);
  expect(toldA(events)).toEqual(["You can't attack here."]);
  expect(swingsAt(events, "b")).toEqual([]);
});

test("an attack from outside the Wilderness is refused", () => {
  const sim = duo(fighter(1, MAXED_MELEE), fighter(2, MAXED_MELEE));
  sim.queueAttackPlayer("b", "a");
  run(sim, 4);
  expect(sim.state.players.get("a")!.health).toBe(9900);
});

test("both in the deep band may fight 15 levels apart", () => {
  const sim = duo(
    fighter(8, meleeForLevel(60, { hitpointsXp: MAX_XP })),
    fighter(9, meleeForLevel(45, { hitpointsXp: MAX_XP })),
  );
  sim.queueAttackPlayer("a", "b");
  const events = run(sim, 2);
  expect(toldA(events)).toEqual([]);
  expect(swingsAt(events, "b").length).toBe(1);
});

test("one in the deep band and one in the shallow band may fight 8 levels apart but not 9", () => {
  const eight = duo(
    fighter(7, meleeForLevel(60, { hitpointsXp: MAX_XP })),
    fighter(6, meleeForLevel(52, { hitpointsXp: MAX_XP })),
  );
  eight.queueAttackPlayer("a", "b");
  expect(swingsAt(run(eight, 2), "b").length).toBe(1);

  const nine = duo(
    fighter(7, meleeForLevel(60, { hitpointsXp: MAX_XP })),
    fighter(6, meleeForLevel(51, { hitpointsXp: MAX_XP })),
  );
  nine.queueAttackPlayer("a", "b");
  const events = run(nine, 2);
  expect(toldA(events)).toEqual([
    "Your combat level differs from theirs by 9; the limit here is 8.",
  ]);
  expect(swingsAt(events, "b")).toEqual([]);
});

test("a target who leaves the Wilderness takes no more hits, and the attacker is told why", () => {
  const sim = duo(fighter(3, MAXED_MELEE), fighter(2, MAXED_MELEE));
  sim.queueAttackPlayer("a", "b");
  run(sim, 1);
  sim.queueWalk("b", { x: 0, y: 1 });
  const events = run(sim, 8);
  expect(toldA(events)).toContain("You can't attack here.");
  expect(sim.state.players.get("a")!.action).toBe("");
});

test("attacking yourself does nothing", () => {
  const sim = duo(fighter(4, MAXED_MELEE), fighter(5, MAXED_MELEE));
  sim.queueAttackPlayer("a", "a");
  const events = run(sim, 2);
  expect(events.filter((event) => event.type === "playerSwing")).toEqual([]);
  expect(sim.state.players.get("a")!.action).toBe("");
});

test("a dead player can't attack", () => {
  const sim = duo(fighter(4, MAXED_MELEE), fighter(5, MAXED_MELEE));
  sim.state.players.get("a")!.dead = true;
  sim.queueAttackPlayer("a", "b");
  const events = run(sim, 2);
  expect(swingsAt(events, "b")).toEqual([]);
});

test("a PvP hit locks both players", () => {
  const sim = duo(fighter(4, MAXED_MELEE), fighter(5, MAXED_MELEE));
  sim.queueAttackPlayer("a", "b");
  run(sim, 2);
  expect(sim.lockRunning("a")).toBe(true);
  expect(sim.lockRunning("b")).toBe(true);
});

test("the attacker gets the same experience as against an enemy, and the target gets Defense experience", () => {
  const mid = { attackXp: xpForLevel(50), strengthXp: xpForLevel(50) };
  const sim = duo(
    fighter(4, { ...mid, hitpointsXp: xpForLevel(50) }),
    fighter(5, { ...mid, hitpointsXp: xpForLevel(50) }),
  );
  sim.queueAttackPlayer("a", "b");
  const [swing] = swingsAt(run(sim, 2), "b");
  // A 0.3 roll lands 100 + floor(0.3 × 301) at Strength 50, whose max is 400: 190 damage.
  expect(swing!.damage).toBe(190);
  const attacker = sim.state.players.get("a")!.skills;
  // 6 per 100 damage, rounded once: 11, split by the Balanced stance, and 11 more to Hitpoints.
  expect(attacker.attackXp + attacker.strengthXp - 2 * xpForLevel(50)).toBe(11);
  expect(attacker.hitpointsXp - xpForLevel(50)).toBe(11);
  // 6 for the swing plus 4 per 100 damage taken: 6 + 7.6, rounded.
  expect(sim.state.players.get("b")!.skills.defenseXp).toBe(14);
});

/** The first swing maxed-melee "a" takes at "b", both with `sharedFields`, and "b" with `targetFields` on top, with every roll `roll`. */
function firstHit(
  targetFields: Partial<PlayerSave>,
  roll = 0.3,
  sharedFields: Partial<PlayerSave> = {},
) {
  const sim = duo(
    fighter(4, { ...MAXED_MELEE, ...sharedFields }),
    fighter(5, { ...MAXED_MELEE, ...sharedFields, ...targetFields }),
    roll,
  );
  sim.queueAttackPlayer("a", "b");
  const swing = swingsAt(run(sim, 2), "b")[0]!;
  return { swing, sim };
}

test("armour lowers a player's hit but never to 0", () => {
  const bare = firstHit({}).swing.damage;
  const armoured = firstHit({ body: "copperChestplate" }).swing.damage;
  expect(bare).toBeGreaterThan(0);
  expect(armoured).toBeGreaterThan(0);
  expect(armoured).toBeLessThan(bare);
});

test("a shield can block a player's hit, for Blocking experience", () => {
  const { swing, sim } = firstHit({ shield: "duskiteShield" });
  expect(swing).toMatchObject({ damage: 0, blocked: true });
  expect(sim.state.players.get("b")!.health).toBe(9900);
  expect(sim.state.players.get("b")!.skills.blockingXp).toBeGreaterThan(0);
});

test("Avoidance lowers a player's chance to land", () => {
  // Both sides have the same Defense so their combat levels match; only the target's counts.
  expect(firstHit({}, 0.7).swing.damage).toBeGreaterThan(0);
  expect(firstHit({}, 0.7, { defenseXp: MAX_XP }).swing.damage).toBe(0);
});

test("a ward against the attacker's style halves a player's hit", () => {
  const prayer = { prayerXp: xpForLevel(99), prayerPoints: 990 };
  const bare = firstHit({}, 0.3, prayer);
  const sim = duo(
    fighter(4, { ...MAXED_MELEE, ...prayer }),
    fighter(5, { ...MAXED_MELEE, ...prayer }),
  );
  sim.togglePrayer("b", "wardOfSteel");
  sim.queueAttackPlayer("a", "b");
  const warded = swingsAt(run(sim, 2), "b")[0]!;
  expect(warded.damage).toBe(Math.ceil(bare.swing.damage / 2));
});

test("a kill is the ordinary death: everything but the Toolbelt drops under the dead player's name", () => {
  const inventory = Array<string>(INVENTORY_SLOTS).fill("");
  inventory[0] = "copperSword";
  const sim = duo(
    fighter(4, MAXED_MELEE),
    fighter(5, {
      ...MAXED_MELEE,
      health: 100,
      inventory,
      head: "copperHelmet",
      tools: ["pickaxe"],
    }),
  );
  sim.queueAttackPlayer("a", "b");
  const events = run(sim, 2);
  const target = sim.state.players.get("b")!;
  expect(events).toContainEqual({ type: "playerDied", player: "b" });
  expect(target.dead).toBe(true);
  expect([...target.tools]).toEqual(["pickaxe"]);
  const dropped = [...sim.state.groundItems.values()].map(
    ({ item, owner }) => ({ item, owner }),
  );
  expect(dropped).toEqual(
    expect.arrayContaining([
      { item: "copperSword", owner: "Bo" },
      { item: "copperHelmet", owner: "Bo" },
    ]),
  );
  run(sim, 2);
  expect(sim.state.players.get("a")!.action).toBe("");
});

test("a combat spell's damage lands on a player, and its burn doesn't", () => {
  const inventory = Array<string>(INVENTORY_SLOTS).fill("");
  const counts = Array<number>(INVENTORY_SLOTS).fill(0);
  for (const [slot, rune] of ["fireRune", "airRune", "focusRune"].entries()) {
    inventory[slot] = rune;
    counts[slot] = 100;
  }
  const sim = duo(
    fighter(4, {
      magicXp: MAX_XP,
      weapon: "birchStaff",
      combatSpell: "fireDart",
      inventory,
      inventoryCounts: counts,
    }),
    fighter(6, { magicXp: MAX_XP }),
  );
  sim.queueAttackPlayer("a", "b");
  const [cast] = swingsAt(run(sim, 2), "b");
  expect(cast!.damage).toBeGreaterThan(0);
  expect(sim.state.players.get("b")!.health).toBe(9900 - cast!.damage);
  sim.queueWalk("a", { x: 4, y: 0 });
  const after = run(sim, 8);
  expect(after.filter((event) => event.type === "burnHit")).toEqual([]);
  expect(sim.state.players.get("b")!.health).toBe(9900 - cast!.damage);
});

test("a player crossing an obstacle can't be hit by a player, as by an enemy", () => {
  const tiles = strip();
  tiles[1]![5] = { ...tiles[1]![5]!, obstacle: "balanceBeam" };
  const inventory = Array<string>(INVENTORY_SLOTS).fill("");
  const counts = Array<number>(INVENTORY_SLOTS).fill(0);
  const sim = new Simulation(tiles, () => 0.3);
  sim.addPlayer(
    "a",
    fighter(4, {
      rangedXp: MAX_XP,
      weapon: "birchBow",
      ammo: "copperArrow",
      ammoCount: 50,
      inventory,
      inventoryCounts: counts,
    }),
  );
  sim.addPlayer("b", fighter(5, { y: 1, rangedXp: MAX_XP }));
  sim.queueCross("b", "balanceBeam");
  sim.tick();
  expect(sim.isBusy("b")).toBe(true);
  sim.queueAttackPlayer("a", "b");
  let landed = 0;
  for (let tick = 0; tick < 12; tick++) {
    sim.tick();
    const swings = swingsAt(sim.events.splice(0), "b");
    if (sim.isBusy("b")) expect(swings).toEqual([]);
    else landed += swings.length;
  }
  expect(landed).toBeGreaterThan(0);
});

test("a target who leaves before the attack order applies ends it quietly", () => {
  const sim = duo(fighter(4, MAXED_MELEE), fighter(5, MAXED_MELEE));
  sim.queueAttackPlayer("a", "b");
  sim.removePlayer("b");
  expect(() => run(sim, 2)).not.toThrow();
  expect(sim.state.players.get("a")!.action).toBe("");
});

test("a kill ends every attack aimed at the dead player on the killing tick", () => {
  const sim = duo(
    fighter(4, MAXED_MELEE),
    fighter(5, { ...MAXED_MELEE, health: 100 }),
  );
  sim.addPlayer("c", fighter(6, MAXED_MELEE), "Cy");
  sim.queueAttackPlayer("a", "b");
  sim.queueAttackPlayer("c", "b");
  let killed = false;
  for (let tick = 0; tick < 4 && !killed; tick++) {
    sim.tick();
    killed = sim.events
      .splice(0)
      .some((event) => event.type === "playerDied" && event.player === "b");
  }
  expect(killed).toBe(true);
  for (const id of ["a", "c"])
    expect(sim.state.players.get(id)).toMatchObject({
      action: "",
      target: "",
    });
});

test("an enemy's killing blow also ends a player's attack on the dead player at once", () => {
  const tiles = strip();
  tiles[0]![11] = { ...tiles[0]![11]!, enemy: "outlaw" };
  const sim = new Simulation(tiles, () => 0.3);
  sim.addPlayer("a", fighter(2, MAXED_MELEE), "Ada");
  sim.addPlayer("b", fighter(10, { ...MAXED_MELEE, health: 100 }), "Bo");
  sim.queueAttackPlayer("a", "b");
  let killed = false;
  for (let tick = 0; tick < 20 && !killed; tick++) {
    sim.tick();
    killed = sim.events
      .splice(0)
      .some((event) => event.type === "playerDied" && event.player === "b");
  }
  expect(killed).toBe(true);
  expect(sim.state.players.get("a")).toMatchObject({ action: "", target: "" });
});

test("the Wilderness rule is told before a weapon that can't attack", () => {
  const sim = duo(
    fighter(1, { ...MAXED_MELEE, weapon: "birchBow" }),
    fighter(2, MAXED_MELEE),
  );
  sim.queueAttackPlayer("a", "b");
  expect(toldA(run(sim, 2))).toEqual(["You can't attack here."]);
});
