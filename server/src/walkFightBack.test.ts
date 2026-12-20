import { parseRegion, type WorldEvent } from "@runic/shared";
import { describe, expect, test } from "vitest";
import { newSave } from "./playerSave.ts";
import { Simulation } from "./simulation.ts";

const DESTINATION = { x: 14, y: 1 };

/**
 * A deep Wilderness strip. Walker "b" starts at (2,1); attacker "a" stands next to them at
 * (3,1), or a Skeleton stands at (3,0) instead.
 */
function strip(attacker: "player" | "enemy") {
  const tiles = parseRegion("R...............\n................");
  for (const row of tiles)
    row.forEach((tile, x) => {
      if (x > 0) row[x] = { ...tile, wilderness: "deep" };
    });
  if (attacker === "enemy") tiles[0]![3]!.enemy = "skeleton";
  // Every swing misses, so nobody dies; a miss starts a reply just as a hit does.
  const sim = new Simulation(tiles, () => 0.99);
  sim.addPlayer("b", newSave({ x: 2, y: 1 }), "Bob");
  if (attacker === "player") sim.addPlayer("a", newSave({ x: 3, y: 1 }), "Ann");
  const ticks = (count = 1) => {
    const events: WorldEvent[] = [];
    for (let i = 0; i < count; i++) {
      sim.tick();
      events.push(...sim.events.splice(0));
    }
    return events;
  };
  const attack = () => {
    if (attacker === "player") sim.queueAttackPlayer("a", "b");
  };
  return { sim, ticks, attack, walker: sim.state.players.get("b")! };
}

const hitOnB = (event: WorldEvent) =>
  (event.type === "playerSwing" &&
    "targetPlayer" in event &&
    event.targetPlayer === "b") ||
  (event.type === "enemySwing" && event.player === "b");

const swingByB = (event: WorldEvent) =>
  event.type === "playerSwing" && event.player === "b";

/** Ticks until the first hit on "b", and returns how many ticks that took. */
function untilHit(ticks: (count?: number) => WorldEvent[]) {
  for (let count = 1; count <= 20; count++)
    if (ticks().some(hitOnB)) return count;
  throw new Error("b was never hit");
}

/** Ticks until "b" arrives, checking they keep walking and never swing on the way. */
function walksAllTheWay(
  ticks: (count?: number) => WorldEvent[],
  walker: { x: number; y: number; action: string },
) {
  const arrived = () =>
    walker.x === DESTINATION.x && walker.y === DESTINATION.y;
  for (let i = 0; i < 40 && !arrived(); i++) {
    expect(ticks().some(swingByB)).toBe(false);
    if (!arrived()) expect(walker.action).toBe("walking");
  }
  expect(arrived()).toBe(true);
}

describe.each(["player", "enemy"] as const)("hit by an %s", (attacker) => {
  test("a walk queued before the hit keeps going", () => {
    const { sim, ticks, attack, walker } = strip(attacker);
    sim.queueWalk("b", DESTINATION);
    ticks();
    attack();
    untilHit(ticks);
    expect(walker.action).toBe("walking");
    walksAllTheWay(ticks, walker);
  });

  test("a walk queued on the hit's tick keeps going", () => {
    const dryRun = strip(attacker);
    dryRun.attack();
    const hitTick = untilHit(dryRun.ticks);

    const { sim, ticks, attack, walker } = strip(attacker);
    attack();
    expect(ticks(hitTick - 1).some(hitOnB)).toBe(false);
    sim.queueWalk("b", DESTINATION);
    expect(ticks().some(hitOnB)).toBe(true);
    expect(walker.action).toBe("walking");
    walksAllTheWay(ticks, walker);
  });

  test("a walk clicked after fighting back wins", () => {
    const { sim, ticks, attack, walker } = strip(attacker);
    attack();
    untilHit(ticks);
    expect(walker.action).toBe("fighting");
    sim.queueWalk("b", DESTINATION);
    ticks();
    expect(walker.action).toBe("walking");
    walksAllTheWay(ticks, walker);
  });
});
