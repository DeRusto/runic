import { POTIONS, type PotionId, type Virtue } from "@runic/shared";

/** What one Virtue's size reads as in the Gear tab's units (#222). */
const VIRTUE_DOES: Record<Virtue, (amount: number) => string> = {
  might: (amount) => `+${amount} to your hit`,
  fortitude: (amount) => `+${amount}% max health`,
  avoidance: (amount) => `+${amount} to your Avoidance`,
};

/** What a potion's buff does, every Virtue it carries joined by commas (#222, #393). */
export const potionDoes = (potion: PotionId): string =>
  (Object.entries(POTIONS[potion].effects) as [Virtue, number][])
    .map(([virtue, amount]) => VIRTUE_DOES[virtue](amount))
    .join(", ");
