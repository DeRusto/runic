import { nodesOf, parseRegion, QUEST_DONE } from "@runic/shared";
import { expect, test } from "vitest";
import { newSave } from "./playerSave.ts";
import type { PlayerSave } from "./saves.ts";
import { Simulation } from "./simulation.ts";

const THICKET = parseRegion(["TTTTTT", "TRf.gT", "TTTTTT"].join("\n"));

/** Opens the Thicket with a player standing beside Bram. */
function loadAtTheThicket(save: PlayerSave) {
  const sim = new Simulation(THICKET, () => 0.99);
  sim.addPlayer("a", save);
  const player = sim.state.players.get("a")!;

  const tick = () => {
    sim.tick();
    return sim.events.splice(0);
  };
  const visit = () => {
    sim.queueVisit("a", "bram");
    return tick();
  };
  const choose = (node: string, text: string) => {
    const choice = nodesOf("bram")[node]?.choices?.findIndex(
      (choice) => choice.text === text,
    );
    expect(choice).toBeGreaterThanOrEqual(0);
    sim.choose("a", choice!);
    return tick();
  };
  return { sim, player, visit, choose };
}

/** Starts with quest progress, points and items already in the player's save. */
function atTheThicket(
  quests: PlayerSave["quests"],
  questPoints: number,
  ...items: [string, number][]
) {
  const save = newSave({ x: 1, y: 1 });
  for (const [slot, [item]] of items.entries()) save.inventory[slot] = item;
  return loadAtTheThicket({
    ...save,
    quests,
    questPoints,
    inventoryCounts: items.map(([, count]) => count),
  });
}

type Progresses = NonNullable<PlayerSave["quests"]>;

const done = { stage: QUEST_DONE, turns: 0 };
const spent = { stage: QUEST_DONE, turns: 3 };

const talk = (node: string) => ({
  type: "talk",
  player: "a",
  villager: "bram",
  node,
});
const told = (line: string) => ({ type: "told", player: "a", line });

/** Asks Bram about the work and accepts it. */
function acceptTrail({ visit, choose }: ReturnType<typeof atTheThicket>) {
  visit();
  choose("greet", "Any work going?");
  return choose("trailOffer", "I'll fetch them.");
}

test.each<{ points: number; quests: Progresses }>([
  { points: 0, quests: {} },
  { points: 2, quests: { odoCopper: spent, odoEssence: done } },
])(
  "Bram names the point requirement and refuses to start at $points quest points",
  ({ points, quests }) => {
    const { player, visit, choose } = atTheThicket(quests, points);
    expect(visit()).toContainEqual(talk("greet"));
    expect(choose("greet", "Any work going?")).toContainEqual(
      talk("trailOffer"),
    );
    expect(nodesOf("bram").trailOffer!.lines).toContainEqual({
      speaker: "villager",
      text: "Come back with three quest points and I'll trust you on my trail.",
    });
    expect(choose("trailOffer", "I'll fetch them.")).toEqual([
      told("You need 3 quest points to help Bram."),
      talk("trailOffer"),
    ]);
    expect([...player.quests]).toEqual(Object.keys(quests));
    expect(player.questPoints).toBe(points);
  },
);

test.each<{ route: string; quests: Progresses; points: number }>([
  {
    route: "Odo's two quests and Tamsin's",
    quests: { odoCopper: spent, odoEssence: done, tamsinSupper: done },
    points: 3,
  },
  {
    route: "Odo's two quests and Hollis's",
    quests: { odoCopper: spent, odoEssence: done, hollisRunes: done },
    points: 3,
  },
  { route: "a total above the gate", quests: {}, points: 5 },
])("Bram starts the trail after $route", ({ quests, points }) => {
  const thicket = atTheThicket(quests, points);
  const { player } = thicket;
  expect(acceptTrail(thicket)).toEqual([talk("markers")]);
  expect([...player.quests]).toEqual([...Object.keys(quests), "bramTrail"]);
  expect(player.questStages.at(-1)).toBe("markers");
  expect(player.questPoints).toBe(points);
});

test.each([
  { node: "greet", points: 0 },
  { node: "trailOffer", points: 0 },
  { node: "greet", points: 3 },
  { node: "markers", points: 3, stage: "markers" },
  { node: "torches", points: 3, stage: "torches" },
  { node: "trailDone", points: 4, stage: QUEST_DONE },
])(
  "Bram still gives a free axe and tinderbox from $node at $points quest points",
  ({ node, points, stage }) => {
    const { player, visit, choose } = atTheThicket(
      stage ? { bramTrail: { stage, turns: 0 } } : {},
      points,
    );
    expect(visit()).toContainEqual(
      talk(node === "trailOffer" ? "greet" : node),
    );
    if (node === "trailOffer") choose("greet", "Any work going?");
    expect(choose(node, "Can I have an axe and a tinderbox?")).toEqual([
      talk("tools"),
      told("Bram gives you an axe and a tinderbox."),
    ]);
    expect([...player.tools]).toEqual(["axe", "tinderbox"]);
  },
);

test("markers short of three birch logs take nothing, even with oak logs and torches on hand", () => {
  const thicket = atTheThicket(
    {},
    3,
    ["birchLog", 2],
    ["oakLog", 5],
    ["torch", 2],
  );
  const { player, choose } = thicket;
  acceptTrail(thicket);
  expect(choose("markers", "Here are the birch logs.")).toEqual([
    {
      ...told("You need 1 more [Birch log] to hand over."),
      items: ["birchLog"],
    },
    talk("markers"),
  ]);
  expect([...player.inventoryCounts].slice(0, 3)).toEqual([2, 5, 2]);
  expect([...player.questStages]).toEqual(["markers"]);
});

test("birch logs from before the quest set the markers, and one torch is not enough", () => {
  const thicket = atTheThicket(
    {},
    3,
    ["birchLog", 2],
    ["birchLog", 2],
    ["torch", 1],
  );
  const { player, visit, choose } = thicket;
  acceptTrail(thicket);
  expect(choose("markers", "Here are the birch logs.")).toEqual([
    talk("torches"),
  ]);
  expect([...player.inventoryCounts].slice(0, 3)).toEqual([1, 0, 1]);
  expect(visit()).toContainEqual(talk("torches"));
  expect(choose("torches", "Here are the torches.")).toEqual([
    { ...told("You need 1 more [Torch] to hand over."), items: ["torch"] },
    talk("torches"),
  ]);
  expect([...player.inventoryCounts].slice(0, 3)).toEqual([1, 0, 1]);
  expect([...player.questStages]).toEqual(["torches"]);
  expect(player.questPoints).toBe(3);
});

test("a saved trail resumes at the torches and pays its rewards only once, including after reload", () => {
  const thicket = atTheThicket(
    {},
    3,
    ["birchLog", 3],
    ["torch", 4],
    ["coins", 8],
  );
  Object.assign(thicket.player.skills, {
    woodcuttingXp: 12,
    craftingXp: 8,
    masteryXp: 7,
  });
  acceptTrail(thicket);
  thicket.choose("markers", "Here are the birch logs.");

  const savedTorches = thicket.sim.saveOf("a")!;
  expect(savedTorches.quests).toEqual({
    bramTrail: { stage: "torches", turns: 0 },
  });
  const { sim, player, visit, choose } = loadAtTheThicket(savedTorches);
  expect(visit()).toContainEqual(talk("torches"));
  expect(choose("torches", "Here are the torches.")).toEqual([
    told("You finish Blazing the trail. You earn 1 quest point."),
    told("You earn 50 Woodcutting experience and 50 Crafting experience."),
    talk("trailDone"),
  ]);
  // A stale click on the old hand-in index cannot pay again.
  sim.choose("a", 0);
  sim.tick();
  const savedDone = sim.saveOf("a")!;
  expect(savedDone).toMatchObject({
    quests: { bramTrail: { stage: QUEST_DONE, turns: 0 } },
    questPoints: 4,
    woodcuttingXp: 62,
    craftingXp: 58,
    masteryXp: 7,
  });
  expect([...player.inventoryCounts].slice(0, 3)).toEqual([0, 2, 8]);

  const finished = loadAtTheThicket(savedDone);
  expect(finished.visit()).toContainEqual(talk("trailDone"));
  expect(nodesOf("bram").trailDone!.choices).not.toContainEqual(
    expect.objectContaining({ action: "quest" }),
  );
  expect([...finished.player.questStages]).toEqual([QUEST_DONE]);
  expect(finished.player.questPoints).toBe(4);
  expect(finished.player.skills).toMatchObject({
    woodcuttingXp: 62,
    craftingXp: 58,
    masteryXp: 7,
  });
});
