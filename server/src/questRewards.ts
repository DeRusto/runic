import {
  addItems,
  addXp,
  COINS,
  identifyEssence,
  SKILLS,
  type Quest,
  type XpField,
} from "@runic/shared";
import type { SyncedPlayer, World } from "./worldContext.ts";

/** Quest experience earns no Mastery share (glossary: Mastery). */
export function awardQuestXp(player: SyncedPlayer, field: XpField, xp: number) {
  const before = player.skills[field];
  player.skills[field] = addXp(before, xp);
  return player.skills[field] - before;
}

/** Pays a quest's coins into the inventory, and onto the player's tile what doesn't fit. */
function payCoins(world: World, player: SyncedPlayer, coins: number) {
  const left = addItems(player.inventory, player.inventoryCounts, COINS, coins);
  if (left)
    world.groundItems.spawn(
      player,
      COINS,
      left,
      player.username,
      world.state.tick,
    );
}

/** Awards a quest just finished: its points, what it teaches, its experience and its coins, each said once. */
export function completeQuest(world: World, id: string, quest: Quest) {
  const player = world.state.players.get(id)!;
  player.questPoints += quest.points;
  // Odo's teaching sets the flag at once, and every strange material the player holds,
  // bank included, turns with it (#232).
  if (quest.teaches === "essence") {
    player.identifiesEssence = true;
    identifyEssence(player);
  }
  world.events.push({
    type: "told",
    player: id,
    line: `You finish ${quest.title}. You earn ${quest.points} quest point${quest.points === 1 ? "" : "s"}.`,
  });
  const earned = (quest.rewards ?? []).flatMap(({ xpField, xp }) => {
    const gained = awardQuestXp(player, xpField, xp);
    const [skill] = SKILLS.find(([, field]) => field === xpField)!;
    return gained ? [`${gained} ${skill} experience`] : [];
  });
  if (quest.coins) {
    payCoins(world, player, quest.coins);
    earned.push(`${quest.coins} coins`);
  }
  if (earned.length)
    world.events.push({
      type: "told",
      player: id,
      line: `You earn ${earned.join(" and ")}.`,
      ...(quest.coins ? { items: [COINS] } : {}),
    });
}
