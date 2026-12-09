import {
  CAIRNSTONE_FRAGMENT,
  parseRegion,
  QUEST_DONE,
  questDoneOf,
} from "@runic/shared";
import { expect, test } from "vitest";
import { newSave } from "./playerSave.ts";
import type { PlayerSave } from "./saves.ts";
import { Simulation } from "./simulation.ts";

const FIRST_DONE = { cairnsOffering: { stage: QUEST_DONE, turns: 0 } };
const WALK_TICKS = 24;
const MOUND = { x: 6, y: 0 };
const REGION = parseRegion(`R._+..%....\n...........`);

const talk = (node: string) => ({
  type: "talk",
  player: "a",
  villager: "shrineKeeper",
  node,
});

function loadAtTheCairns(save: Partial<PlayerSave> = {}) {
  const sim = new Simulation(REGION, () => 0.25);
  sim.addPlayer(
    "a",
    { ...newSave({ x: 5, y: 1 }), questPoints: 5, quests: FIRST_DONE, ...save },
    "a",
  );
  const player = sim.state.players.get("a")!;
  const tick = (count = 1) => {
    for (let i = 0; i < count; i++) sim.tick();
    return sim.events.splice(0);
  };
  const talkTo = (...choices: number[]) => {
    sim.queueVisit("a", "shrineKeeper");
    tick(WALK_TICKS);
    for (const choice of choices) {
      sim.choose("a", choice);
      tick();
    }
  };
  const gather = () => {
    sim.queueGatherMound("a", MOUND);
    tick(WALK_TICKS);
  };
  const fragments = () =>
    player.inventory.reduce(
      (held, item, slot) =>
        item === CAIRNSTONE_FRAGMENT
          ? held + player.inventoryCounts[slot]!
          : held,
      0,
    );
  const stage = () => player.questStages.at(-1);
  return { sim, player, tick, talkTo, gather, fragments, stage };
}

test("Nessa offers the restoration after the first quest, whatever the player's levels", () => {
  const game = loadAtTheCairns();
  game.sim.queueVisit("a", "shrineKeeper");
  expect(game.tick(WALK_TICKS)).toContainEqual(talk("cairnsDone"));
  game.sim.choose("a", 0);
  expect(game.tick()).toContainEqual(talk("restoreOffer"));
  game.sim.choose("a", 0);
  expect(game.tick()).toContainEqual(talk("fragments"));
  expect(game.player.quests.at(-1)).toBe("cairnsRestoration");
  expect(game.stage()).toBe("fragments");
});

test("she offers nothing before the first quest is done", () => {
  const game = loadAtTheCairns({ quests: {} });
  game.talkTo(0, 0);
  expect([...game.player.quests]).not.toContain("cairnsRestoration");
});

test("fragments come only while the quest asks for them, one per click, and the mound stays", () => {
  const game = loadAtTheCairns();
  game.gather();
  expect(game.fragments()).toBe(0);

  game.talkTo(0, 0);
  game.gather();
  expect(game.fragments()).toBe(1);
  for (let i = 0; i < 4; i++) game.gather();
  expect(game.fragments()).toBe(5);
  game.gather();
  expect(game.fragments()).toBe(5);

  game.sim.queueWalk("a", MOUND);
  game.tick(WALK_TICKS);
  expect(game.player).not.toMatchObject(MOUND);
});

test("a click that is not on a mound gathers nothing", () => {
  const game = loadAtTheCairns();
  game.talkTo(0, 0);
  game.sim.queueGatherMound("a", { x: 8, y: 1 });
  game.tick(WALK_TICKS);
  game.sim.queueGatherMound("a", { x: 1.5, y: 0 });
  game.tick(WALK_TICKS);
  expect(game.fragments()).toBe(0);
});

test("turning in five fragments restores the mound and pays one point and 100 Prayer XP once", () => {
  const game = loadAtTheCairns();
  game.talkTo(0, 0);
  for (let i = 0; i < 4; i++) game.gather();
  game.talkTo(0);
  expect(game.stage()).toBe("fragments");
  expect(game.fragments()).toBe(4);
  expect(questDoneOf(game.player, "cairnsRestoration")).toBe(false);

  game.gather();
  game.talkTo(0);
  expect(game.stage()).toBe(QUEST_DONE);
  expect(game.fragments()).toBe(0);
  expect(game.player.questPoints).toBe(6);
  expect(game.player.skills.prayerXp).toBe(100);
  expect(questDoneOf(game.player, "cairnsRestoration")).toBe(true);

  game.talkTo(0);
  game.gather();
  expect(game.player.questPoints).toBe(6);
  expect(game.player.skills.prayerXp).toBe(100);
  expect(game.fragments()).toBe(0);
});

test("progress, fragments and the reward survive a reload", () => {
  const game = loadAtTheCairns();
  game.talkTo(0, 0);
  for (let i = 0; i < 3; i++) game.gather();
  const resumed = loadAtTheCairns(game.sim.saveOf("a")!);
  expect(resumed.stage()).toBe("fragments");
  expect(resumed.fragments()).toBe(3);
  resumed.gather();
  resumed.gather();
  resumed.talkTo(0);

  const finished = loadAtTheCairns(resumed.sim.saveOf("a")!);
  expect(finished.stage()).toBe(QUEST_DONE);
  expect(finished.player.questPoints).toBe(6);
  expect(finished.player.skills.prayerXp).toBe(100);
});

test("fragments arrive at least eight ticks apart, and a player who never reaches the mound gets none", () => {
  const game = loadAtTheCairns();
  game.talkTo(0, 0);
  game.sim.queueGatherMound("a", MOUND);
  const arrivals: number[] = [];
  for (let tick = 1; tick <= 60; tick++) {
    if (tick === 30) game.sim.queueGatherMound("a", MOUND);
    const before = game.fragments();
    game.tick();
    if (game.fragments() > before) arrivals.push(game.sim.state.tick);
  }
  expect(arrivals).toHaveLength(2);
  expect(arrivals[1]! - arrivals[0]!).toBeGreaterThanOrEqual(8);

  const far = loadAtTheCairns();
  far.talkTo(0, 0);
  far.sim.queueGatherMound("a", MOUND);
  far.sim.queueWalk("a", { x: 9, y: 1 });
  far.tick(WALK_TICKS);
  expect(far.fragments()).toBe(0);
});
