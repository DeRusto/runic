import { parseRegion, xpForLevel, type WorldEvent } from "@runic/shared";
import { describe, expect, test } from "vitest";
import { newSave } from "./playerSave.ts";
import { Simulation } from "./simulation.ts";

// Every roll is 0: every swing lands for the lowest hit, 100, and nothing is blocked.
const HIT = 0;

// The player stands on (1,1), next to the enemy's home at (2,1): Thornling, Skeleton, Skeleton Mage.
const beside = (enemy: "I" | "K" | "Z") => [
  "TTTTTTT",
  `TR${enemy}...T`,
  "T.....T",
  "TTTTTTT",
];

/** Player "a" at Prayer 99 with a full pool, beside `enemy`, fighting it with these prayers on. */
function fightWith(enemy: "I" | "K" | "Z", ...prayers: string[]) {
  const s = new Simulation(parseRegion(beside(enemy).join("\n")), () => HIT);
  s.addPlayer("a", {
    ...newSave({ x: 1, y: 1 }),
    health: 5000,
    hitpointsXp: 400_000,
    prayerXp: xpForLevel(99),
    prayerPoints: 990,
  });
  for (const prayer of prayers) s.togglePrayer("a", prayer);
  s.queueTarget("a", "0");
  return s;
}

/** Ticks the simulation, and returns each event it sent. */
function run(s: Simulation, ticks: number) {
  const seen: WorldEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    s.tick();
    seen.push(...s.events.splice(0));
  }
  return seen;
}

/** The enemy's first swing at player "a" among `events`. */
function firstSwingIn(events: WorldEvent[]) {
  const swing = events.find((e) => e.type === "enemySwing" && e.player === "a");
  if (swing?.type !== "enemySwing") throw new Error("the enemy never swung");
  return swing;
}

/** The damage of the enemy's first swing at player "a". */
const firstEnemyHit = (s: Simulation) => firstSwingIn(run(s, 12)).damage;

const active = (s: Simulation) => [...s.state.players.get("a")!.prayers];

describe("a ward in a fight", () => {
  test.each([
    ["Thornling", "I", "wardOfArrows"],
    ["Skeleton", "K", "wardOfSteel"],
    ["Skeleton Mage", "Z", "wardOfRunes"],
  ] as const)(
    "a %s's landed hit is halved by its ward",
    (_name, enemy, ward) => {
      expect(firstEnemyHit(fightWith(enemy))).toBe(100);
      expect(firstEnemyHit(fightWith(enemy, ward))).toBe(50);
    },
  );

  test.each([
    ["Thornling", "I", ["wardOfSteel", "wardOfRunes"]],
    ["Skeleton", "K", ["wardOfArrows", "wardOfRunes"]],
    ["Skeleton Mage", "Z", ["wardOfArrows", "wardOfSteel"]],
  ] as const)(
    "the other styles' wards leave a %s's hit whole",
    (_name, enemy, wards) => {
      for (const ward of wards)
        expect(firstEnemyHit(fightWith(enemy, ward))).toBe(100);
    },
  );

  test("a Skeleton Mage's hit still holds a player with the magic ward on", () => {
    const s = fightWith("Z", "wardOfRunes");
    const events = run(s, 12);
    expect(firstSwingIn(events).damage).toBe(50);
    expect(events.some((e) => e.type === "held" && e.player === "a")).toBe(
      true,
    );
  });
});

describe("turning wards on", () => {
  /** Player "a" alone at `level` with a full pool. */
  function alone(level: number) {
    const s = new Simulation(parseRegion("TTTTT\nTR..T\nTTTTT"), () => HIT);
    s.addPlayer("a", {
      ...newSave({ x: 1, y: 1 }),
      prayerXp: xpForLevel(level),
      prayerPoints: level * 10,
    });
    return s;
  }

  test.each([
    ["wardOfArrows", 28],
    ["wardOfSteel", 31],
    ["wardOfRunes", 34],
  ] as const)("%s is refused below Prayer %i", (ward, level) => {
    const below = alone(level - 1);
    below.togglePrayer("a", ward);
    expect(active(below)).toEqual([]);
    const at = alone(level);
    at.togglePrayer("a", ward);
    expect(active(at)).toEqual([ward]);
  });

  test("only one ward runs at once, beside the boosts, and its drain adds to theirs", () => {
    const s = alone(34);
    s.togglePrayer("a", "sureHand");
    s.togglePrayer("a", "wardOfSteel");
    s.togglePrayer("a", "wardOfRunes");
    expect(active(s)).toEqual(["sureHand", "wardOfRunes"]);
    // Sure Hand's 10 and the ward's 40: 50 points over 200 ticks, none coming back.
    run(s, 200);
    expect(s.state.players.get("a")!.prayerPoints).toBe(340 - 50);
  });
});
