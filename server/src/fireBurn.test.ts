import { parseRegion, xpForLevel, type CombatSpell } from "@runic/shared";
import { expect, test } from "vitest";
import { Simulation } from "./simulation.ts";

function addMage(s: Simulation, id: string, spell: CombatSpell) {
  s.addPlayer(
    id,
    {
      x: 1,
      y: 1,
      defenseXp: 0,
      herblawXp: 0,
      hitpointsXp: xpForLevel(50),
      health: 5000,
      magicXp: xpForLevel(35),
      weapon: "birchStaff",
      weaponCount: 1,
      combatSpell: spell,
      inventory: ["airRune", "fireRune", "focusRune", "furyRune"],
      inventoryCounts: [2, 3, 1, 1],
    },
    id,
  );
}

function fight(spell: CombatSpell, roll = () => 0.42, kind = "X") {
  const s = new Simulation(
    parseRegion(`TTTTTTTTTT\nTR.${kind}.....T\nTTTTTTTTTT`),
    roll,
  );
  const enemy = s.state.enemies.get("0")!;
  enemy.health = 2000;
  addMage(s, "mage", spell);
  s.queueTarget("mage", "0");
  return { s, enemy, player: s.state.players.get("mage")! };
}

function tick(s: Simulation) {
  s.events.length = 0;
  s.tick();
  return s.events.filter((event) => event.type === "burnHit");
}

test.each([
  ["fireDart", 484, 48],
  ["fireSurge", 634, 127],
] as const)(
  "%s burns for its share on ticks 2, 4 and 6",
  (spell, cast, burn) => {
    let roll = 0.42;
    const { s, enemy } = fight(spell, () => roll);
    expect(tick(s)).toEqual([]);
    expect(enemy.health).toBe(2000 - cast);
    expect(enemy).toMatchObject({ fire: true });
    roll = 0.99;
    for (let elapsed = 1; elapsed <= 7; elapsed++) {
      const hits = tick(s);
      expect(hits).toEqual(
        elapsed % 2 === 0
          ? [{ type: "burnHit", enemy: "0", player: "mage", damage: burn }]
          : [],
      );
      expect(enemy).toMatchObject({ fire: elapsed < 6 });
    }
    expect(enemy.health).toBe(2000 - cast - 3 * burn);
  },
);

test("a missed fire cast spends its runes and never burns", () => {
  const { s, enemy } = fight("fireDart", () => 0.99);
  tick(s);
  expect(s.events).toContainEqual(
    expect.objectContaining({ type: "playerSwing", damage: 0 }),
  );
  for (let elapsed = 0; elapsed < 6; elapsed++) expect(tick(s)).toEqual([]);
  expect(enemy).toMatchObject({ fire: false, health: 2000 });
});

test("a burn uses the critical cast's damage but its own hits never crit", () => {
  let crit = true;
  let castRoll = 0;
  const { s, enemy } = fight("fireDart", () =>
    crit && ++castRoll === 3 ? 0 : 0.42,
  );
  tick(s);
  expect(s.events).toContainEqual(
    expect.objectContaining({
      type: "playerSwing",
      damage: 726,
      critical: true,
    }),
  );
  crit = false;
  tick(s);
  expect(tick(s)).toEqual([
    { type: "burnHit", enemy: "0", player: "mage", damage: 73 },
  ]);
  expect(enemy.health).toBe(1201);
});

test("a lethal burn pays only for remaining health and awards the caster loot", () => {
  const { s, enemy, player } = fight("fireDart");
  enemy.health = 497;
  tick(s);
  const { magicXp, hitpointsXp } = player.skills;
  expect(enemy.health).toBe(13);
  tick(s);
  expect(tick(s)).toEqual([
    { type: "burnHit", enemy: "0", player: "mage", damage: 13 },
  ]);
  expect(player.skills.magicXp - magicXp).toBe(1);
  expect(player.skills.hitpointsXp - hitpointsXp).toBe(1);
  expect(enemy).toMatchObject({ health: 0, state: "dead", fire: false });
  expect(s.events).toContainEqual({ type: "enemyDied", enemy: "0" });
  expect(s.events).toContainEqual(
    expect.objectContaining({
      type: "told",
      player: "mage",
      items: ["tarnHide"],
    }),
  );
  for (let elapsed = 0; elapsed < 6; elapsed++) expect(tick(s)).toEqual([]);
});

test.each([
  ["fireDart", "fireSurge", 127],
  ["fireSurge", "fireDart", 97],
] as const)(
  "replacing %s with %s restarts the burn at the stronger share",
  (first, second, damage) => {
    const { s, enemy, player } = fight(first);
    tick(s);
    const firstXp = player.skills.magicXp;
    addMage(s, "second", second);
    const other = s.state.players.get("second")!;
    s.queueTarget("second", "0");
    expect(tick(s)).toEqual([]);
    const { magicXp, hitpointsXp } = other.skills;
    for (let elapsed = 1; elapsed <= 6; elapsed++) {
      expect(tick(s)).toEqual(
        elapsed % 2 === 0
          ? [{ type: "burnHit", enemy: "0", player: "second", damage }]
          : [],
      );
    }
    expect(enemy.fire).toBe(false);
    expect(player.skills.magicXp).toBe(firstXp);
    const earned = damage === 127 ? 24 : 18;
    expect(other.skills.magicXp - magicXp).toBe(earned);
    expect(other.skills.hitpointsXp - hitpointsXp).toBe(earned);
  },
);

test("a Bristleback that returns home recovers and loses its remaining burn", () => {
  const { s, enemy } = fight("fireDart", () => 0.42, "P");
  tick(s);
  expect(enemy).toMatchObject({ x: 2, fire: true });
  s.queueWalk("mage", { x: 8, y: 1 });
  for (let elapsed = 0; elapsed < 5; elapsed++) tick(s);
  expect(enemy).toMatchObject({
    x: 3,
    health: 1400,
    state: "idle",
    fire: false,
  });
  expect(tick(s)).toEqual([]);
});
