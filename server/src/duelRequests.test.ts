import {
  COINS,
  INVENTORY_SLOTS,
  loadRegion,
  heldCount,
  combatLevel,
  MAX_XP,
  type WorldEvent,
} from "@runic/shared";
import { beforeEach, expect, test } from "vitest";
import { newSave } from "./playerSave.ts";
import { Simulation } from "./simulation.ts";

const RESPAWN = { x: 3, y: 5 };
const OFF_GROUNDS = { x: 0, y: 5 };
const PEN_FLOORS = [
  { x: 5, y: 1 },
  { x: 9, y: 1 },
];

/** Two columns of open land west of the grounds, which hold two pens with room for both players. */
function arena() {
  return arenaWith([
    { type: "duelPen", x: 4, y: 0, width: 4, height: 3 },
    { type: "duelPen", x: 8, y: 0, width: 4, height: 3 },
  ]);
}

/** The arena's open land and grounds, holding `pens` and any other placements. */
function arenaWith(pens: object[]) {
  const width = 14;
  const height = 7;
  const map = {
    width,
    height,
    tilewidth: 1,
    tileheight: 1,
    tilesets: [{ firstgid: 1 }],
    layers: [
      { name: "ground", data: Array(width * height).fill(1) },
      { name: "features", data: Array(width * height).fill(0) },
      {
        name: "placements",
        objects: [
          { type: "respawn", ...RESPAWN },
          { type: "arenaGate", x: 2, y: 5, point: true },
          ...pens,
          { type: "duelArena", x: 2, y: 0, width: 12, height: 7 },
        ],
      },
    ],
  };
  const tileset = {
    tiles: [{ id: 0, properties: [{ name: "ground", value: "grass" }] }],
  };
  return loadRegion(JSON.stringify(map), JSON.stringify(tileset)).tiles;
}
const TILES = arena();

let sim: Simulation;
let events: WorldEvent[];

/** Ticks `n` times, keeping the window's events and every told line. */
const ticks = (n = 1) => {
  for (let i = 0; i < n; i++) {
    sim.tick();
    for (const event of sim.events.splice(0))
      if (
        [
          "told",
          "tradeOpened",
          "tradeClosed",
          "tradeOffers",
          "duelStarted",
          "playerSwing",
          "enemySwing",
          "bankOpened",
          "bankClosed",
        ].includes(event.type)
      )
        events.push(event);
  }
};
const told = (player: string) =>
  events.flatMap((e) =>
    e.type === "told" && e.player === player ? [e.line] : [],
  );
const opened = (player: string) =>
  events.filter((e) => e.type === "tradeOpened" && e.player === player);
const closed = (player: string) =>
  events.filter((e) => e.type === "tradeClosed" && e.player === player);
const offers = (player: string) =>
  events.flatMap((e) =>
    e.type === "tradeOffers" && e.player === player ? [e] : [],
  );

/** Puts a player straight onto a tile, as a duel will put duellists into a pen. */
const standAt = (id: string, tile: { x: number; y: number }) =>
  Object.assign(sim.state.players.get(id)!, tile);

/** Asks and answers, so the duel window opens for Ann and Bob. */
const openDuel = () => {
  sim.trade("a", "b", "duel");
  sim.trade("b", "a", "duel");
  ticks();
};

const NO_OPTIONS = {
  noFood: false,
  noPotions: false,
  noPrayer: false,
  noMagic: false,
  noRanged: false,
  noGearChanges: false,
};

beforeEach(() => {
  events = [];
  sim = new Simulation(TILES, () => 0);
  sim.addPlayer("a", undefined, "Ann");
  sim.addPlayer("b", undefined, "Bob");
});

test("a request on the grounds tells the asked player who wishes to duel", () => {
  sim.trade("a", "b", "duel");
  ticks();
  expect(told("b")).toEqual(["Ann wishes to duel with you."]);
  expect(opened("b")).toEqual([]);
});

test("answering opens the Duel window for both at once", () => {
  openDuel();
  expect(opened("a")).toEqual([
    { type: "tradeOpened", player: "a", with: "Bob", duel: true },
  ]);
  expect(opened("b")).toEqual([
    { type: "tradeOpened", player: "b", with: "Ann", duel: true },
  ]);
});

test("a trade request is not answered by asking to duel, nor a duel request by asking to trade", () => {
  sim.trade("a", "b");
  sim.trade("b", "a", "duel");
  ticks();
  expect(opened("a")).toEqual([]);
  expect(told("a")).toEqual(["Bob wishes to duel with you."]);
  sim.trade("a", "b");
  ticks();
  expect(opened("a")).toEqual([]);
});

test.each([
  ["the asker", "a"],
  ["the asked player", "b"],
])(
  "a request is refused when %s stands off the arena grounds",
  (_who, offGrounds) => {
    standAt(offGrounds, OFF_GROUNDS);
    sim.trade("a", "b", "duel");
    ticks();
    expect(told("a")).toEqual(["You can only duel at the Duel Arena."]);
    expect(told("b")).toEqual([]);
  },
);

test("an answer is refused once the asker has left the grounds", () => {
  sim.trade("a", "b", "duel");
  standAt("a", OFF_GROUNDS);
  sim.trade("b", "a", "duel");
  ticks();
  expect(told("b").at(-1)).toBe("You can only duel at the Duel Arena.");
  expect(opened("b")).toEqual([]);
});

test("a request is refused when every pen holds a duel, and allowed while one is free", () => {
  sim.addPlayer("c", undefined, "Cid");
  sim.addPlayer("d", undefined, "Dee");
  standAt("c", PEN_FLOORS[0]!);
  sim.trade("a", "b", "duel");
  ticks();
  expect(told("b")).toEqual(["Ann wishes to duel with you."]);

  standAt("d", PEN_FLOORS[1]!);
  sim.trade("b", "a", "duel");
  ticks();
  expect(told("b")).toEqual([
    "Ann wishes to duel with you.",
    "The arena is full.",
  ]);
  expect(opened("b")).toEqual([]);
});

test("the trade request's refusals speak of duelling", () => {
  sim.trade("a", "a", "duel");
  sim.lock("b");
  sim.trade("a", "b", "duel");
  ticks();
  expect(told("a")).toEqual([
    "You can't duel with yourself.",
    "Bob is in combat.",
  ]);
});

test("stakes are offered and withdrawn like trade offers, with no cap", () => {
  const ann = sim.state.players.get("a")!;
  ann.inventory[0] = COINS;
  ann.inventoryCounts[0] = 5_000_000;
  openDuel();
  sim.offerTradeItem("a", 0, COINS, 5_000_000);
  ticks();
  expect(offers("b").at(-1)).toMatchObject({
    theirs: [{ item: COINS, count: 5_000_000 }],
    changed: { item: COINS, count: 5_000_000 },
  });
  sim.withdrawTradeItem("a", 0, COINS, 1_000_000);
  ticks();
  expect(offers("b").at(-1)?.theirs).toEqual([
    { item: COINS, count: 4_000_000 },
  ]);
});

test("every option starts off, and toggling one shows both players the new options, highlighted for the other", () => {
  openDuel();
  sim.toggleDuelOption("a", "noFood");
  ticks();
  expect(offers("a").at(-1)?.duel).toEqual({
    options: { ...NO_OPTIONS, noFood: true },
  });
  expect(offers("b").at(-1)?.duel).toEqual({
    options: { ...NO_OPTIONS, noFood: true },
    changed: "noFood",
  });
  sim.toggleDuelOption("b", "noFood");
  ticks();
  expect(offers("a").at(-1)?.duel).toEqual({
    options: NO_OPTIONS,
    changed: "noFood",
  });
});

test("toggling an option clears both acceptances", () => {
  openDuel();
  sim.acceptTrade("a", 0);
  ticks();
  expect(offers("b").at(-1)).toMatchObject({ theyAccepted: true });
  sim.toggleDuelOption("b", "noMagic");
  ticks();
  for (const id of ["a", "b"])
    expect(offers(id).at(-1)).toMatchObject({
      screen: "offer",
      accepted: false,
      theyAccepted: false,
      revision: 1,
    });
  sim.acceptTrade("b", 0);
  ticks();
  expect(offers("a").at(-1)?.theyAccepted).toBe(false);
});

test("options can't change in a trade window, on the confirm screen, or by an unknown name", () => {
  sim.trade("a", "b");
  sim.trade("b", "a");
  sim.toggleDuelOption("a", "noFood");
  ticks();
  expect(offers("a")).toEqual([]);
  sim.closeTrade("a");

  openDuel();
  sim.toggleDuelOption("a", "noMelee");
  sim.toggleDuelOption("a", "toString");
  ticks();
  expect(offers("a")).toEqual([]);

  sim.acceptTrade("a", 0);
  sim.acceptTrade("b", 0);
  ticks();
  events = [];
  sim.toggleDuelOption("a", "noFood");
  ticks();
  expect(offers("a")).toEqual([]);
});

test("both screens carry the options, and the confirm screen lists both stakes", () => {
  const ann = sim.state.players.get("a")!;
  ann.inventory[0] = "berry";
  ann.inventoryCounts[0] = 3;
  openDuel();
  sim.offerTradeItem("a", 0, "berry", 2);
  sim.toggleDuelOption("b", "noRanged");
  sim.acceptTrade("a", 2);
  sim.acceptTrade("b", 2);
  ticks();
  expect(offers("b").at(-1)).toMatchObject({
    screen: "confirm",
    theirs: [{ item: "berry", count: 2 }],
    yours: [],
    duel: { options: { ...NO_OPTIONS, noRanged: true } },
  });
});

test("both players enter a pen after the final Accept, even with a full inventory and an empty stake", () => {
  const bob = sim.state.players.get("b")!;
  for (let i = 0; i < INVENTORY_SLOTS; i++) {
    bob.inventory[i] = "berry";
    bob.inventoryCounts[i] = 1;
  }
  const ann = sim.state.players.get("a")!;
  ann.inventory[0] = "herb";
  ann.inventoryCounts[0] = 1;
  openDuel();
  sim.offerTradeItem("a", 0, "herb", 1);
  sim.acceptTrade("a", 1);
  sim.acceptTrade("b", 1);
  sim.acceptTrade("b", 2);
  ticks();
  expect(told("b")).not.toContain("You don't have room for that trade");
  expect(offers("a").at(-1)).toMatchObject({
    screen: "confirm",
    theyAccepted: true,
  });

  sim.acceptTrade("a", 2);
  ticks();
  for (const id of ["a", "b"]) {
    expect(closed(id)).toHaveLength(1);
  }
  expect(heldCount(ann.inventory, ann.inventoryCounts, "herb")).toBe(0);
  expect([ann, bob].map(({ x, y }) => ({ x, y }))).toEqual([
    { x: 5, y: 1 },
    { x: 6, y: 1 },
  ]);
  expect(events).toContainEqual({
    type: "duelStarted",
    player: "a",
    opponent: "Bob",
    options: NO_OPTIONS,
  });
  expect(events).toContainEqual({
    type: "duelStarted",
    player: "b",
    opponent: "Ann",
    options: NO_OPTIONS,
  });
  expect(bob.inventory.every((item) => item === "berry")).toBe(true);
});

test("a toggled option stays highlighted for the other player after the toggler accepts, until the next change", () => {
  const bob = sim.state.players.get("b")!;
  bob.inventory[0] = "berry";
  bob.inventoryCounts[0] = 2;
  openDuel();
  sim.toggleDuelOption("a", "noPrayer");
  sim.acceptTrade("a", 1);
  ticks();
  expect(offers("b").at(-1)).toMatchObject({
    theyAccepted: true,
    duel: { changed: "noPrayer" },
  });
  sim.offerTradeItem("b", 0, "berry", 1);
  ticks();
  expect(offers("b").at(-1)?.duel?.changed).toBeUndefined();
});

test.each([
  [
    "closing the window",
    () => sim.closeTrade("a"),
    "You cancel the duel.",
    "Ann cancels the duel.",
  ],
  [
    "walking",
    () => sim.queueWalk("a", RESPAWN),
    "You tried to walk, so the duel is cancelled.",
    "Ann tried to walk, so the duel is cancelled.",
  ],
])(
  "%s ends a Duel window with lines about the duel",
  (_how, end, mine, theirs) => {
    openDuel();
    end();
    ticks();
    expect(told("a")).toContain(mine);
    expect(told("b")).toContain(theirs);
  },
);

test("a missing stake cancels the duel at the final Accept", () => {
  const ann = sim.state.players.get("a")!;
  ann.inventory[0] = "berry";
  ann.inventoryCounts[0] = 1;
  openDuel();
  sim.offerTradeItem("a", 0, "berry", 1);
  sim.acceptTrade("a", 1);
  sim.acceptTrade("b", 1);
  ticks();
  ann.inventory[0] = "";
  ann.inventoryCounts[0] = 0;
  sim.acceptTrade("b", 2);
  ticks();
  expect(told("b")).toContain(
    "An offered item is missing, so the duel is cancelled.",
  );
});

test("the final Accept leaves the stake in place when other duels filled every pen", () => {
  const ann = sim.state.players.get("a")!;
  ann.inventory[0] = "berry";
  ann.inventoryCounts[0] = 1;
  openDuel();
  sim.offerTradeItem("a", 0, "berry", 1);
  sim.acceptTrade("a", 1);
  sim.acceptTrade("b", 1);
  sim.acceptTrade("a", 2);

  for (const [one, two] of [
    ["c", "d"],
    ["e", "f"],
  ] as const) {
    sim.addPlayer(one);
    sim.addPlayer(two);
    sim.trade(one, two, "duel");
    sim.trade(two, one, "duel");
    for (const revision of [0, 1]) {
      sim.acceptTrade(one, revision);
      sim.acceptTrade(two, revision);
    }
  }
  ticks();
  expect(events.filter((e) => e.type === "duelStarted")).toHaveLength(4);
  expect([sim.saveOf("d")?.x, sim.saveOf("f")?.x]).toEqual([5, 9]);

  sim.acceptTrade("b", 2);
  ticks();
  expect(told("b").at(-1)).toBe("The arena is full.");
  expect(closed("b")).toEqual([]);
  expect(offers("b").at(-1)).toMatchObject({ accepted: false });
  expect(ann.inventory[0]).toBe("berry");
  expect(sim.saveOf("a")).toMatchObject(RESPAWN);
});

test("duellists can hit across a level gap above 15, but outsiders cannot hit either way", () => {
  sim.addPlayer(
    "a",
    {
      ...newSave(RESPAWN),
      attackXp: MAX_XP,
      strengthXp: MAX_XP,
    },
    "Ann",
  );
  sim.addPlayer("c", undefined, "Cid");
  const ann = sim.state.players.get("a")!;
  const bob = sim.state.players.get("b")!;
  expect(combatLevel(ann.skills) - combatLevel(bob.skills)).toBeGreaterThan(15);

  openDuel();
  for (const revision of [0, 1]) {
    sim.acceptTrade("a", revision);
    sim.acceptTrade("b", revision);
  }
  ticks();
  sim.queueAttackPlayer("a", "c");
  sim.queueAttackPlayer("c", "b");
  ticks();
  expect(told("a")).toContain("You can only attack your duel opponent.");
  expect(told("c")).toContain("That player is in a duel.");
  expect(events.filter((e) => e.type === "playerSwing")).toEqual([]);

  sim.queueAttackPlayer("a", "b");
  ticks(5);
  expect(events).toContainEqual(
    expect.objectContaining({
      type: "playerSwing",
      player: "a",
      targetPlayer: "b",
      damage: expect.any(Number),
    }),
  );
  expect(bob.health).toBeLessThan(bob.maxHealth);
  ticks(100);
  expect(bob.health).toBe(1);
  expect(bob.dead).toBe(false);
  expect(bob.equipment.body).toBe("leafTunic");
});

test("a shot that lands on a duellist held at 1 health is spent, never dropped as a miss", () => {
  const ann = sim.state.players.get("a")!;
  const bob = sim.state.players.get("b")!;
  Object.assign(ann.equipment, {
    weapon: "birchBow",
    weaponCount: 1,
    ammo: "copperArrow",
    ammoCount: 5,
  });
  openDuel();
  for (const revision of [0, 1]) {
    sim.acceptTrade("a", revision);
    sim.acceptTrade("b", revision);
  }
  ticks();
  bob.health = 1;
  sim.queueAttackPlayer("a", "b");
  ticks(5);
  expect(events).toContainEqual(
    expect.objectContaining({ type: "playerSwing", player: "a", damage: 0 }),
  );
  expect(bob.health).toBe(1);
  expect([...sim.state.groundItems.values()]).toEqual([]);
});

test("an enemy in the pen leaves both duellists alone but still fights an outsider beside them", () => {
  const gorger = {
    type: "enemyHome",
    x: 12,
    y: 6,
    point: true,
    properties: [{ name: "enemy", value: "gorger" }],
  };
  sim = new Simulation(
    arenaWith([{ type: "duelPen", x: 4, y: 0, width: 7, height: 6 }, gorger]),
    () => 0,
  );
  sim.addPlayer("a", undefined, "Ann");
  sim.addPlayer("b", undefined, "Bob");
  openDuel();
  for (const revision of [0, 1]) {
    sim.acceptTrade("a", revision);
    sim.acceptTrade("b", revision);
  }
  // Inside the pen, beside the duellists, since a pen holds no enemy home.
  Object.assign(sim.state.enemies.get("0")!, { x: 7, y: 3 });
  ticks(40);
  const enemySwings = () =>
    events.filter((e) => e.type === "enemySwing").map((e) => e.player);
  expect(sim.state.enemies.size).toBe(1);
  expect(enemySwings()).toEqual([]);
  for (const id of ["a", "b"]) {
    const duellist = sim.state.players.get(id)!;
    expect(duellist.health).toBe(duellist.maxHealth);
  }

  sim.addPlayer("c", undefined, "Cid");
  standAt("c", { x: 7, y: 4 });
  ticks(40);
  expect(enemySwings()).not.toEqual([]);
  expect(new Set(enemySwings())).toEqual(new Set(["c"]));
});

test("entering the pen closes a villager window", () => {
  const tiles = arena();
  tiles[RESPAWN.y]![RESPAWN.x + 1]!.villager = "aldous";
  sim = new Simulation(tiles, () => 0);
  sim.addPlayer("a");
  sim.addPlayer("b");
  sim.queueVisit("a", "aldous", "openBank");
  ticks();
  expect(events).toContainEqual({ type: "bankOpened", player: "a" });

  openDuel();
  for (const revision of [0, 1]) {
    sim.acceptTrade("a", revision);
    sim.acceptTrade("b", revision);
  }
  expect(sim.events).toContainEqual({ type: "bankClosed", player: "a" });
});
