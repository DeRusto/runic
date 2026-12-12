import {
  ELITE_CRIT_CHANCE,
  ELITE_CRIT_MULTIPLIER,
  ELITE_LOOT_MULTIPLIER,
  ELITE_MAX_HIT_MULTIPLIER,
} from "./elites.ts";
import {
  ENEMIES,
  type BoneDrop,
  type EnemyKind,
  type LootCategoryRow,
  type LootItem,
} from "./enemies.ts";
import { armourPercentOf, type GearSlot } from "./gear.ts";
import {
  BLOCKING_XP_PER_BLOCK,
  DEFENSE_XP_PER_DAMAGE_TAKEN,
  DEFENSE_XP_PER_ENEMY_SWING,
  HEALTH_PER_HITPOINTS_LEVEL,
  PLAYER_CRIT_MULTIPLIER,
  XP_PER_DAMAGE_DEALT,
} from "./index.ts";
import { wardedDamage } from "./prayers.ts";
import { levelFor, type XpField } from "./skills.ts";
import { meleeXpOf, type Stance } from "./stances.ts";
import {
  avoidanceOf,
  blockOf,
  enemyHitChance,
  hitOf,
  landChanceOf,
} from "./stats.ts";
import { playerStyleOf, type Style } from "./triangle.ts";
import { improvedItem } from "./virtues.ts";

/** The tenths of a percent a dropped gear piece comes out improved: the odds a maker at the gate gets (#384). */
export const DROPPED_GEAR_IMPROVED_PER_MILLE = 40;

// Agility spec §1.
const BASE_CRIT_PER_THOUSAND = 100;
const CRIT_PER_THOUSAND_PER_LEVEL = 1;

/** Chance from 0 to 1 that a landed player hit is critical (Agility spec §1). */
export const playerCritChance = (agilityXp: number) =>
  (BASE_CRIT_PER_THOUSAND +
    (levelFor(agilityXp) - 1) * CRIT_PER_THOUSAND_PER_LEVEL) /
  1000;

type Worn = Partial<Record<GearSlot, string>>;

/** The damage of one swing, 0 for a miss: a hit is any whole number from 100 to `maxDamage`. */
function rollDamage(
  hitChance: number,
  maxDamage: number,
  random: () => number,
) {
  const min = HEALTH_PER_HITPOINTS_LEVEL;
  return random() < hitChance
    ? min + Math.floor(random() * (maxDamage - min + 1))
    : 0;
}

/** Experience for actual damage dealt, where 100 damage is one Hitpoints level. */
export const xpForDamage = (damage: number) =>
  Math.round((damage * XP_PER_DAMAGE_DEALT) / HEALTH_PER_HITPOINTS_LEVEL);

/**
 * One player attack with these hit stats at an enemy with `enemyHealth` left, melee or ranged.
 * The combat triangle moves the chance for a `style` attacker against an `against` target
 * (#271); it never touches the damage. Rolls the hit, its damage, then a critical. `mightBonus` is a Might potion's, added to the hit
 * like the gear's while its buff lasts (#222). `xp` is the attack's experience before any split:
 * 6 per 100 damage, rounded once, and none for overkill, as the damage is capped at the enemy's
 * health. `accuracyBonus` is an Accuracy prayer's points to land (Prayer spec §5).
 */
export function rollPlayerHit(
  { chance, max, gear }: { chance: number; max: number; gear: number },
  { style, against }: { style: Style; against: Style },
  agilityXp: number,
  mightBonus: number,
  enemyHealth: number,
  random: () => number,
  accuracyBonus = 0,
) {
  const rolled = rollDamage(
    landChanceOf(chance, style, against, accuracyBonus),
    max,
    random,
  );
  // Only on a hit, as 0 means a miss.
  const hit = rolled && rolled + gear + mightBonus;
  const critical = hit > 0 && random() < playerCritChance(agilityXp);
  const damage = Math.min(
    critical ? Math.round(hit * PLAYER_CRIT_MULTIPLIER) : hit,
    enemyHealth,
  );
  const xp = xpForDamage(damage);
  return { damage, critical, xp };
}

/**
 * One player swing at an enemy with `enemyHealth` left, which fights in `targetStyle` (see
 * `rollPlayerHit`). The melee
 * experience goes to Attack and Strength as `stance` splits it; Hitpoints gets the same amount
 * again.
 */
export function playerHit(
  player: { attackXp: number; strengthXp: number; agilityXp: number } & Worn,
  stance: Stance,
  targetStyle: Style,
  mightBonus: number,
  enemyHealth: number,
  random: () => number,
  accuracyBonus = 0,
) {
  const { damage, critical, xp } = rollPlayerHit(
    hitOf(player),
    { style: "melee", against: targetStyle },
    player.agilityXp,
    mightBonus,
    enemyHealth,
    random,
    accuracyBonus,
  );
  const { attackXp, strengthXp } = meleeXpOf(stance, xp);
  return {
    damage,
    critical,
    xp: [
      ["attackXp", attackXp],
      ["strengthXp", strengthXp],
      ["hitpointsXp", xp],
    ] as [XpField, number][],
  };
}

/**
 * One enemy swing at a player. Rolls the hit against the player's Avoidance plus
 * `avoidanceBonus` (an Avoidance potion's, #222), with the combat triangle read from the weapon
 * in the player's hand now (#271), then a block. `hit` is whether it hit at all,
 * blocked or not. An unblocked elite hit can crit before armour and the health cap.
 * Armour never turns a landed hit into 0. `warded` is whether the player's ward guards against
 * this enemy's style: it halves the hit after armour and leaves the rolls alone (Prayer spec §5).
 */
export function enemyHit(
  kind: EnemyKind,
  player: { defenseXp: number; blockingXp: number; health: number } & Worn,
  avoidanceBonus: number,
  random: () => number,
  elite = false,
  accuracyPenalty = 0,
  warded = false,
) {
  const avoidance = avoidanceOf(player);
  const { maxDamage } = ENEMIES[kind];
  const rolled = rollDamage(
    enemyHitChance(
      kind,
      avoidance.skill + avoidance.gear + avoidanceBonus,
      playerStyleOf(player),
      elite,
      accuracyPenalty,
    ),
    elite ? Math.round(maxDamage * ELITE_MAX_HIT_MULTIPLIER) : maxDamage,
    random,
  );
  const block = blockOf(player);
  const blocked =
    rolled > 0 && !!block && random() < block.shield + block.skill;
  const critical =
    elite && rolled > 0 && !blocked && random() < ELITE_CRIT_CHANCE;
  const landed = blocked
    ? 0
    : critical
      ? Math.round(rolled * ELITE_CRIT_MULTIPLIER)
      : rolled;
  const armoured =
    landed &&
    Math.max(1, Math.round((landed * (100 - armourPercentOf(player))) / 100));
  const taken = warded ? wardedDamage(armoured) : armoured;
  // From the hit before armour, so better armour doesn't slow Defense training.
  const defenseXp = Math.round(
    DEFENSE_XP_PER_ENEMY_SWING +
      (Math.min(landed, player.health) * DEFENSE_XP_PER_DAMAGE_TAKEN) /
        HEALTH_PER_HITPOINTS_LEVEL,
  );
  const xp: [XpField, number][] = [
    ...(blocked
      ? [["blockingXp", BLOCKING_XP_PER_BLOCK] as [XpField, number]]
      : []),
    ["defenseXp", defenseXp],
  ];
  return {
    damage: Math.min(taken, player.health),
    blocked,
    critical,
    hit: rolled > 0,
    xp,
  };
}

/** One item of loot one player won. A hoard is an elite beast's elite row piece, something caught in its hide or swallowed (#377). */
export type LootWon = {
  player: string;
  item: string;
  count: number;
  hoard?: true;
};

/** A whole number from `min` to `max`, inclusive; no roll when they match. */
const rollBetween = (min: number, max: number, random: () => number) =>
  min === max ? min : min + Math.floor(random() * (max - min + 1));

/** One item from a category, by weight; no roll for a category of one. */
function pick(items: readonly LootItem[], random: () => number) {
  if (items.length === 1) return items[0]!;
  const total = items.reduce((sum, { weight = 1 }) => sum + weight, 0);
  let left = random() * total;
  for (const item of items) {
    left -= item.weight ?? 1;
    if (left < 0) return item;
  }
  return items[items.length - 1]!;
}

/**
 * What each damager wins from a loot table, such as a dead enemy's: each player rolls the whole table, in
 * table order. Each of a category's picks rolls its chance, then an item by weight, then a count
 * from its range. A gear item then rolls whether it is improved (#384), except in a quest row, which quests match by plain id. A certain outcome (a chance of 1, one item, a fixed count) takes no roll, so
 * tables that change nothing replay the same rolls. Each damager then rolls for the enemy's
 * bone, if any. Elites double the picks on every ordinary loot row except quest rows, and always leave their bone if they have one.
 */
export function rollLoot(
  table: readonly LootCategoryRow[],
  damagers: Iterable<string>,
  random: () => number,
  bone?: BoneDrop,
  elite = false,
): LootWon[] {
  const won: LootWon[] = [];
  for (const player of damagers) {
    for (const { category, chance, picks = 1, items } of table) {
      const attempts =
        elite && category !== "quest" ? picks * ELITE_LOOT_MULTIPLIER : picks;
      for (let i = 0; i < attempts; i++) {
        if (chance < 1 && random() >= chance) continue;
        const { item, count: range = 1 } = pick(items, random);
        const [min, max] = typeof range === "number" ? [range, range] : range;
        const count = rollBetween(min, max, random);
        won.push({
          player,
          item:
            category === "quest"
              ? item
              : improvedItem(item, DROPPED_GEAR_IMPROVED_PER_MILLE, random),
          count,
        });
      }
    }
    if (bone && (elite || bone.chance === 1 || random() < bone.chance))
      won.push({ player, item: bone.item, count: 1 });
  }
  return won;
}
