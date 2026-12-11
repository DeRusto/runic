import {
  AVOIDANCE_POTION_POINTS,
  AVOIDANCE_TENTHS_PER_POINT,
  augmentationOf,
  fireOf,
  FORTITUDE_POTION_PERCENT,
  FOOD_HEALS,
  gateOf,
  gearOf,
  gearRefusal,
  GEMS,
  GOSSAMER_AVOIDANCE_TENTHS,
  heldOf,
  itemParts,
  makeRefusal,
  makingOf,
  materialLines,
  MIGHT_POTION_HIT,
  POTION_BUFF_TICKS,
  potionOf,
  RUNES,
  TICK_MS,
  TOOLS,
  virtueDoes,
  variantDoes,
  xpLines,
  type MakeItem,
  type PotionId,
  itemName,
  CURIOS,
  isCurio,
} from "@runic/shared";
import { tipLine } from "./tooltip.ts";

/** What a Delicious item's tooltip says under its kind (#221). */
const DELICIOUS_LINE = "Delicious: an extra healing tick for 60 seconds.";

/** What each potion's tooltip says drinking it does, for its buff's two minutes (#222). */
const POTION_LINE: Record<PotionId, string> = {
  mightPotion: `Drink: +${MIGHT_POTION_HIT} to your hit`,
  fortitudePotion: `Drink: +${FORTITUDE_POTION_PERCENT}% max health`,
  avoidancePotion: `Drink: +${AVOIDANCE_POTION_POINTS} to your Avoidance`,
};
const POTION_MINUTES = (POTION_BUFF_TICKS * TICK_MS) / 60_000;

/** The lines of an item's tooltip, top to bottom (spec §5). */
export type ItemTip = {
  name: string;
  quality: string;
  kind: string;
  stats: string[];
  virtue?: string;
  refusal?: string;
};

const SLOT_KINDS = {
  weapon: "Weapon",
  shield: "Shield",
  head: "Head armour",
  body: "Body armour",
  legs: "Leg armour",
  hands: "Hand armour",
  feet: "Foot armour",
  cape: "Cape",
  neck: "Amulet",
  ring: "Ring",
  ammo: "Ammo",
};

function kindOf(item: string) {
  const gear = gearOf(item);
  if (gear)
    return `${SLOT_KINDS[gear.slot]}, needs ${gateOf(item)!.skill} ${gear.level}`;
  if (potionOf(itemParts(item).base)) return "Potion";
  if (isCurio(itemParts(item).base)) return "Curio";
  const food = FOOD_HEALS.get(itemParts(item).base);
  if (food)
    return `Food, heals ${food.perTick * food.ticks} over ${food.ticks} ticks`;
  if ((TOOLS as readonly string[]).includes(item)) return "Tool";
  if (GEMS.includes(item)) return "Gem";
  if ((RUNES as readonly string[]).includes(item)) return "Rune";
  const fire = fireOf(item);
  return fire ? `Log, lights a fire at Firemaking ${fire.level}` : "Material";
}

/** `item`'s tip, with the refusal to equip it when `player` is given. */
export function itemTip(
  item: string,
  player?: Parameters<typeof gearRefusal>[1],
): ItemTip {
  const does = gearOf(item)?.does;
  const { base } = itemParts(item);
  const potion = potionOf(base);
  // A gossamer cloak's bonus is a stat of its own, under its cape's armour line (#217).
  const variant = variantDoes(item);
  return {
    name: itemName(item),
    quality: itemParts(item).quality,
    kind: kindOf(item),
    // The Gear tab's wording, ended like the Virtue line under it.
    stats: [
      ...(does
        ? [`${does}.`]
        : // A potion's drink line, then a Delicious food's own line (#221, #222).
          potion
          ? [`${POTION_LINE[potion]} for ${POTION_MINUTES} minutes.`]
          : itemParts(item).quality === "delicious"
            ? [DELICIOUS_LINE]
            : isCurio(base)
              ? [CURIOS[base].description]
              : []),
      ...(variant ? [variant] : []),
    ],
    virtue: virtueDoes(item),
    refusal: player && gearRefusal(item, player),
  };
}

/** A make's tip: what it makes with no Virtue, then its materials and experience, then why it can't be made (#225). */
export function recipeTip(
  item: MakeItem,
  player: Parameters<typeof makeRefusal>[1],
): ItemTip {
  const materials = materialLines(item)
    .map(
      ([material, count]) =>
        `${count} ${itemName(material)} (have ${heldOf(material, player)})`,
    )
    .join(", ");
  const xpLine = `${xpLines(item)[0]![1]} ${makingOf(item).skill} experience`;
  const augmentation = augmentationOf(item);
  const tip: ItemTip = augmentation
    ? {
        name: itemName(item),
        quality: "common",
        kind: SLOT_KINDS.cape,
        stats: [
          `Keeps the cape's Quality and Virtue, and adds ${
            GOSSAMER_AVOIDANCE_TENTHS / AVOIDANCE_TENTHS_PER_POINT
          } points of Avoidance.`,
        ],
      }
    : itemTip(item);
  return {
    ...tip,
    stats: [...tip.stats, materials, xpLine],
    refusal: makeRefusal(item, player),
  };
}

/** The tooltip's parts for `tip`, which the page styles by class. */
export function itemTipParts(tip: ItemTip) {
  const lines = tip.stats.map((stat) => tipLine(stat, "tip-stat"));
  if (tip.virtue) lines.push(tipLine(tip.virtue, `tip-stat ${tip.quality}`));
  return [
    tipLine(tip.name, `tip-name ${tip.quality}`),
    tipLine(tip.kind, "tip-kind"),
    ...(lines.length ? [document.createElement("hr"), ...lines] : []),
    ...(tip.refusal ? [tipLine(tip.refusal, "tip-refusal")] : []),
  ];
}
