import {
  heldCount,
  itemName,
  itemParts,
  type HasInventory,
  type ItemId,
} from "./items.ts";
import { TIERS, type Tier } from "./region.ts";
import type { DialogueLine, Villager } from "./dialogue.ts";

// Defined here, not imported from dialogue.ts, which imports this file.
const villager = (text: string): DialogueLine => ({
  speaker: "villager",
  text,
});
const you = (text: string): DialogueLine => ({ speaker: "you", text });

/** Jory, the travelling pedlar (#391): a villager whose one job is to barter, wherever his round has him stand. */
export const JORY = {
  name: "Jory",
  role: "pedlar",
  start: "greet",
  nodes: {
    greet: {
      lines: [
        villager(
          "Mind the pack. Last time I set it down, a crab tried to carry it off.",
        ),
        villager(
          "No coin changes hands with me. Swap me something, I'll swap you back.",
        ),
      ],
      choices: [
        { text: "What will you swap?", to: "barter", action: "openBarter" },
        { text: "Where are you headed?", to: "round" },
        { text: "Bye.", to: "bye" },
      ],
    },
    barter: {
      lines: [you("What will you swap?"), villager("Have a look.")],
    },
    round: {
      lines: [
        you("Where are you headed?"),
        villager(
          "From the village square I take the road up to Pickstead. Wenna can tell how far I've walked by the dust on my boots.",
        ),
        villager(
          "Then down to Brackwater. Maelis says the sea air will get the dust out of my pack. Mostly it puts salt in. I take both back to the square.",
        ),
        villager("New stock every time I set my pack down."),
      ],
      then: "greet",
    },
    bye: { lines: [you("Bye."), villager("Roads are long. Mind yours.")] },
  },
} satisfies Villager;

/** Jory's stops, in the order he walks his round (#391, #399). */
export const JORY_STOPS = ["villageSquare", "pickstead", "brackwater"] as const;
export type JoryStop = (typeof JORY_STOPS)[number];

/** Whether `stop` names one of Jory's stops. Safe on any string from a map. */
export const isJoryStop = (stop: unknown): stop is JoryStop =>
  (JORY_STOPS as readonly unknown[]).includes(stop);

/** How long Jory stands at each stop: 10 minutes, for a 30-minute round (#399). */
export const JORY_STAY_TICKS = 2000;

/** How many swaps Jory offers at each stop (#391). */
export const BARTER_LIST_LENGTH = 4;

/** One side of a swap: the item and how many of it. */
export type BarterSide = { item: ItemId; count: number };

/** One barter: the player hands Jory `give` and gets `get` back. Never coins on either side (#379). */
export type Swap = { give: BarterSide; get: BarterSide };

const swap = (
  give: ItemId,
  giveCount: number,
  get: ItemId,
  getCount: number,
): Swap => ({
  give: { item: give, count: giveCount },
  get: { item: get, count: getCount },
});

/** Every swap Jory knows. Each arrival draws `BARTER_LIST_LENGTH` of them (#391). None gives a current-tier bar or piece of gear. */
export const BARTER_SWAPS: readonly Swap[] = [
  swap("oakLog", 5, "rope", 1),
  swap("spiderSilk", 4, "rope", 1),
  swap("herb", 4, "vial", 2),
  swap("tarnHide", 3, "vial", 2),
  swap("bones", 5, "torch", 1),
  swap("birchLog", 10, "arrowShaft", 15),
  swap("feather", 10, "arrowShaft", 10),
  swap("rawFenwing", 3, "onion", 2),
  swap("cookedPerch", 2, "spiceBlend", 1),
  swap("berry", 6, "carrot", 2),
  swap("tin", 5, "coal", 2),
  swap("ironBar", 1, "bronzeBar", 2),
  swap("cinderHide", 2, "steelBar", 1),
  swap("bluestone", 3, "ashstone", 1),
];

/** The tiers whose bars and gear only Smithing gives: Emberite and up, the tiers of the areas from level 20 (#379). */
export const CURRENT_TIERS: readonly Tier[] = TIERS.slice(
  TIERS.indexOf("emberite"),
);

/** Whether `item` is of a current tier, improved or not, which Jory never gives (#379): its bars and gear, and every other item named for the tier but its ore. */
export function givesCurrentTier(item: string): boolean {
  const { base } = itemParts(item);
  const tier = [...CURRENT_TIERS]
    .sort((a, b) => b.length - a.length)
    .find((name) => base.startsWith(name));
  return tier !== undefined && base !== `${tier}Ore`;
}

/** The swaps Jory offers for one stay: `BARTER_LIST_LENGTH` different ones from `BARTER_SWAPS`, drawn evenly (#391). */
export function drawBarterList(random: () => number): Swap[] {
  const pool = BARTER_SWAPS.filter(({ get }) => !givesCurrentTier(get.item));
  const list: Swap[] = [];
  while (list.length < BARTER_LIST_LENGTH && pool.length)
    list.push(pool.splice(Math.floor(random() * pool.length), 1)[0]!);
  return list;
}

/** Why the player can't make `swap`, or undefined if they hold what Jory asks for. Room for what he gives is the server's check. */
export const barterRefusal = (
  { give }: Pick<Swap, "give">,
  player: HasInventory,
) =>
  heldCount([...player.inventory], [...player.inventoryCounts], give.item) <
  give.count
    ? `You need ${give.count} × ${itemName(give.item)} for that swap.`
    : undefined;
