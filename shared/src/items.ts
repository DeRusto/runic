import { CURIOS, type CurioId } from "./curios.ts";
import { EMPTY_SLOT } from "./index.ts";

/** How many of one material or food fit in a slot (spec §4). */
export const STACK_SIZE = 20;
const STACKS = { stack: STACK_SIZE };
const SINGLE = { stack: 1 };
/** Arrows, throwing knives and runes are small and spent in fights, so a slot holds many (owner, 2026-11-27). */
const AMMO = { stack: 200 };
/** Curios stack and bank like a material (#382). */
const CURIO_STACKS = Object.fromEntries(
  Object.keys(CURIOS).map((curio) => [curio, STACKS]),
) as Record<CurioId, typeof STACKS>;

/** Every item, by the id saves and state hold. `berry` and `herb` are in existing saves, so they can't change (spec §6). */
export const ITEMS = {
  berry: STACKS,
  herb: STACKS,
  emberbone: STACKS,
  bones: STACKS,
  heavyBones: STACKS,
  /** Finds from veins (spec §3): tin from Copper and Iron, coal from Iron, a gem from Emberite. */
  tin: STACKS,
  coal: STACKS,
  ashstone: STACKS,
  cinderglass: STACKS,
  heartflame: STACKS,
  /** The Grimfells' Duskite vein (#386): its ore, the bluestone it gives on half its mines, and its three gems. */
  duskiteOre: STACKS,
  bluestone: STACKS,
  murkstone: STACKS,
  gloamglass: STACKS,
  nightheart: STACKS,
  /** #232's essence find, which every vein rolls: a strange material until the player identifies it, then rune essence. */
  strangeMaterial: STACKS,
  runeEssence: STACKS,
  /** Odo's proof: one from each vein tier, which a mine gives only while his essence quest asks for it. */
  copperEssence: STACKS,
  ironEssence: STACKS,
  emberiteEssence: STACKS,
  /** Hollis's offering (Runestone Hollow spec §4): essence rocks give Hollow essence only while the quest asks for it, and a Skeleton Mage drops its bone sigil only to a player it's asked of. */
  hollowEssence: STACKS,
  boneSigil: STACKS,
  /** Nessa's burial mound restoration: chipped from the mounds in the Cairns while her quest asks for them. */
  cairnstoneFragment: STACKS,
  /** Marta's missing delivery, which Aldous hands over while her quest asks for it. */
  parcel: SINGLE,
  /** #232's four elemental runes, made from one rune essence each at the altar. */
  airRune: AMMO,
  waterRune: AMMO,
  earthRune: AMMO,
  fireRune: AMMO,
  /** Magic's two spell runes (Magic spec §4), made from rune essence at the altar like the elementals. */
  focusRune: AMMO,
  furyRune: AMMO,
  copperOre: STACKS,
  copperBar: STACKS,
  copperSword: SINGLE,
  copperShield: SINGLE,
  copperHelmet: SINGLE,
  copperChestplate: SINGLE,
  copperLeggings: SINGLE,
  bronzeBar: STACKS,
  bronzeSword: SINGLE,
  bronzeShield: SINGLE,
  bronzeHelmet: SINGLE,
  bronzeChestplate: SINGLE,
  bronzeLeggings: SINGLE,
  ironOre: STACKS,
  ironBar: STACKS,
  ironSword: SINGLE,
  ironShield: SINGLE,
  ironHelmet: SINGLE,
  ironChestplate: SINGLE,
  ironLeggings: SINGLE,
  steelBar: STACKS,
  steelSword: SINGLE,
  steelShield: SINGLE,
  steelHelmet: SINGLE,
  steelChestplate: SINGLE,
  steelLeggings: SINGLE,
  emberiteOre: STACKS,
  emberiteBar: STACKS,
  emberiteSword: SINGLE,
  emberiteShield: SINGLE,
  brightemberShield: SINGLE,
  duskiteShield: SINGLE,
  emberiteHelmet: SINGLE,
  brightemberHelmet: SINGLE,
  duskiteHelmet: SINGLE,
  emberiteChestplate: SINGLE,
  brightemberChestplate: SINGLE,
  duskiteChestplate: SINGLE,
  emberiteLeggings: SINGLE,
  brightemberLeggings: SINGLE,
  duskiteLeggings: SINGLE,
  brightemberBar: STACKS,
  brightemberSword: SINGLE,
  duskiteBar: STACKS,
  duskiteSword: SINGLE,
  /** From trees (#208). Processing uses them from Phase 6. */
  birchLog: STACKS,
  oakLog: STACKS,
  charwoodLog: STACKS,
  /** The Grimfells' Greypine tree's log (#388). */
  greypineLog: STACKS,
  /** The Herblaw potion plants (#222), each from its own bush. The base herb is Cooking material, not a potion plant. */
  dewpetal: STACKS,
  nightbloom: STACKS,
  emberbloom: STACKS,
  /** The Wilderness herb (#393), picked in the deep band only. */
  bloodthorn: STACKS,
  /** The Saltfen's marsh plant (#397), mixed into a finished Virtue potion. */
  brinewort: STACKS,
  /** Holds one potion while it's mixed (#222). */
  vial: STACKS,
  /** The Virtue potions (#222), mixed anywhere from a vial and a plant. */
  mightPotion: STACKS,
  fortitudePotion: STACKS,
  avoidancePotion: STACKS,
  /** The Wilderness potion (#393): all three Virtues at once, above every safe potion. */
  bloodthornPotion: STACKS,
  /** A Virtue potion mixed with a Brinewort (#397): the same Virtue, larger. */
  strongMightPotion: STACKS,
  strongFortitudePotion: STACKS,
  strongAvoidancePotion: STACKS,
  /** A Spider leaves 1 or 2 every kill, for each player who damaged it (#272). */
  spiderSilk: STACKS,
  /** #238's three docile creatures' hides, one per winner every kill: Tarn Ox's, Bristleback's and Cinderhorn's. */
  tarnHide: STACKS,
  bristleHide: STACKS,
  cinderHide: STACKS,
  /** The Scree Ram's hide, one per winner every kill (#390). */
  screeHide: STACKS,
  saltbackHide: STACKS,
  briarwolfHide: STACKS,
  /** Crafting's utilities (#225), dormant until Agility's shortcuts and dark places want them. */
  rope: STACKS,
  torch: STACKS,
  /** #217's capes, three Virtues to a tier, which Leatherworking will make and Crafting augments. */
  copperMightCape: SINGLE,
  copperFortitudeCape: SINGLE,
  copperAvoidanceCape: SINGLE,
  bronzeMightCape: SINGLE,
  bronzeFortitudeCape: SINGLE,
  bronzeAvoidanceCape: SINGLE,
  ironMightCape: SINGLE,
  ironFortitudeCape: SINGLE,
  ironAvoidanceCape: SINGLE,
  steelMightCape: SINGLE,
  steelFortitudeCape: SINGLE,
  steelAvoidanceCape: SINGLE,
  emberiteMightCape: SINGLE,
  brightemberMightCape: SINGLE,
  duskiteMightCape: SINGLE,
  emberiteFortitudeCape: SINGLE,
  brightemberFortitudeCape: SINGLE,
  duskiteFortitudeCape: SINGLE,
  emberiteAvoidanceCape: SINGLE,
  brightemberAvoidanceCape: SINGLE,
  duskiteAvoidanceCape: SINGLE,
  /** Fletching's stock (#228), from a log, a bar and the store's feathers. */
  arrowShaft: STACKS,
  feather: STACKS,
  copperArrowhead: STACKS,
  bronzeArrowhead: STACKS,
  ironArrowhead: STACKS,
  steelArrowhead: STACKS,
  emberiteArrowhead: STACKS,
  brightemberArrowhead: STACKS,
  duskiteArrowhead: STACKS,
  copperArrow: AMMO,
  bronzeArrow: AMMO,
  ironArrow: AMMO,
  steelArrow: AMMO,
  emberiteArrow: AMMO,
  brightemberArrow: AMMO,
  duskiteArrow: AMMO,
  /** #228's throwing knives, stackables for now: Phase 8 gives combat meaning and decides what a throw spends. */
  copperThrowingKnife: AMMO,
  bronzeThrowingKnife: AMMO,
  ironThrowingKnife: AMMO,
  steelThrowingKnife: AMMO,
  emberiteThrowingKnife: AMMO,
  brightemberThrowingKnife: AMMO,
  duskiteThrowingKnife: AMMO,
  /** #228's bows, the first weapons without a blade. */
  birchBow: SINGLE,
  oakBow: SINGLE,
  charwoodBow: SINGLE,
  greypineBow: SINGLE,
  /** Crafting's staves (Magic spec §2), weapons gated on Magic. */
  birchStaff: SINGLE,
  oakStaff: SINGLE,
  charwoodStaff: SINGLE,
  greypineStaff: SINGLE,
  /** #238's Leatherworking pieces: the hands of every tier, on their own armour line. */
  copperGloves: SINGLE,
  bronzeGloves: SINGLE,
  ironGloves: SINGLE,
  steelGloves: SINGLE,
  emberiteGloves: SINGLE,
  brightemberGloves: SINGLE,
  duskiteGloves: SINGLE,
  saltbackGloves: SINGLE,
  /** #238's Leatherworking pieces: the feet of every tier, on the helmet's armour line. */
  copperBoots: SINGLE,
  bronzeBoots: SINGLE,
  ironBoots: SINGLE,
  steelBoots: SINGLE,
  emberiteBoots: SINGLE,
  brightemberBoots: SINGLE,
  duskiteBoots: SINGLE,
  saltbackBoots: SINGLE,
  /** #238's Jewelsmithing pieces: the necks of every tier, an amulet of Avoidance. */
  copperAmulet: SINGLE,
  bronzeAmulet: SINGLE,
  ironAmulet: SINGLE,
  steelAmulet: SINGLE,
  emberiteAmulet: SINGLE,
  brightemberAmulet: SINGLE,
  duskiteAmulet: SINGLE,
  /** #238's Jewelsmithing pieces: the rings of every tier, Accuracy added to the wearer's chance to hit. */
  copperRing: SINGLE,
  bronzeRing: SINGLE,
  ironRing: SINGLE,
  steelRing: SINGLE,
  emberiteRing: SINGLE,
  brightemberRing: SINGLE,
  duskiteRing: SINGLE,
  /** The starter clothes every new character wears, so nobody logs in naked: no bonuses. */
  leafTunic: SINGLE,
  brownPants: SINGLE,
  burlapBoots: SINGLE,
  /** From fishing spots (#210), caught raw: a material until the range cooks it into food (#221). */
  perch: STACKS,
  trout: STACKS,
  pike: STACKS,
  /** From sea spots (#396), caught raw like the Lake's fish. */
  mullet: STACKS,
  seaBass: STACKS,
  conger: STACKS,
  cookedMullet: STACKS,
  cookedSeaBass: STACKS,
  cookedConger: STACKS,
  /** From the range (#221), and the fish's dishes with a berry or a herb. */
  cookedPerch: STACKS,
  cookedTrout: STACKS,
  cookedPike: STACKS,
  /** Wenna's drink (#389): bought from her, never made, and it heals less than cooked Pike. */
  cider: STACKS,
  berryPerch: STACKS,
  berryTrout: STACKS,
  berryPike: STACKS,
  herbPerch: STACKS,
  herbTrout: STACKS,
  herbPike: STACKS,
  /** Cooking materials from hunting and Marta's shelf (Cooking spec). */
  rawFenwing: STACKS,
  rawTarnOx: STACKS,
  rawSpiderLeg: STACKS,
  rawBristleback: STACKS,
  rawCinderhorn: STACKS,
  rawScreeRam: STACKS,
  rawSaltback: STACKS,
  spiceBlend: STACKS,
  onion: STACKS,
  carrot: STACKS,
  /** Plain cuts and prepared dishes from the range or a fire (Cooking spec). */
  cookedFenwing: STACKS,
  spicedFenwingSkewers: STACKS,
  cookedTarnOx: STACKS,
  tarnOxAndOnionStew: STACKS,
  cookedSpiderLeg: STACKS,
  spiderLegBroth: STACKS,
  cookedBristleback: STACKS,
  bristlebackRoastWithCarrots: STACKS,
  cookedCinderhorn: STACKS,
  spicedCinderhornHotpot: STACKS,
  /** All of a player's coins share one slot with no cap (village spec §3). */
  coins: { stack: Infinity },
  ...CURIO_STACKS,
} as const;
export type ItemId = keyof typeof ITEMS;

/** Items that cannot be traded or turned by Coin-turn: Odo's proof essences, the Hollow essence, the bone sigil (Magic spec §9), the cairnstone fragment and Marta's parcel. */
export const QUEST_ITEMS: ReadonlySet<string> = new Set<ItemId>([
  "copperEssence",
  "ironEssence",
  "emberiteEssence",
  "hollowEssence",
  "boneSigil",
  "cairnstoneFragment",
  "parcel",
]);

/** The id of coins, which the general store pays in (village spec §3). */
export const COINS = "coins";

/** The Qualities an item can be at, lowest first: the three gear is made at, and a food's Delicious. A common item is a plain id (spec §2, ADR 0004). */
export const QUALITIES = ["common", "uncommon", "rare", "delicious"] as const;
export type Quality = (typeof QUALITIES)[number];
/** The Virtues an improved item can carry, as they appear in its id (spec §2). */
export const VIRTUES = ["fortitude", "might", "avoidance"] as const;
export type Virtue = (typeof VIRTUES)[number];
/** The reagent variants an id can carry as a fourth segment, after the Virtue: #217's gossamer cloak (#225). */
export const VARIANTS = ["gossamer"] as const;
export type Variant = (typeof VARIANTS)[number];

/**
 * Splits an id held in state or a save into its base id, Quality, Virtue and reagent variant:
 * `copperChestplate:uncommon:fortitude`, `cookedPerch:delicious`, or a plain id for a common
 * item (ADR 0004, and #221's food suffix). The segments may come in any order after the base,
 * and every lookup by item id reads `base`.
 */
export function itemParts(id: string) {
  const [base] = id.split(":");
  let quality: Quality = "common";
  let virtue: Virtue | undefined;
  let variant: Variant | undefined;
  for (const part of id.split(":").slice(1)) {
    if ((VARIANTS as readonly string[]).includes(part))
      variant = part as Variant;
    else if ((QUALITIES as readonly string[]).includes(part))
      quality = part as Quality;
    else virtue = part as Virtue;
  }
  return { base: base as ItemId, quality, virtue, variant };
}

/** The hide a leather piece is named for, by the metal tier its id carries: Bronze and Steel add a hide to gloves and boots (thick) and to capes (hardened). */
const LEATHER_NAMES: Record<string, [string, string]> = {
  copper: ["tarn hide", "tarn hide"],
  bronze: ["thick tarn hide", "hardened tarn hide"],
  iron: ["bristle hide", "bristle hide"],
  steel: ["thick bristle hide", "hardened bristle hide"],
  emberite: ["cinder hide", "cinder hide"],
};

/** A base id as words, with a leather piece's metal tier swapped for its hide: `bronzeMightCape` is "hardened tarn hide might cape". */
function baseWords(base: string) {
  const words = base.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`);
  const [tier, ...rest] = words.split(" ");
  const piece = rest.join(" ");
  const leather = LEATHER_NAMES[tier!];
  if (!leather) return words;
  if (piece === "gloves" || piece === "boots") return `${leather[0]} ${piece}`;
  return piece.endsWith(" cape") ? `${leather[1]} ${piece}` : words;
}

const capitalised = (words: string) =>
  words.charAt(0).toUpperCase() + words.slice(1);

/** The name a player reads for an item id: `copperOre` is "Copper ore", `copperChestplate:uncommon:fortitude` is "Copper chestplate of Fortitude", and a cloak leads with its variant, as in "Gossamer tarn hide might cape" (#217, #225), and a leather piece is named for its hide. */
export function itemName(id: string) {
  const { base, virtue, variant } = itemParts(id);
  const name = capitalised(baseWords(base));
  const named = variant
    ? `${capitalised(variant)} ${name.charAt(0).toLowerCase()}${name.slice(1)}`
    : name;
  return virtue ? `${named} of ${capitalised(virtue)}` : named;
}

/** An item as the chat names it: its name in square brackets, which the client styles by its Quality. */
export const itemTag = (id: string) => `[${itemName(id)}]`;

/** The rare finds from Emberite and Duskite veins, rarest last in each set. Jewelsmithing uses all but Nightheart (#387). */
export const GEMS = [
  "ashstone",
  "cinderglass",
  "heartflame",
  "murkstone",
  "gloamglass",
  "nightheart",
];

/** A player's two parallel inventory fields, which are also their save columns (spec D9). */
export type HasInventory = {
  inventory: Iterable<string>;
  inventoryCounts: Iterable<number>;
};

/** The slot a new `item` goes in: the first stack of it with room, then the first empty slot. -1 means full (spec §4). */
export function slotFor(item: string, player: HasInventory) {
  const items = [...player.inventory];
  const counts = [...player.inventoryCounts];
  const stack = items.findIndex(
    (held, slot) =>
      held === item && counts[slot]! < ITEMS[itemParts(item).base].stack,
  );
  return stack >= 0 ? stack : items.indexOf(EMPTY_SLOT);
}

/** Why a take of `item` from the ground, or any gain of one, is refused, or undefined if one fits. The rest of a stack that does not fit stays where it is. */
export const takeRefusal = (item: string, player: HasInventory) =>
  slotFor(item, player) < 0 ? "Your inventory is full." : undefined;

/**
 * Drags the stack in slot `from` onto slot `to` of the same slots (village spec §4). Onto the same item
 * with room, it fills the target and the rest stays in `from`; anything else swaps, which moves
 * onto an empty slot. Nothing splits into an empty slot.
 */
export function moveStack(
  items: string[],
  counts: number[],
  from: number,
  to: number,
) {
  const item = items[from]!;
  if (item === EMPTY_SLOT || from === to) return;
  const room = ITEMS[itemParts(item).base].stack - counts[to]!;
  if (items[to] === item && room > 0) {
    const moved = Math.min(room, counts[from]!);
    counts[to]! += moved;
    counts[from]! -= moved;
    if (!counts[from]) items[from] = EMPTY_SLOT;
    return;
  }
  [items[from], items[to]] = [items[to]!, item];
  [counts[from], counts[to]] = [counts[to]!, counts[from]!];
}

/** How many of `item` the slots hold, across every stack of it. */
export const heldCount = (items: string[], counts: number[], item: string) =>
  items.reduce(
    (total, held, slot) => total + (held === item ? counts[slot]! : 0),
    0,
  );

/**
 * Puts `count` of `item` into the same slots, topping up its stacks before filling empty slots,
 * and returns how many didn't fit. Mutates both arrays, so an `ArraySchema` works.
 */
export function addItems(
  items: string[],
  counts: number[],
  item: string,
  count: number,
) {
  const stack = ITEMS[itemParts(item).base].stack;
  for (const fill of [item, EMPTY_SLOT]) {
    items.forEach((held, slot) => {
      if (held !== fill || !count) return;
      const put = Math.min(count, stack - counts[slot]!);
      items[slot] = item;
      counts[slot]! += put;
      count -= put;
    });
  }
  return count;
}

/** Takes `count` of `item` out of the same slots, last slot first; the caller has checked they hold that many. */
export function removeItems(
  items: string[],
  counts: number[],
  item: string,
  count: number,
) {
  for (let slot = items.length - 1; slot >= 0 && count; slot--) {
    if (items[slot] !== item) continue;
    const taken = Math.min(count, counts[slot]!);
    counts[slot]! -= taken;
    count -= taken;
    if (!counts[slot]) items[slot] = EMPTY_SLOT;
  }
}
