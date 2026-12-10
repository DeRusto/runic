import {
  currentQuestOf,
  moundGatherRefusal,
  moundRestored,
  ITEMS,
  journalLine,
  nodesOf,
  openingNodeOf,
  QUESTS,
  QUEST_DONE,
  questDoneOf,
  questStageOf,
  questsOfVillager,
  stageOf,
  stationRefusal,
  turnInsOf,
  type Quest,
  type QuestStage,
} from "@runic/shared";
import { describe, expect, test } from "vitest";

describe("the quest engine", () => {
  test("every quest's villager exists and gives it, its stages name real nodes, and its turn-ins name real items", () => {
    for (const quest of Object.values(QUESTS)) {
      expect(questsOfVillager(quest.villager)).toContain(quest);
      const nodes = nodesOf(quest.villager);
      expect(nodes[quest.doneNode]).toBeDefined();
      if ("repeat" in quest) expect(nodes[quest.repeat.node]).toBeDefined();
      for (const stage of quest.stages) {
        expect(stageOf(quest, stage.id)).toBe(stage);
        expect(nodes[stage.node]).toBeDefined();
        for (const { item } of turnInsOf(stage))
          expect(ITEMS[item as keyof typeof ITEMS]).toBeDefined();
        for (const { item } of (stage as QuestStage).veinFinds ?? [])
          expect(ITEMS[item as keyof typeof ITEMS]).toBeDefined();
      }
      if ("repeat" in quest)
        expect(ITEMS[quest.repeat.turnIn.item]).toBeDefined();
    }
  });

  test("a villager's chain runs in table order, and the quest a player is on is its first not done with its repeats", () => {
    const at = (progresses: [string, { stage: string; turns: number }][]) =>
      currentQuestOf("odo", new Map(progresses));
    expect(at([])?.id).toBe("odoCopper");
    expect(at([["odoCopper", { stage: "fetch", turns: 0 }]])?.id).toBe(
      "odoCopper",
    );
    // The repeats keep the first quest current until they run out.
    expect(at([["odoCopper", { stage: QUEST_DONE, turns: 1 }]])?.id).toBe(
      "odoCopper",
    );
    expect(at([["odoCopper", { stage: QUEST_DONE, turns: 3 }]])?.id).toBe(
      "odoEssence",
    );
    expect(
      at([
        ["odoCopper", { stage: QUEST_DONE, turns: 3 }],
        ["odoEssence", { stage: "proof", turns: 0 }],
      ]),
    ).toBe(QUESTS.odoEssence);
    // Everything done, the chain ends on its last quest.
    expect(
      at([
        ["odoCopper", { stage: QUEST_DONE, turns: 3 }],
        ["odoEssence", { stage: QUEST_DONE, turns: 0 }],
      ])?.id,
    ).toBe("odoEssence");
  });

  test("a stage without a turn-in, and one with, both come off the tables", () => {
    const quest: Quest = {
      id: "test",
      title: "Test",
      villager: "odo",
      points: 1,
      stages: [
        { id: "asked", node: "greet", journal: "Asked." },
        {
          id: "brought",
          node: "quest",
          journal: "Brought.",
          turnIn: { item: "copperOre", count: 1 },
        },
      ],
      doneNode: "forge",
    };
    expect(stageOf(quest, "asked")?.turnIn).toBeUndefined();
    expect(stageOf(quest, "brought")?.turnIn).toEqual({
      item: "copperOre",
      count: 1,
    });
  });

  test("how far along a quest a player is comes off their quest ids and parallel stages", () => {
    const helped = {
      quests: ["odoCopper"],
      questStages: [QUEST_DONE],
    };
    expect(questStageOf(helped, "odoCopper")).toBe(QUEST_DONE);
    expect(questDoneOf(helped, "odoCopper")).toBe(true);
    expect(questDoneOf({ quests: [], questStages: [] }, "odoCopper")).toBe(
      false,
    );
    // A player without either field, as the old refusals' plain test objects are.
    expect(questDoneOf({}, "odoCopper")).toBe(false);
  });
});

const EMPTY_HANDS = { inventory: [], inventoryCounts: [] };

describe("the villager's conversation opens by the player's progress", () => {
  const at = (progresses: [string, { stage: string; turns: number }][]) =>
    openingNodeOf("odo", new Map(progresses), EMPTY_HANDS);

  test("not started, it opens with the villager's own start", () => {
    expect(at([])).toBe("greet");
    expect(openingNodeOf("marta", undefined, EMPTY_HANDS)).toBe("greet");
  });

  test("on a stage, it opens with that stage's node", () => {
    expect(at([["odoCopper", { stage: "fetch", turns: 0 }]])).toBe("quest");
    expect(
      at([
        ["odoCopper", { stage: QUEST_DONE, turns: 3 }],
        ["odoEssence", { stage: "proof", turns: 0 }],
      ]),
    ).toBe("proofQuest");
  });

  test("done, it opens with the repeats' node while turn-ins are left, and the forge's after", () => {
    const repeat = QUESTS.odoCopper.repeat!;
    expect(at([["odoCopper", { stage: QUEST_DONE, turns: 0 }]])).toBe(
      repeat.node,
    );
    expect(
      at([["odoCopper", { stage: QUEST_DONE, turns: repeat.turns }]]),
    ).toBe(QUESTS.odoCopper.doneNode);
    // The second quest, done, opens with the runes' node (#232).
    expect(
      at([
        ["odoCopper", { stage: QUEST_DONE, turns: repeat.turns }],
        ["odoEssence", { stage: QUEST_DONE, turns: 0 }],
      ]),
    ).toBe("runes");
  });

  test("while the chain's next quest waits to be offered, the last one done opens with its done node (#232)", () => {
    expect(at([["odoCopper", { stage: QUEST_DONE, turns: 3 }]])).toBe("forge");
  });
});

describe("the smithy's stations are Odo's to open", () => {
  /** Odo's quest done, as a player's quest ids and parallel stages hold it. */
  const helped = {
    tools: ["pickaxe", "hammer"],
    quests: ["odoCopper"],
    questStages: [QUEST_DONE],
  };
  const unhelped = { tools: ["pickaxe", "hammer"] };

  test("the furnace and anvil refuse a player who hasn't helped Odo first", () => {
    expect(stationRefusal("furnace", unhelped)).toBe(
      "You need to help Odo first.",
    );
    expect(stationRefusal("anvil", unhelped)).toBe(
      "You need to help Odo first.",
    );
    expect(stationRefusal("furnace", helped)).toBeUndefined();
    expect(stationRefusal("anvil", helped)).toBeUndefined();
  });

  test("the anvil's hammer is asked for before the quest, as it always was", () => {
    expect(stationRefusal("anvil", { tools: ["pickaxe"] })).toBe(
      "You need a hammer. The Blacksmith will give you one.",
    );
  });

  test("the range, fire and workbench need neither", () => {
    for (const station of ["range", "fire", "workbench"] as const)
      expect(stationRefusal(station, unhelped)).toBeUndefined();
  });

  test("the altar waits on Hollis's offering, Odo's help or not (Runestone Hollow spec §4)", () => {
    expect(stationRefusal("altar", unhelped)).toBe(
      "You need to help Hollis first.",
    );
    expect(
      stationRefusal("altar", {
        tools: [],
        quests: ["hollisRunes"],
        questStages: [QUEST_DONE],
      }),
    ).toBeUndefined();
  });
});

describe("the journal", () => {
  test("names the proof essences the player doesn't carry yet", () => {
    const proof = stageOf(QUESTS.odoEssence, "proof")!;
    const carrying = (...inventory: string[]) => ({
      inventory,
      inventoryCounts: inventory.map(() => 1),
    });
    expect(journalLine(proof, carrying("ironEssence"))).toBe(
      `${proof.journal} Still needed: Copper essence, Emberite essence.`,
    );
    expect(
      journalLine(
        proof,
        carrying("copperEssence", "ironEssence", "emberiteEssence"),
      ),
    ).toBe(`${proof.journal} You have them all.`);
  });
});

describe("Nessa's burial mound restoration", () => {
  test("it follows her first quest in the chain, which it needs done, with no skill or point requirement", () => {
    expect(questsOfVillager("shrineKeeper").map(({ id }) => id)).toEqual([
      "cairnsOffering",
      "cairnsRestoration",
    ]);
    expect(QUESTS.cairnsRestoration.needs).toMatchObject({
      quest: "cairnsOffering",
    });
  });

  test("mounds give fragments only while the stage is current and fewer than five are held", () => {
    const at = (stage: string, held: number) => ({
      quests: ["cairnsRestoration"],
      questStages: [stage],
      inventory: ["cairnstoneFragment"],
      inventoryCounts: [held],
    });
    expect(moundGatherRefusal(at("fragments", 4))).toBeUndefined();
    expect(moundGatherRefusal(at("fragments", 5))).toMatch(/all the fragments/);
    expect(moundGatherRefusal(at(QUEST_DONE, 0))).toMatch(/nothing/);
    expect(moundGatherRefusal({ inventory: [], inventoryCounts: [] })).toMatch(
      /nothing/,
    );
    expect(moundRestored(at(QUEST_DONE, 0))).toBe(true);
    expect(moundRestored(at("fragments", 0))).toBe(false);
  });
});
