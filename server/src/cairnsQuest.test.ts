import {
  journalLine,
  nodesOf,
  parseRegion,
  QUEST_DONE,
  QUESTS,
  stageOf,
} from "@runic/shared";
import { expect, test } from "vitest";
import { newSave } from "./playerSave.ts";
import type { PlayerSave } from "./saves.ts";
import { Simulation } from "./simulation.ts";

const CAIRNS = parseRegion(`R._+......u.u.u.u.K
p.................`);

function loadAtTheCairns(
  save: PlayerSave,
  random = () => 0.25,
  tiles = CAIRNS,
) {
  const sim = new Simulation(tiles, random);
  sim.addPlayer("a", save, "a");
  const player = sim.state.players.get("a")!;
  const tick = (count = 1) => {
    for (let i = 0; i < count; i++) sim.tick();
    return sim.events.splice(0);
  };
  const accept = () => {
    sim.queueVisit("a", "shrineKeeper");
    expect(tick()).toContainEqual(talk("greet"));
    sim.choose("a", 0);
    expect(tick()).toContainEqual(talk("wardensOffer"));
    sim.choose("a", 0);
    return tick();
  };
  const journal = () => {
    const at = player.quests.indexOf("cairnsOffering");
    const stage = stageOf(QUESTS.cairnsOffering, player.questStages[at]);
    return stage && journalLine(stage, player);
  };
  const defeat = (enemy: string) => {
    const target = sim.state.enemies.get(enemy)!;
    target.health = 1;
    sim.queueTarget("a", enemy);
    for (let i = 0; i < 65 && target.state !== "dead"; i++) tick();
    expect(target.state).toBe("dead");
  };
  return { sim, player, tick, accept, journal, defeat };
}

const talk = (node: string) => ({
  type: "talk",
  player: "a",
  villager: "shrineKeeper",
  node,
});

const done = { stage: QUEST_DONE, turns: 0 };

test("the keeper explains the four-point requirement and refuses three points", () => {
  const { player, accept } = loadAtTheCairns({
    ...newSave({ x: 1, y: 0 }),
    questPoints: 3,
  });
  expect(accept()).toContainEqual({
    type: "told",
    player: "a",
    line: "You need 4 quest points to help the shrine keeper.",
  });
  expect(nodesOf("shrineKeeper").wardensOffer!.lines).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        text: expect.stringContaining("four quest points"),
      }),
    ]),
  );
  expect([...player.quests]).toEqual([]);
});

test.each<Pick<PlayerSave, "questPoints" | "quests">>([
  {
    questPoints: 4,
    quests: {
      martaDelivery: done,
      odoCopper: done,
      tamsinSupper: done,
      bramTrail: done,
    },
  },
  {
    questPoints: 4,
    quests: {
      odoCopper: done,
      odoEssence: done,
      hollisRunes: done,
      tamsinSupper: done,
    },
  },
  { questPoints: 5, quests: {} },
])("the keeper starts the quest based on the point total alone", (progress) => {
  const { player, accept } = loadAtTheCairns({
    ...newSave({ x: 1, y: 0 }),
    ...progress,
  });
  expect(accept()).toContainEqual(talk("wardens"));
  expect(player.quests.at(-1)).toBe("cairnsOffering");
  expect(player.questPoints).toBe(progress.questPoints);
});

test("only Cairn wardens helped after acceptance count, and the journal resumes after reload", () => {
  const game = loadAtTheCairns({
    ...newSave({ x: 1, y: 0 }),
    questPoints: 4,
    hitpointsXp: 5_000_000,
    health: 8000,
  });
  game.defeat("0");
  expect(game.journal()).toBeUndefined();
  game.sim.queueWalk("a", { x: 1, y: 0 });
  game.tick(32);
  game.accept();
  expect(game.journal()).toMatch(/0\/3/);
  game.defeat("4"); // Skeleton.
  expect(game.journal()).toMatch(/0\/3/);

  game.defeat("1");
  expect(game.journal()).toMatch(/1\/3/);
  const resumed = loadAtTheCairns(game.sim.saveOf("a")!);
  expect(resumed.journal()).toMatch(/1\/3/);
  resumed.defeat("2");
  expect(resumed.journal()).toMatch(/2\/3/);
  resumed.defeat("3");
  expect(resumed.journal()).toMatch(
    /offer one heavy bone at the Cairns shrine/i,
  );
});

test("a player who helps gets credit without a final blow or loot, and a witness gets none", () => {
  const save = {
    ...newSave({ x: 9, y: 0 }),
    questPoints: 4,
    quests: { cairnsOffering: { stage: "wardens0", turns: 0 } },
  };
  const rolls = [0, 0, 0.99, 0, 0, 0.99];
  const { sim, tick, journal } = loadAtTheCairns(
    save,
    () => rolls.shift() ?? 0.99,
  );
  sim.addPlayer("b", { ...structuredClone(save), x: 11 }, "b");
  sim.addPlayer("witness", { ...structuredClone(save), x: 9, y: 1 }, "witness");

  sim.state.enemies.get("0")!.health = 200;
  for (const id of ["a", "b"]) sim.queueTarget(id, "0");
  const events = tick();
  expect(events.filter(({ type }) => type === "playerSwing")).toMatchObject([
    { player: "a" },
    { player: "b" },
  ]);
  expect(sim.state.enemies.get("0")!.state).toBe("dead");
  expect([...sim.state.groundItems.values()]).toEqual([]);
  expect(journal()).toMatch(/1\/3/);
  expect(sim.state.players.get("b")!.questStages.at(-1)).toBe("wardens1");
  expect(sim.state.players.get("witness")!.questStages.at(-1)).toBe("wardens0");
});

test("a hit before accepting gives no credit when another player later defeats the warden", () => {
  const tiles = parseRegion("R._+..\n.u....");
  const game = loadAtTheCairns(
    { ...newSave({ x: 1, y: 0 }), questPoints: 4 },
    () => 0.25,
    tiles,
  );
  const { sim, tick, accept, journal } = game;
  sim.addPlayer("b", newSave({ x: 2, y: 1 }), "b");
  sim.queueTarget("a", "0");
  expect(tick()).toContainEqual(
    expect.objectContaining({
      type: "playerSwing",
      player: "a",
      damage: expect.any(Number),
    }),
  );
  const warden = sim.state.enemies.get("0")!;
  expect(warden.health).toBeLessThan(warden.maxHealth);
  accept();
  warden.health = 1;
  sim.queueTarget("b", "0");
  tick();
  expect(warden.state).toBe("dead");
  expect(journal()).toMatch(/0\/3/);
});

const cairnsShrine = { x: 3, y: 0 };
const villageShrine = { x: 0, y: 1 };

test("the Cairns quest offering spends one held heavy bone and pays its rewards once across reload", () => {
  const save = {
    ...newSave({ x: 4, y: 0 }),
    questPoints: 4,
    inventory: ["bones", "heavyBones"],
    inventoryCounts: [2, 3],
  };
  const early = loadAtTheCairns({
    ...save,
    quests: { cairnsOffering: { stage: "wardens2", turns: 0 } },
  });
  early.sim.queueOfferQuestBone("a", cairnsShrine);
  early.tick(5);
  expect([...early.player.inventoryCounts]).toEqual([2, 3]);
  expect(early.player.skills.prayerXp).toBe(0);

  const ready = loadAtTheCairns({
    ...save,
    quests: { cairnsOffering: { stage: "shrineOffering", turns: 0 } },
  });
  ready.sim.queueOfferQuestBone("a", villageShrine);
  ready.tick(18);
  expect(ready.player.questPoints).toBe(4);
  expect(ready.player.skills.prayerXp).toBe(0);

  ready.sim.queueOfferQuestBone("a", cairnsShrine);
  ready.tick(12);
  expect([...ready.player.inventoryCounts]).toEqual([2, 2]);
  expect(ready.player.questStages.at(-1)).toBe(QUEST_DONE);
  expect(ready.player.questPoints).toBe(5);
  expect(ready.player.skills).toMatchObject({ prayerXp: 140, masteryXp: 2 });
  expect(ready.player.masteryHundredths).toBe(80);

  const reloaded = loadAtTheCairns(ready.sim.saveOf("a")!);
  reloaded.sim.queueOfferQuestBone("a", cairnsShrine);
  reloaded.tick(12);
  expect([...reloaded.player.inventoryCounts]).toEqual([2, 2]);
  expect(reloaded.player.questPoints).toBe(5);
  expect(reloaded.player.skills.prayerXp).toBe(140);

  reloaded.sim.queuePray("a", cairnsShrine);
  reloaded.tick();
  expect(reloaded.player.prayerPoints).toBe(20);
  reloaded.sim.queueOfferBones("a", cairnsShrine);
  reloaded.tick(12);
  expect([...reloaded.player.inventoryCounts]).toEqual([0, 0]);
  expect(reloaded.player.questPoints).toBe(5);
  expect(reloaded.player.skills.prayerXp).toBe(250);
});
