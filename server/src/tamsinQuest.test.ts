import { nodesOf, parseRegion, QUEST_DONE } from "@runic/shared";
import { expect, test } from "vitest";
import { newSave } from "./playerSave.ts";
import type { PlayerSave } from "./saves.ts";
import { Simulation } from "./simulation.ts";

const LAKE = parseRegion(
  ["TTTTTTT", "TRY...T", "T.~~~.T", "TTTTTTT"].join("\n"),
);

/** Opens the Lake with a player standing beside Tamsin. */
function loadAtTheLake(save: PlayerSave) {
  const sim = new Simulation(LAKE, () => 0.99);
  sim.addPlayer("a", save);
  const player = sim.state.players.get("a")!;

  const tick = () => {
    sim.tick();
    return sim.events.splice(0);
  };
  const visit = () => {
    sim.queueVisit("a", "tamsin");
    return tick();
  };
  const choose = (node: string, text: string) => {
    const choice = nodesOf("tamsin")[node]?.choices?.findIndex(
      (choice) => choice.text === text,
    );
    expect(choice).toBeGreaterThanOrEqual(0);
    sim.choose("a", choice!);
    return tick();
  };
  return { sim, player, visit, choose };
}

/** Starts with points and fish already in the player's save. */
function atTheLake(questPoints: number, ...fish: [string, number][]) {
  const save = newSave({ x: 1, y: 1 });
  for (const [slot, [item]] of fish.entries()) save.inventory[slot] = item;
  return loadAtTheLake({
    ...save,
    questPoints,
    inventoryCounts: fish.map(([, count]) => count),
  });
}

const talk = (node: string) => ({
  type: "talk",
  player: "a",
  villager: "tamsin",
  node,
});
const told = (line: string) => ({ type: "told", player: "a", line });

/** Asks Tamsin about the work and accepts it. */
function acceptSupper({ visit, choose }: ReturnType<typeof atTheLake>) {
  visit();
  choose("greet", "Need a hand?");
  return choose("supperOffer", "I'll bring them.");
}

test.each([0, 1])(
  "Tamsin explains the point requirement and refuses to start at %i quest points",
  (points) => {
    const { player, visit, choose } = atTheLake(points);
    expect(visit()).toContainEqual(talk("greet"));
    expect(choose("greet", "Need a hand?")).toContainEqual(talk("supperOffer"));
    expect(nodesOf("tamsin").supperOffer!.lines).toContainEqual({
      speaker: "villager",
      text: "Come with two quest points and I'll put you to work.",
    });
    expect(choose("supperOffer", "I'll bring them.")).toEqual([
      told("You need 2 quest points to help Tamsin."),
      talk("supperOffer"),
    ]);
    expect([...player.quests]).toEqual([]);
    expect(player.questPoints).toBe(points);
  },
);

test.each([2, 3])(
  "Tamsin starts the quest at %i quest points without requiring a particular quest",
  (points) => {
    const lake = atTheLake(points);
    const { player } = lake;
    expect([...player.quests]).toEqual([]);
    expect(acceptSupper(lake)).toEqual([talk("catch")]);
    expect([...player.quests]).toEqual(["tamsinSupper"]);
    expect([...player.questStages]).toEqual(["catch"]);
    expect(player.questPoints).toBe(points);
  },
);

test("a catch short of three raw perch takes nothing, even with cooked perch on hand", () => {
  const lake = atTheLake(2, ["perch", 2], ["cookedPerch", 3]);
  const { player, choose } = lake;
  acceptSupper(lake);
  expect(choose("catch", "Here are the raw perch.")).toEqual([
    { ...told("You need 1 more [Perch] to hand over."), items: ["perch"] },
    talk("catch"),
  ]);
  expect([...player.inventoryCounts].slice(0, 2)).toEqual([2, 3]);
  expect([...player.questStages]).toEqual(["catch"]);
});

test.each([
  { node: "greet", points: 0 },
  { node: "supperOffer", points: 0 },
  { node: "greet", points: 2 },
  { node: "catch", points: 2, stage: "catch" },
  { node: "meal", points: 2, stage: "meal" },
  { node: "supperDone", points: 3, stage: QUEST_DONE },
])(
  "Tamsin still gives a free rod from $node at $points quest points",
  ({ node, points, stage }) => {
    const { player, visit, choose } = loadAtTheLake({
      ...newSave({ x: 1, y: 1 }),
      questPoints: points,
      quests: stage ? { tamsinSupper: { stage, turns: 0 } } : {},
    });
    visit();
    if (node === "supperOffer") choose("greet", "Need a hand?");
    expect(choose(node, "Can I have a rod?")).toEqual([
      talk("rod"),
      told("Tamsin gives you a rod."),
    ]);
    expect([...player.tools]).toEqual(["rod"]);
  },
);

test("berry and herb perch do not make up a short meal, so nothing is taken", () => {
  const lake = atTheLake(
    2,
    ["perch", 3],
    ["cookedPerch", 1],
    ["berryPerch", 3],
    ["herbPerch", 3],
    ["cookedPerch:delicious", 1],
  );
  const { player, choose } = lake;
  acceptSupper(lake);
  choose("catch", "Here are the raw perch.");
  expect(choose("meal", "Here are the cooked perch.")).toEqual([
    {
      ...told("You need 1 more [Cooked perch] to hand over."),
      items: ["cookedPerch"],
    },
    talk("meal"),
  ]);
  expect([...player.inventoryCounts].slice(0, 5)).toEqual([0, 1, 3, 3, 1]);
  expect([...player.questStages]).toEqual(["meal"]);
});

test("Tamsin takes the ordinary perch first across stacks, then enough Delicious perch", () => {
  const lake = atTheLake(
    2,
    ["perch", 3],
    ["cookedPerch:delicious", 3],
    ["cookedPerch", 1],
    ["berryPerch", 3],
    ["cookedPerch", 1],
    ["cookedPerch:delicious", 2],
  );
  const { player, choose } = lake;
  acceptSupper(lake);
  choose("catch", "Here are the raw perch.");
  expect(choose("meal", "Here are the cooked perch.")).toContainEqual(
    talk("supperDone"),
  );
  expect([...player.inventoryCounts].slice(0, 6)).toEqual([0, 3, 0, 3, 0, 1]);
  expect([...player.questStages]).toEqual([QUEST_DONE]);
});

test("three raw perch from before the quest move it on to the meal", () => {
  const lake = atTheLake(2, ["perch", 1], ["perch", 3], ["cookedPerch", 3]);
  const { player, visit, choose } = lake;
  acceptSupper(lake);
  expect(choose("catch", "Here are the raw perch.")).toEqual([talk("meal")]);
  expect([...player.inventoryCounts].slice(0, 3)).toEqual([1, 0, 3]);
  expect([...player.questStages]).toEqual(["meal"]);
  expect(player.questPoints).toBe(2);
  expect(visit()).toContainEqual(talk("meal"));
});

test("a saved supper resumes at the meal and pays its rewards only once, including after reload", () => {
  const lake = atTheLake(2, ["perch", 3], ["cookedPerch", 6], ["coins", 8]);
  Object.assign(lake.player.skills, {
    fishingXp: 12,
    cookingXp: 8,
    masteryXp: 7,
  });
  acceptSupper(lake);
  lake.choose("catch", "Here are the raw perch.");

  const savedMeal = lake.sim.saveOf("a")!;
  expect(savedMeal.quests).toEqual({
    tamsinSupper: { stage: "meal", turns: 0 },
  });
  const { sim, player, visit, choose } = loadAtTheLake(savedMeal);
  expect(visit()).toContainEqual(talk("meal"));
  expect(choose("meal", "Here are the cooked perch.")).toEqual([
    told("You finish Supper on the shore. You earn 1 quest point."),
    told("You earn 50 Fishing experience and 50 Cooking experience."),
    talk("supperDone"),
  ]);
  // A stale click on the old hand-in index cannot pay again.
  sim.choose("a", 0);
  sim.tick();
  const savedDone = sim.saveOf("a")!;
  expect(savedDone).toMatchObject({
    quests: { tamsinSupper: { stage: QUEST_DONE, turns: 0 } },
    questPoints: 3,
    fishingXp: 62,
    cookingXp: 58,
    masteryXp: 7,
  });
  expect([...player.inventoryCounts].slice(0, 3)).toEqual([0, 3, 8]);

  const finished = loadAtTheLake(savedDone);
  expect(finished.visit()).toContainEqual(talk("supperDone"));
  expect(nodesOf("tamsin").supperDone!.choices).not.toContainEqual(
    expect.objectContaining({ action: "quest" }),
  );
  expect([...finished.player.questStages]).toEqual([QUEST_DONE]);
  expect(finished.player.questPoints).toBe(3);
  expect(finished.player.skills).toMatchObject({
    fishingXp: 62,
    cookingXp: 58,
    masteryXp: 7,
  });
});

test("three Delicious perch on their own are enough for the meal", () => {
  const lake = atTheLake(2, ["perch", 3], ["cookedPerch:delicious", 3]);
  acceptSupper(lake);
  lake.choose("catch", "Here are the raw perch.");
  expect(lake.choose("meal", "Here are the cooked perch.")).toContainEqual(
    talk("supperDone"),
  );
  expect([...lake.player.inventoryCounts].slice(0, 2)).toEqual([0, 0]);
});
