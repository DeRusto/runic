/** Spec §5, with #222's three potion plants at their pick gates. Picks and regrowth are per bush; `level` is the Herblaw level needed. */
export const BUSHES = {
  berryBush: { level: 1, holds: 5, regrowTicks: 84, xp: 10, item: "berry" },
  dewpetalBush: {
    level: 5,
    holds: 4,
    regrowTicks: 100,
    xp: 12,
    item: "dewpetal",
  },
  herbBush: { level: 10, holds: 3, regrowTicks: 150, xp: 25, item: "herb" },
  nightbloomBush: {
    level: 15,
    holds: 3,
    regrowTicks: 150,
    xp: 30,
    item: "nightbloom",
  },
  emberbloomBush: {
    level: 20,
    holds: 2,
    regrowTicks: 200,
    xp: 50,
    item: "emberbloom",
  },
  /** The Wilderness herb (#393): the deep band's one prize, mixed into the Bloodthorn potion. */
  bloodthornBush: {
    level: 35,
    holds: 2,
    regrowTicks: 250,
    xp: 100,
    item: "bloodthorn",
  },
  /** The Saltfen's marsh plant (#397): mixed into a finished Virtue potion to make its strong form. */
  brinewortBush: {
    level: 30,
    holds: 3,
    regrowTicks: 200,
    xp: 80,
    item: "brinewort",
  },
} as const;
export type BushKind = keyof typeof BUSHES;
/**
 * What an item gives per healing tick, and for how many, when eaten; anything else isn't food
 * (#221). The berry is devalued now that the range cooks fish, and a herb is Cooking material,
 * not food. Looked up by an id's base, so Delicious food reads its common form.
 */
export const FOOD_HEALS = new Map([
  ["berry", { perTick: 25, ticks: 4 }],
  ["cookedPerch", { perTick: 200, ticks: 4 }],
  ["cookedTrout", { perTick: 300, ticks: 4 }],
  ["cookedPike", { perTick: 500, ticks: 4 }],
  // The sea fish (#396) step up from Pike.
  ["cookedMullet", { perTick: 650, ticks: 4 }],
  ["cookedSeaBass", { perTick: 800, ticks: 4 }],
  ["cookedConger", { perTick: 1000, ticks: 4 }],
  // Wenna's drink (#389) heals less than cooked Pike, so it tops up without replacing Cooking.
  ["cider", { perTick: 300, ticks: 4 }],
  ["berryPerch", { perTick: 250, ticks: 4 }],
  ["berryTrout", { perTick: 350, ticks: 4 }],
  ["berryPike", { perTick: 550, ticks: 4 }],
  ["herbPerch", { perTick: 300, ticks: 4 }],
  ["herbTrout", { perTick: 400, ticks: 4 }],
  ["herbPike", { perTick: 600, ticks: 4 }],
  // Cooking spec. Each prepared dish heals more than its plain cut.
  ["cookedFenwing", { perTick: 195, ticks: 4 }],
  ["spicedFenwingSkewers", { perTick: 250, ticks: 4 }],
  ["cookedTarnOx", { perTick: 175, ticks: 4 }],
  ["tarnOxAndOnionStew", { perTick: 295, ticks: 4 }],
  ["cookedSpiderLeg", { perTick: 220, ticks: 4 }],
  ["spiderLegBroth", { perTick: 285, ticks: 4 }],
  ["cookedBristleback", { perTick: 290, ticks: 4 }],
  ["bristlebackRoastWithCarrots", { perTick: 350, ticks: 4 }],
  ["cookedCinderhorn", { perTick: 480, ticks: 4 }],
  ["spicedCinderhornHotpot", { perTick: 550, ticks: 4 }],
]);
