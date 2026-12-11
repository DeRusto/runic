import { ArraySchema } from "@colyseus/schema";
import {
  addItems,
  cairnsOfferingOf,
  cairnsOfferingRefusal,
  collectStageOf,
  heldAnywhere,
  aTool,
  countOf,
  currentQuestOf,
  itemTag,
  offeringXp,
  openingNodeOf,
  QUEST_DONE,
  QUESTS,
  removeItems,
  stageOf,
  takeRefusal,
  turnInItems,
  turnInsOf,
  VILLAGERS,
  type EnemyKind,
  type ItemId,
  type Quest,
  type QuestId,
  type QuestProgress,
  type QuestStage,
  type QuestTurnIn,
  type Tool,
  type Villager,
  type VillagerId,
} from "@runic/shared";
import { awardQuestXp, completeQuest } from "./questRewards.ts";
import type { SyncedPlayer, World } from "./worldContext.ts";

/** Villagers' quests and the tools they hand over: starting, turning in and finishing (#231, #232). Each player's progress lives on their unsynced side, and the synced arrays copy it. */
export class Quests {
  // Damage credit is session-only. The enemies forget a player when they leave.
  private readonly acceptedAt = new WeakMap<QuestProgress, number>();

  constructor(private readonly world: World) {}

  giveTools(id: string, villager: VillagerId, given?: readonly Tool[]) {
    const player = this.world.state.players.get(id)!;
    const { name, tools = [] }: Villager = VILLAGERS[villager];
    const lacking = (given ?? tools).filter(
      (tool) => !player.tools.includes(tool),
    );
    if (!lacking.length) return;
    player.tools.push(...lacking);
    const line = `${name} gives you ${lacking.map(aTool).join(" and ")}.`;
    this.world.events.push({ type: "told", player: id, line });
  }

  /** Each quest's stage and repeat turn-ins done, for the save beside the xp columns (#231). */
  progressOf(id: string) {
    const player = this.world.player(id);
    return Object.fromEntries(
      [...player.quests].map((quest, at) => [
        quest,
        {
          stage: player.questStages[at]!,
          turns:
            this.world.unsyncedPlayers.get(id)?.quests.get(quest)?.turns ?? 0,
        },
      ]),
    );
  }

  /** Rewrites the player's synced quest arrays from their unsynced progress (#231). */
  private syncQuests(id: string) {
    const player = this.world.state.players.get(id)!;
    const quests = this.world.unsyncedPlayers.get(id)!.quests;
    player.quests = new ArraySchema(...quests.keys());
    player.questStages = new ArraySchema(
      ...[...quests.values()].map(({ stage }) => stage),
    );
  }

  /**
   * Runs the quest of this villager's chain that the player is on, for the choice picked:
   * starting it, or turning in the stage's or a repeat's items. False when what it asks for
   * isn't there yet, so the talk stays on the node (#231, #232).
   */
  advanceQuest(id: string, villager: VillagerId) {
    const quest = currentQuestOf(
      villager,
      this.world.unsyncedPlayers.get(id)!.quests,
    );
    if (!quest) return false;
    const player = this.world.state.players.get(id)!;
    const progress = this.world.unsyncedPlayers.get(id)!.quests.get(quest.id);
    return progress
      ? this.advanceStage(id, player, quest, progress)
      : this.startQuest(id, player, quest);
  }

  /** Sets the first stage and gives the work's tools once the player meets the quest's requirement. */
  private startQuest(id: string, player: SyncedPlayer, quest: Quest) {
    const { needs } = quest;
    if (
      needs &&
      ("points" in needs
        ? player.questPoints < needs.points
        : this.world.unsyncedPlayers.get(id)!.quests.get(needs.quest)?.stage !==
          QUEST_DONE)
    ) {
      this.world.events.push({ type: "told", player: id, line: needs.line });
      return false;
    }
    const progress = { stage: quest.stages[0]!.id, turns: 0 };
    this.world.unsynced(id).quests.set(quest.id, progress);
    this.acceptedAt.set(progress, this.world.state.tick);
    if (quest.gives) this.giveTools(id, quest.villager, quest.gives);
    this.syncQuests(id);
    return true;
  }

  /** Moves a started quest on one stage, taking its turn-in or a repeat's, and finishes it with its points. */
  private advanceStage(
    id: string,
    player: SyncedPlayer,
    quest: Quest,
    progress: { stage: string; turns: number },
  ) {
    if (progress.stage === QUEST_DONE) {
      const repeat = quest.repeat;
      if (!repeat || progress.turns >= repeat.turns) return false;
      if (!this.takeTurnIn(id, player, repeat.turnIn)) return false;
      progress.turns++;
      awardQuestXp(player, repeat.xpField, repeat.xp);
      return true;
    }
    const stage = stageOf(quest, progress.stage)!;
    if (stage.defeat || stage.shrineOffering) return false;
    if (!this.takeTurnIn(id, player, ...turnInsOf(stage))) return false;
    this.finishStage(id, player, quest, progress, stage);
    return true;
  }

  /**
   * Hands over the item a stage of another villager's quest waits on `villager` for, and moves
   * that stage on. False, keeping the talk on the node, when no stage waits on them or the
   * inventory has no room (village spec §10).
   */
  collect(id: string, villager: VillagerId) {
    const progresses = this.world.unsyncedPlayers.get(id)!.quests;
    const player = this.world.state.players.get(id)!;
    const waiting = collectStageOf(villager, progresses, player);
    if (!waiting) return false;
    const { quest, stage } = waiting;
    const { item } = stage.collect!;
    if (!heldAnywhere(item, player)) {
      const refusal = takeRefusal(item, player);
      if (refusal) {
        this.world.events.push({ type: "told", player: id, line: refusal });
        return false;
      }
      addItems(player.inventory, player.inventoryCounts, item, 1);
      const owner = VILLAGERS[quest.villager].name;
      this.world.events.push({
        type: "told",
        player: id,
        line: `${VILLAGERS[villager].name} hands you ${owner}'s ${itemTag(item)}.`,
        items: [item],
      });
    }
    if (!stage.turnIn)
      this.finishStage(id, player, quest, progresses.get(quest.id)!, stage);
    return true;
  }

  /** Moves the quest on from `stage`, its turn-in taken, and finishes it with its points and rewards after its last. */
  private finishStage(
    id: string,
    player: SyncedPlayer,
    quest: Quest,
    progress: QuestProgress,
    stage: QuestStage,
  ) {
    const next = quest.stages[quest.stages.indexOf(stage) + 1];
    if (next) progress.stage = next.id;
    else {
      progress.stage = QUEST_DONE;
      completeQuest(this.world, id, player, quest);
    }
    this.syncQuests(id);
  }

  /** Takes the quest bone and pays the usual offering experience before finishing the quest. */
  offerAtCairns(id: string) {
    const player = this.world.player(id);
    const refusal = cairnsOfferingRefusal(player);
    if (refusal) return void this.world.tell(id, refusal);

    const quest = QUESTS.cairnsOffering;
    const stage = cairnsOfferingOf(player)!;
    const bone = stage.shrineOffering!;
    removeItems(player.inventory, player.inventoryCounts, bone, 1);
    this.world.earnXp(player, "prayerXp", offeringXp(bone)!);
    this.finishStage(
      id,
      player,
      quest,
      this.world.unsynced(id).quests.get(quest.id)!,
      stage,
    );
  }

  /** Credits a defeat when the player damaged the enemy after accepting the quest. */
  creditDefeat(id: string, enemy: EnemyKind, lastDamageTick: number) {
    const player = this.world.state.players.get(id);
    const progresses = this.world.unsyncedPlayers.get(id)?.quests;
    if (!player || !progresses) return;
    for (const [questId, progress] of progresses) {
      if (lastDamageTick <= (this.acceptedAt.get(progress) ?? -1)) continue;
      if (!Object.hasOwn(QUESTS, questId)) continue;
      const quest = QUESTS[questId as QuestId];
      const stage = stageOf(quest, progress.stage);
      if (stage?.defeat === enemy)
        this.finishStage(id, player, quest, progress, stage);
    }
  }

  /** Takes every turn-in out of the inventory together, or none and says the first that's missing. */
  private takeTurnIn(
    id: string,
    player: SyncedPlayer,
    ...turnIns: QuestTurnIn[]
  ) {
    const toSpend = new Map<string, number>();
    for (const turnIn of turnIns) {
      let remaining = turnIn.count;
      for (const item of turnInItems(turnIn)) {
        const planned = toSpend.get(item) ?? 0;
        const taken = Math.min(remaining, countOf(item, player) - planned);
        toSpend.set(item, planned + taken);
        remaining -= taken;
      }
      if (remaining > 0) {
        const tag = itemTag(turnIn.item);
        this.world.events.push({
          type: "told",
          player: id,
          line:
            remaining === turnIn.count
              ? `You have no ${tag} to hand over.`
              : `You need ${remaining} more ${tag} to hand over.`,
          items: [turnIn.item],
        });
        return false;
      }
    }
    for (const [item, count] of toSpend)
      removeItems(player.inventory, player.inventoryCounts, item, count);
    return true;
  }

  /** The quest stages this player is on now. */
  private currentStages(id: string) {
    return [...this.world.unsyncedPlayers.get(id)!.quests].flatMap(
      ([questId, { stage }]) =>
        stageOf(QUESTS[questId as QuestId], stage) ?? [],
    );
  }

  /** Whether a stage this player is on still asks for more of `item` than they hold: its turn-in's count, or 1 for an item it only finds. */
  questWants(id: string, item: string) {
    const held = countOf(item as ItemId, this.world.state.players.get(id)!);
    return this.currentStages(id).some((stage) => {
      const asked = turnInsOf(stage).find((turnIn) => turnIn.item === item);
      const finds = stage.veinFinds?.some((roll) => roll.item === item);
      return (asked || finds) && held < (asked?.count ?? 1);
    });
  }

  /** The quest items a successful mine on a vein of `vein` gives this player, from the stages they're on, while each still wants more (Runestone Hollow spec §4). */
  questVeinFinds(id: string, vein: string) {
    return this.currentStages(id).flatMap((stage) =>
      (stage.veinFinds ?? []).flatMap((roll) =>
        roll.vein === vein &&
        this.questWants(id, roll.item) &&
        this.world.random() < roll.chance
          ? [roll.item]
          : [],
      ),
    );
  }

  /** The node this villager's conversation opens with: the chain's current quest's stage-appropriate one, or their own start (#231, #232). */
  openingNode(id: string, villager: VillagerId) {
    return openingNodeOf(
      villager,
      this.world.unsyncedPlayers.get(id)!.quests,
      this.world.state.players.get(id)!,
    );
  }
}
