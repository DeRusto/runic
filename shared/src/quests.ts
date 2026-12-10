import { VILLAGERS, type VillagerId } from "./dialogue.ts";
import type { EnemyKind } from "./enemies.ts";
import {
  itemName,
  takeRefusal,
  type HasInventory,
  type ItemId,
} from "./items.ts";
import { countOf } from "./making.ts";
import type { Tile, VeinKind } from "./region.ts";
import type { XpField } from "./skills.ts";
import type { Tool } from "./tools.ts";

/** What a stage's turn-in asks the player to hand over: the item and how many of it. */
export type QuestTurnIn = {
  item: ItemId;
  count: number;
  /** An exact inventory id that can make up the balance after spending `item`. */
  alsoAccepts?: string;
};

/** Accepted inventory ids in the order the villager spends them. */
export const turnInItems = ({ item, alsoAccepts }: QuestTurnIn) =>
  alsoAccepts ? [item, alsoAccepts] : [item];

/** The number of accepted items the player holds across all their stacks. */
const turnInCount = (turnIn: QuestTurnIn, player: HasInventory) =>
  turnInItems(turnIn).reduce((held, item) => held + countOf(item, player), 0);

/** A quest item mining gives while its stage is current: each successful mine on a vein of `vein` has `chance` to give `item`, while the player holds fewer than the stage asks for. */
export type QuestVeinFind = { vein: VeinKind; item: ItemId; chance: number };

/** One step of a quest, with its dialogue, journal entry and any objective. */
export type QuestStage = {
  id: string;
  /** The villager node whose choices this stage's conversation opens with. */
  node: string;
  /** What the journal shows while the player is on this stage. */
  journal: string;
  /** One or more items the player hands over together to finish this stage. */
  turnIn?: QuestTurnIn | readonly QuestTurnIn[];
  /** The quest items mining gives while this stage is current. */
  veinFinds?: readonly QuestVeinFind[];
  /** The quest item a click on a burial mound gives while this stage is current, until the player holds as many as the turn-in asks. */
  moundFind?: ItemId;
  /** The enemy whose defeat advances this stage for players who damaged it. */
  defeat?: EnemyKind;
  /** A bone the player offers at the Cairns shrine to finish this stage. */
  shrineOffering?: "heavyBones";
  /** Another villager who hands the player `item` from their own `node` while this stage is current; a stage without a turn-in then moves on, and one that turns the item in has it handed over again if lost (village spec §10). */
  collect?: QuestCollect;
};

/** An item another villager hands over for a quest stage, and the node their conversation opens with while it waits. */
export type QuestCollect = { villager: VillagerId; node: string; item: ItemId };

/** A stage's turn-in as a list, empty when it has none. */
export const turnInsOf = ({ turnIn }: QuestStage): readonly QuestTurnIn[] =>
  turnIn === undefined ? [] : "item" in turnIn ? [turnIn] : turnIn;

/** The chance a successful mine gives one of Odo's proof pieces while he asks for it. */
export const PROOF_ESSENCE_CHANCE = 0.2;

/** The turn-ins a villager still takes after their quest is done, each paying experience (#75's repeatable reward). */
export type QuestRepeat = {
  /** The node the conversation opens with while turn-ins are left. */
  node: string;
  /** How many turn-ins the villager takes in all, beyond the quest's own. */
  turns: number;
  turnIn: QuestTurnIn;
  /** The experience each turn-in pays, and the skill it pays. */
  xp: number;
  xpField: XpField;
};

/** A quest, as data: its stages, its points, and the nodes its villager opens with on the way through. */
export type Quest = {
  /** The id saves and state key progress by, as the table's key names. */
  id: string;
  /** The title the journal shows. */
  title: string;
  /** The villager who gives the quest and takes its turn-ins. */
  villager: VillagerId;
  /** The quest points finishing it awards. */
  points: number;
  /** The skill experience paid once on completion. */
  rewards?: readonly { xpField: XpField; xp: number }[];
  /** The coins paid once on completion. */
  coins?: number;
  /** The tools the villager hands over when the quest starts, for the work it asks. */
  gives?: readonly Tool[];
  /** What finishing the quest teaches at once, whose rule it turns on (#232): essence identification so far. */
  teaches?: "essence";
  /** The completed quest or quest point total needed to start, with the refusal shown until then. */
  needs?: ({ quest: string } | { points: number }) & { line: string };
  stages: QuestStage[];
  repeat?: QuestRepeat;
  /** The node the conversation opens with once the quest and its turn-ins are all done. */
  doneNode: string;
};

/** Aldous hands over Marta's parcel. */
const MARTAS_PARCEL: QuestCollect = {
  villager: "aldous",
  node: "parcel",
  item: "parcel",
};

const CAIRN_WARDEN_DEFEATS = 3;

/** The cairnstone fragment Nessa asks for, chipped from the burial mounds. */
export const CAIRNSTONE_FRAGMENT = "cairnstoneFragment";
const FRAGMENTS_ASKED = 5;

/** The damaged burial mound in the Cairns, one of its mounds, which Nessa's second quest restores for the player who finishes it. */
export const DAMAGED_MOUND: Tile = { x: 72, y: 9 };

/** Every quest, by id. Add one by adding a row (#231). */
export const QUESTS = {
  // The Blacksmith's quest, wired from the owner's prototype lines (#195, #231). Odo asks for
  // a copper ore, hands over a pickaxe for the work, and his forge opens for the quest done;
  // three more ores after that pay Mining, for what he teaches about the veins (#75).
  odoCopper: {
    id: "odoCopper",
    title: "Ore for the forge",
    villager: "odo",
    points: 1,
    gives: ["pickaxe"],
    stages: [
      {
        id: "fetch",
        node: "quest",
        journal: "Odo wants one copper ore from the vein past the east road.",
        turnIn: { item: "copperOre", count: 1 },
      },
    ],
    repeat: {
      node: "repeat",
      turns: 3,
      turnIn: { item: "copperOre", count: 1 },
      // Twice what mining the ore itself pays (spec §3), for Odo's teaching.
      xp: 12,
      xpField: "miningXp",
    },
    doneNode: "forge",
  },
  // The identification chain's second quest (#232): a strange material for Odo to name, then
  // proof it comes from every vein, as one essence from each tier that mining gives only while he
  // asks for it (Runestone Hollow spec §4). Finishing it teaches identification, which turns what
  // the player holds into rune essence and unmasks the veins' drops from then on.
  odoEssence: {
    id: "odoEssence",
    title: "The strange material",
    villager: "odo",
    points: 1,
    teaches: "essence",
    stages: [
      {
        id: "essence",
        node: "essenceQuest",
        journal: "Odo wants a look at the strange material the veins give.",
        turnIn: { item: "strangeMaterial", count: 1 },
      },
      {
        id: "proof",
        node: "proofQuest",
        journal:
          "Odo wants proof: a copper essence, an iron essence and an emberite essence, mined from their veins.",
        turnIn: [
          { item: "copperEssence", count: 1 },
          { item: "ironEssence", count: 1 },
          { item: "emberiteEssence", count: 1 },
        ],
        veinFinds: [
          {
            vein: "copper",
            item: "copperEssence",
            chance: PROOF_ESSENCE_CHANCE,
          },
          { vein: "iron", item: "ironEssence", chance: PROOF_ESSENCE_CHANCE },
          {
            vein: "emberite",
            item: "emberiteEssence",
            chance: PROOF_ESSENCE_CHANCE,
          },
        ],
      },
    ],
    doneNode: "runes",
  },
  // Runestone Hollow's quest (spec §4): Hollis opens the altar to a player who already knows
  // essence from Odo, once they bring Hollow essence from the essence rocks and a Skeleton
  // Mage's bone sigil. Hollow essence comes only while this stage runs, until five are held.
  hollisRunes: {
    id: "hollisRunes",
    title: "The stones remember",
    villager: "hollis",
    points: 1,
    needs: {
      quest: "odoEssence",
      line: "Hollis looks through you. Learn to know essence first: the Blacksmith can teach it.",
    },
    stages: [
      {
        id: "offering",
        node: "offeringQuest",
        journal:
          "Hollis wants five Hollow essence from the essence rocks and a bone sigil from a Skeleton Mage.",
        turnIn: [
          { item: "hollowEssence", count: 5 },
          { item: "boneSigil", count: 1 },
        ],
        veinFinds: [{ vein: "essence", item: "hollowEssence", chance: 0.25 }],
      },
    ],
    doneNode: "keeper",
  },
  // Marta's delivery (village spec §10): Aldous hands over the parcel, and Marta takes it back.
  martaDelivery: {
    id: "martaDelivery",
    title: "Marta's missing delivery",
    villager: "marta",
    points: 1,
    coins: 25,
    stages: [
      {
        id: "collect",
        node: "parcelWait",
        journal:
          "Marta's delivery never reached her store. Ask Aldous at the bank whether he has it.",
        collect: MARTAS_PARCEL,
      },
      {
        id: "return",
        node: "parcelReturn",
        journal: "Take the parcel back to Marta at the general store.",
        turnIn: { item: "parcel", count: 1 },
        collect: MARTAS_PARCEL,
      },
    ],
    doneNode: "deliveryDone",
  },
  // Tamsin's Lake quest (village spec §8).
  tamsinSupper: {
    id: "tamsinSupper",
    title: "Supper on the shore",
    villager: "tamsin",
    points: 1,
    rewards: [
      { xpField: "fishingXp", xp: 50 },
      { xpField: "cookingXp", xp: 50 },
    ],
    needs: { points: 2, line: "You need 2 quest points to help Tamsin." },
    stages: [
      {
        id: "catch",
        node: "catch",
        journal: "Bring Tamsin three raw perch so she can check the catch.",
        turnIn: { item: "perch", count: 3 },
      },
      {
        id: "meal",
        node: "meal",
        journal:
          "Bring Tamsin three cooked perch for supper. Ordinary and Delicious perch both count.",
        turnIn: {
          item: "cookedPerch",
          count: 3,
          alsoAccepts: "cookedPerch:delicious",
        },
      },
    ],
    doneNode: "supperDone",
  },
  // Bram's Thicket quest (village spec §9).
  bramTrail: {
    id: "bramTrail",
    title: "Blazing the trail",
    villager: "bram",
    points: 1,
    rewards: [
      { xpField: "woodcuttingXp", xp: 50 },
      { xpField: "craftingXp", xp: 50 },
    ],
    needs: { points: 3, line: "You need 3 quest points to help Bram." },
    stages: [
      {
        id: "markers",
        node: "markers",
        journal:
          "Bring Bram three birch logs for new trail markers. Birch grows along the thicket.",
        turnIn: { item: "birchLog", count: 3 },
      },
      {
        id: "torches",
        node: "torches",
        journal:
          "Bring Bram two torches to light the trail. Make them at the workbench from a birch log and a rope.",
        turnIn: { item: "torch", count: 2 },
      },
    ],
    doneNode: "trailDone",
  },
  // Nessa keeps the Cairns shrine (Prayer spec §4).
  cairnsOffering: {
    id: "cairnsOffering",
    title: "Rest for the wardens",
    villager: "shrineKeeper",
    points: 1,
    rewards: [{ xpField: "prayerXp", xp: 100 }],
    needs: {
      points: 4,
      line: "You need 4 quest points to help the shrine keeper.",
    },
    stages: [
      ...Array.from(
        { length: CAIRN_WARDEN_DEFEATS },
        (_, defeated): QuestStage => ({
          id: `wardens${defeated}`,
          node: "wardens",
          journal: `Help defeat three Cairn wardens (${defeated}/${CAIRN_WARDEN_DEFEATS}).`,
          defeat: "cairnWarden",
        }),
      ),
      {
        id: "shrineOffering",
        node: "shrineOffering",
        journal: "Offer one heavy bone at the Cairns shrine.",
        shrineOffering: "heavyBones",
      },
    ],
    doneNode: "cairnsDone",
  },
  // Nessa's second quest: fragments from the mounds mend the damaged one (#372).
  cairnsRestoration: {
    id: "cairnsRestoration",
    title: "Mending the mound",
    villager: "shrineKeeper",
    points: 1,
    rewards: [{ xpField: "prayerXp", xp: 100 }],
    needs: {
      quest: "cairnsOffering",
      line: "Finish resting the wardens before you help mend the mound.",
    },
    stages: [
      {
        id: "fragments",
        node: "fragments",
        journal: `Gather ${FRAGMENTS_ASKED} cairnstone fragments from the burial mounds in the Cairns and bring them to Nessa.`,
        turnIn: { item: CAIRNSTONE_FRAGMENT, count: FRAGMENTS_ASKED },
        moundFind: CAIRNSTONE_FRAGMENT,
      },
    ],
    doneNode: "restoredDone",
  },
} as const satisfies Record<string, Quest>;
export type QuestId = keyof typeof QUESTS;

/**
 * The villager who hands over each item a quest stage collects. A drop or a death loses such an
 * item rather than leaving it on the ground, so a lost one fetched again can never make a spare
 * (village spec §10).
 */
export const COLLECTED_FROM: ReadonlyMap<string, VillagerId> = new Map(
  Object.values(QUESTS).flatMap(({ stages }: Quest) =>
    stages.flatMap(({ collect }) =>
      collect ? [[collect.item, collect.villager] as const] : [],
    ),
  ),
);

/** A quest's stage string once it is finished. */
export const QUEST_DONE = "done";

/** One quest's per-player progress: the stage's id, or "done", and the repeat turn-ins done. */
export type QuestProgress = { stage: string; turns: number };

/** A villager's quests, in table order, which their chain runs in (#231, #232). */
export const questsOfVillager = (villager: VillagerId): Quest[] =>
  Object.values(QUESTS).filter((quest) => quest.villager === villager);

/**
 * The quest of `villager`'s chain a player with this progress is on: the first not yet done
 * with its repeats, or the chain's last once everything is (#231, #232). It is the quest a
 * "quest" choice runs, and the one whose stage the conversation opens with.
 */
export function currentQuestOf(
  villager: VillagerId,
  progresses?: ReadonlyMap<string, QuestProgress>,
): Quest | undefined {
  const chain = questsOfVillager(villager);
  if (!chain.length) return undefined;
  const spent = (quest: Quest, progress?: QuestProgress) =>
    progress !== undefined &&
    progress.stage === QUEST_DONE &&
    progress.turns >= (quest.repeat?.turns ?? 0);
  return (
    chain.find((quest) => !spent(quest, progresses?.get(quest.id))) ??
    chain[chain.length - 1]!
  );
}

/** The stage of `quest` this progress names, or undefined when the quest is done or the stage isn't one of its stages. */
export const stageOf = (quest: Quest, stage?: string) =>
  quest.stages.find((entry) => entry.id === stage);

/**
 * How far along `quest` this player is, read from their quest ids and the parallel stages,
 * or undefined when they haven't started it. A player without either field has none.
 */
export function questStageOf(
  player: { quests?: Iterable<unknown>; questStages?: Iterable<unknown> },
  quest: QuestId,
) {
  const at = [...(player.quests ?? [])].indexOf(quest);
  return at < 0
    ? undefined
    : ([...(player.questStages ?? [])][at] as string | undefined);
}

/** The Cairns quest stage that asks for an offering, if it is current. */
export function cairnsOfferingOf(player: Parameters<typeof questStageOf>[0]) {
  const stage = stageOf(
    QUESTS.cairnsOffering,
    questStageOf(player, "cairnsOffering"),
  );
  return stage?.shrineOffering ? stage : undefined;
}

/** Why the current Cairns quest offering cannot go ahead. */
export function cairnsOfferingRefusal(
  player: HasInventory & Parameters<typeof questStageOf>[0],
) {
  const bone = cairnsOfferingOf(player)?.shrineOffering;
  if (!bone) return "You have no quest offering to make here.";
  if (!countOf(bone, player))
    return "You need one heavy bone for the quest offering.";
}

/** Why a click on a burial mound gives this player no fragment, or undefined when it gives one. */
export function moundGatherRefusal(
  player: HasInventory & Parameters<typeof questStageOf>[0],
) {
  const stage = stageOf(
    QUESTS.cairnsRestoration,
    questStageOf(player, "cairnsRestoration"),
  );
  const item = stage?.moundFind;
  if (!item) return "The mound gives you nothing.";
  if (countOf(item, player) >= turnInsOf(stage)[0]!.count)
    return "You already have all the fragments Nessa asked for.";
  return takeRefusal(item, player);
}

/** Whether the damaged mound stands restored for this player, who finished Nessa's second quest. */
export const moundRestored = (player: Parameters<typeof questStageOf>[0]) =>
  questStageOf(player, "cairnsRestoration") === QUEST_DONE;

/** Whether this player has finished `quest`. */
export const questDoneOf = (
  player: Parameters<typeof questStageOf>[0],
  quest: QuestId,
) => questStageOf(player, quest) === QUEST_DONE;

/** The node `villager`'s conversation opens with for a player at `progresses`: the node of a stage waiting on them to hand an item over, then the current quest's stage-appropriate node, or their own start when they give no quest or it isn't started (#231). While the current quest waits to be offered, the last quest before it that has progress opens with its done node (#232). */
export function openingNodeOf(
  villager: VillagerId,
  progresses: ReadonlyMap<string, QuestProgress> | undefined,
  player: HasHoldings,
): string {
  const collect = collectStageOf(villager, progresses, player);
  if (collect) return collect.stage.collect!.node;
  const quest = currentQuestOf(villager, progresses);
  if (!quest) return VILLAGERS[villager].start;
  const progress = progresses?.get(quest.id);
  if (progress) {
    if (progress.stage === QUEST_DONE)
      return progress.turns < (quest.repeat?.turns ?? 0)
        ? quest.repeat!.node
        : quest.doneNode;
    return stageOf(quest, progress.stage)?.node ?? VILLAGERS[villager].start;
  }
  const chain = questsOfVillager(villager);
  const earlier = chain
    .slice(0, chain.indexOf(quest))
    .filter((quest) => progresses?.has(quest.id))
    .at(-1);
  return earlier?.doneNode ?? VILLAGERS[villager].start;
}

/** Where a player keeps items: the inventory, and the bank when it is known. */
export type HasHoldings = HasInventory & {
  bank?: Iterable<string>;
  bankCounts?: Iterable<number>;
};

/** How many of `item` the player holds in the inventory and the bank together. */
export const heldAnywhere = (item: string, player: HasHoldings) =>
  countOf(item, player) +
  countOf(item, {
    inventory: player.bank ?? [],
    inventoryCounts: player.bankCounts ?? [],
  });

/**
 * The stage of a started quest that waits on `villager` to hand its item over, with its quest,
 * or undefined when none does. A stage that turns the item in waits only while the player holds
 * none anywhere, so a lost one can be fetched again and a kept one can't be doubled (village spec §10).
 */
export function collectStageOf(
  villager: VillagerId,
  progresses: ReadonlyMap<string, QuestProgress> | undefined,
  player: HasHoldings,
) {
  for (const [id, { stage }] of progresses ?? []) {
    const quest: Quest = QUESTS[id as QuestId];
    const current = stageOf(quest, stage);
    const collect = current?.collect;
    if (collect?.villager !== villager) continue;
    if (!current!.turnIn || !heldAnywhere(collect.item, player))
      return { quest, stage: current! };
  }
  return undefined;
}

/** A stage's journal text, and for a stage of several turn-ins the ones the player doesn't carry yet (Runestone Hollow spec §4). */
export function journalLine(stage: QuestStage, player: HasInventory) {
  const turnIns = turnInsOf(stage);
  if (turnIns.length < 2) return stage.journal;
  const missing = turnIns
    .filter((turnIn) => turnInCount(turnIn, player) < turnIn.count)
    .map(({ item }) => itemName(item));
  return missing.length
    ? `${stage.journal} Still needed: ${missing.join(", ")}.`
    : `${stage.journal} You have them all.`;
}
