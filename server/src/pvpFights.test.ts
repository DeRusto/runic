import {
  COMBAT_LOCK_TICKS,
  FIGHT_BACK_DELAY_TICKS,
  LIGHTING_TICKS,
  parseRegion,
  SWING_INTERVAL_TICKS,
  xpForLevel,
  type WorldEvent,
} from "@runic/shared";
import { expect, test } from "vitest";
import { newSave } from "./playerSave.ts";
import { Simulation } from "./simulation.ts";

/** A strip with safe ground at column 0, shallow Wilderness at 1, and deep from 2 onward. */
function wilderness({
  gap = 0,
  enemy = false,
  villager = false,
  roll = 0,
} = {}) {
  const tiles = parseRegion("R......\n.......");
  for (const row of tiles)
    row.forEach((tile, x) => {
      if (x > 0) row[x] = { ...tile, wilderness: x === 1 ? "shallow" : "deep" };
    });
  if (enemy) tiles[0]![4]!.enemy = "skeleton";
  if (villager) tiles[1]![1]!.villager = "aldous";
  const sim = new Simulation(tiles, () => roll);
  sim.addPlayer("a", newSave({ x: 3, y: 1 }), "Ann");
  sim.addPlayer(
    "b",
    {
      ...newSave({ x: 2, y: 1 }),
      attackXp: gap === 15 ? xpForLevel(47) : 0,
    },
    "Bob",
  );
  sim.addPlayer("c", newSave({ x: 2, y: 0 }), "Cam");
  const ticks = (count = 1) => {
    const events: WorldEvent[] = [];
    for (let i = 0; i < count; i++) {
      sim.tick();
      events.push(...sim.events.splice(0));
    }
    return events;
  };
  return { sim, ticks };
}

test("a third player cannot join a fight or be attacked by a paired player", () => {
  const { sim, ticks } = wilderness();
  sim.queueAttackPlayer("a", "b");
  expect(ticks()).toContainEqual(
    expect.objectContaining({
      type: "playerSwing",
      player: "a",
      targetPlayer: "b",
    }),
  );
  sim.queueAttackPlayer("c", "b");
  sim.queueAttackPlayer("a", "c");
  const events = ticks();
  expect(events).toContainEqual({
    type: "told",
    player: "c",
    line: "They're already fighting someone else.",
  });
  expect(events).toContainEqual({
    type: "told",
    player: "a",
    line: "You're already fighting someone else.",
  });
  expect(sim.state.players.get("c")!.target).toBe("");
});

test("an idle player swings back after the ordinary fight-back delay", () => {
  const { sim, ticks } = wilderness();
  const reply = expect.objectContaining({
    type: "playerSwing",
    player: "b",
    targetPlayer: "a",
  });
  sim.queueAttackPlayer("a", "b");
  expect(ticks()).not.toContainEqual(reply);
  expect(ticks(FIGHT_BACK_DELAY_TICKS - 1)).not.toContainEqual(reply);
  expect(ticks()).toContainEqual(reply);
});

test("a player hit ends an open conversation", () => {
  const { sim, ticks } = wilderness({ villager: true });
  sim.queueVisit("b", "aldous");
  expect(ticks(3)).toContainEqual(
    expect.objectContaining({ type: "talk", player: "b" }),
  );
  sim.queueAttackPlayer("a", "b");
  expect(ticks()).toContainEqual({ type: "talkEnded", player: "b" });
});

test("a player hit closes both trade windows", () => {
  const { sim, ticks } = wilderness();
  sim.trade("b", "c");
  sim.trade("c", "b");
  expect(ticks()).toContainEqual(
    expect.objectContaining({ type: "tradeOpened", player: "b" }),
  );
  sim.queueAttackPlayer("a", "b");
  const events = ticks();
  for (const id of ["b", "c"])
    expect(events).toContainEqual(
      expect.objectContaining({ type: "tradeClosed", player: id }),
    );
  expect(events).toContainEqual({
    type: "told",
    player: "b",
    line: "You took a hit, so the trade is cancelled.",
  });
});

test.each([
  { gap: 0, x: 0, refusal: "You can't attack here." },
  {
    gap: 15,
    x: 1,
    refusal:
      "Your combat level differs from theirs by 15; the limit here is 8.",
  },
])(
  "a fight ends on the next due swing when a target walks to column $x",
  ({ gap, x, refusal }) => {
    const { sim, ticks } = wilderness({ gap });
    const swing = expect.objectContaining({
      type: "playerSwing",
      targetPlayer: "b",
    });
    sim.queueAttackPlayer("a", "b");
    expect(ticks()).toContainEqual(swing);
    const health = sim.saveOf("b")!.health;

    sim.queueWalk("b", { x, y: 1 });
    const events = ticks(SWING_INTERVAL_TICKS);
    expect(sim.saveOf("b")!.x).toBe(x);
    expect(sim.saveOf("b")!.health).toBe(health);
    expect(events).not.toContainEqual(swing);
    expect(events).toContainEqual({ type: "told", player: "a", line: refusal });
    expect(sim.state.players.get("a")!.target).toBe("");
  },
);

test("a fight's pairing lapses when the combat lock length passes without another hit", () => {
  const { sim, ticks } = wilderness();
  sim.queueAttackPlayer("a", "b");
  ticks();

  // Both stop swinging without leaving the Wilderness.
  sim.queueWalk("a", { x: 3, y: 1 });
  sim.queueWalk("b", { x: 2, y: 1 });
  ticks(COMBAT_LOCK_TICKS - 2);
  sim.queueAttackPlayer("c", "b");
  expect(ticks()).toContainEqual({
    type: "told",
    player: "c",
    line: "They're already fighting someone else.",
  });

  sim.queueAttackPlayer("c", "b");
  expect(ticks()).toContainEqual(
    expect.objectContaining({
      type: "playerSwing",
      player: "c",
      targetPlayer: "b",
    }),
  );
});

test("an enemy can hit a player while they're fighting another player", () => {
  const { sim, ticks } = wilderness({ enemy: true });
  sim.queueAttackPlayer("a", "b");
  ticks();
  const events = ticks(FIGHT_BACK_DELAY_TICKS + SWING_INTERVAL_TICKS);
  expect(events).toContainEqual(
    expect.objectContaining({ type: "enemySwing", player: "a" }),
  );
  expect(events).toContainEqual(
    expect.objectContaining({
      type: "playerSwing",
      player: "a",
      targetPlayer: "b",
    }),
  );
});

test("two attacks queued on the same tick cannot both hit a player", () => {
  const { sim, ticks } = wilderness();
  sim.queueAttackPlayer("a", "b");
  sim.queueAttackPlayer("c", "b");
  const events = ticks();
  expect(events).toContainEqual(
    expect.objectContaining({
      type: "playerSwing",
      player: "a",
      targetPlayer: "b",
    }),
  );
  expect(events).not.toContainEqual(
    expect.objectContaining({ type: "playerSwing", player: "c" }),
  );
  expect(events).toContainEqual({
    type: "told",
    player: "c",
    line: "They're already fighting someone else.",
  });
});

test("a killing hit frees the survivor to fight another player immediately", () => {
  const { sim, ticks } = wilderness();
  sim.removePlayer("b");
  sim.addPlayer("b", { ...newSave({ x: 2, y: 1 }), health: 1 }, "Bob");
  sim.queueAttackPlayer("a", "b");
  expect(ticks()).toContainEqual({ type: "playerDied", player: "b" });

  sim.queueAttackPlayer("c", "a");
  expect(ticks()).toContainEqual(
    expect.objectContaining({
      type: "playerSwing",
      player: "c",
      targetPlayer: "a",
    }),
  );
});

test("a player who starts lighting a fire on the hit tick keeps lighting it", () => {
  const { sim, ticks } = wilderness();
  const saved = sim.saveOf("b")!;
  sim.removePlayer("b");
  saved.inventory[0] = "birchLog";
  saved.inventoryCounts![0] = 1;
  sim.addPlayer("b", { ...saved, tools: ["tinderbox"] }, "Bob");

  sim.queueLight("b", 0);
  sim.queueAttackPlayer("a", "b");
  expect(ticks()).toContainEqual(
    expect.objectContaining({
      type: "playerSwing",
      player: "a",
      targetPlayer: "b",
    }),
  );
  expect(sim.state.players.get("b")!.action).toBe("lighting");
  ticks(LIGHTING_TICKS);
  expect(sim.state.fires.size).toBe(1);
});

test("a fight stays one-on-one while both players keep missing", () => {
  const { sim, ticks } = wilderness({ roll: 0.99 });
  const miss = expect.objectContaining({
    type: "playerSwing",
    player: "a",
    targetPlayer: "b",
    damage: 0,
    blocked: false,
  });
  const refusal = {
    type: "told",
    player: "c",
    line: "They're already fighting someone else.",
  };
  sim.queueAttackPlayer("a", "b");
  expect(ticks()).toContainEqual(miss);

  sim.queueAttackPlayer("c", "b");
  expect(ticks()).toContainEqual(refusal);

  expect(ticks(COMBAT_LOCK_TICKS)).toContainEqual(miss);
  sim.queueAttackPlayer("c", "b");
  expect(ticks()).toContainEqual(refusal);
});

test("removing a player frees their opponent to fight someone else", () => {
  const { sim, ticks } = wilderness();
  sim.queueAttackPlayer("a", "b");
  ticks();
  sim.removePlayer("b");

  sim.queueAttackPlayer("c", "a");
  expect(ticks()).toContainEqual(
    expect.objectContaining({
      type: "playerSwing",
      player: "c",
      targetPlayer: "a",
    }),
  );
});
