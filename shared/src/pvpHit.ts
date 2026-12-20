import {
  defenderXpOf,
  playerDefenceOf,
  playerHit,
  type PlayerDefence,
} from "./combat.ts";
import type { GearSlot } from "./gear.ts";
import { magicHit } from "./magic.ts";
import { rangedHit } from "./ranged.ts";
import type { XpField } from "./skills.ts";
import type { Stance } from "./stances.ts";
import { playerStyleOf, type Style } from "./triangle.ts";

type Worn = Partial<Record<GearSlot, string>>;

/** A player attacking another player, flat, with everything any style's roll reads. */
export type PvpAttacker = Parameters<typeof playerHit>[0] &
  Parameters<typeof rangedHit>[0] &
  Parameters<typeof magicHit>[0] & { stance: Stance };

/** A player being attacked, flat, with what their defence and experience read. */
export type PvpTarget = {
  defenseXp: number;
  blockingXp: number;
  health: number;
} & Worn;

/** What one player hit on another did: the damage, whether it missed, whether a shield blocked it or it was critical, and each side's experience. */
export type PvpHit = {
  damage: number;
  /** Nothing landed: a miss or a block. A hit stopped by a duel's health floor deals 0 yet landed. */
  missed: boolean;
  blocked: boolean;
  critical: boolean;
  attackerXp: [XpField, number][];
  targetXp: [XpField, number][];
};

/**
 * One swing, shot or cast by `attacker` in `style` at another player (#472). The attacker rolls
 * as against an enemy, with the combat triangle read from the target's weapon in hand and their
 * own Might and Accuracy `boosts`. The target's side then applies as against an enemy's swing:
 * Avoidance with `avoidanceBonus`, a shield's block, armour and a ward, if `warded` against
 * `style`. The damage stops at the target's health. Experience is what each would get against
 * an enemy: the attacker's for the damage, the target's Defense and any Blocking.
 */
export function pvpHit(
  attacker: PvpAttacker,
  style: Style,
  boosts: { might: number; accuracy: number },
  target: PvpTarget,
  { avoidanceBonus, warded }: { avoidanceBonus: number; warded: boolean },
  random: () => number,
): PvpHit {
  const against = playerStyleOf(target);
  const defence: PlayerDefence = playerDefenceOf(
    target,
    avoidanceBonus,
    warded,
  );
  const { might, accuracy } = boosts;
  const { health } = target;
  const hit =
    style === "magic"
      ? magicHit(attacker, against, might, health, random, accuracy, defence)
      : style === "ranged"
        ? rangedHit(attacker, against, might, health, random, accuracy, defence)
        : playerHit(
            attacker,
            attacker.stance,
            against,
            might,
            health,
            random,
            accuracy,
            defence,
          );
  return {
    damage: hit.damage,
    missed: hit.landed === 0,
    blocked: hit.blocked,
    critical: hit.critical,
    attackerXp: hit.xp,
    targetXp: defenderXpOf(hit.landed, health, hit.blocked),
  };
}
