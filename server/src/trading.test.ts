import {
  COINS,
  INVENTORY_SLOTS,
  parseRegion,
  TRADE_REQUEST_TICKS,
  type WorldEvent,
} from "@runic/shared";
import { beforeEach, expect, test } from "vitest";
import { Simulation } from "./simulation.ts";

// The respawn tile is (1,1), so new players start together; the east end is far from it.
const TILES = parseRegion(
  [
    "TTTTTTTTTTTTTTTTTTTTTTTT",
    "TR.....................T",
    "T......................T",
    "T......................T",
    "T......................T",
    "T......................T",
    "TTTTTTTTTTTTTTTTTTTTTTTT",
  ].join("\n"),
);

let sim: Simulation;
let events: WorldEvent[];

/** Ticks `n` times, keeping the trade's events and every told line. */
const ticks = (n: number) => {
  for (let i = 0; i < n; i++) {
    sim.tick();
    for (const event of sim.events.splice(0))
      if (
        [
          "told",
          "tradeOpened",
          "tradeClosed",
          "tradeCompleted",
          "tradeOffers",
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

/** Walks `id` to the far end and waits for the walk. */
const walkAway = (id: string) => {
  sim.queueWalk(id, { x: 22, y: 1 });
  ticks(60);
  events = [];
};

beforeEach(() => {
  events = [];
  sim = new Simulation(TILES, () => 0);
  sim.addPlayer("a", undefined, "Ann");
  sim.addPlayer("b", undefined, "Bob");
});

test("a request tells the asked player who wishes to trade, and opens nothing yet", () => {
  sim.trade("a", "b");
  ticks(1);
  expect(told("b")).toEqual(["Ann wishes to trade with you."]);
  expect(opened("a")).toEqual([]);
  expect(opened("b")).toEqual([]);
});

test("answering opens one window for both at once, naming the other player", () => {
  sim.trade("a", "b");
  ticks(1);
  sim.trade("b", "a");
  ticks(1);
  expect(opened("a")).toEqual([
    { type: "tradeOpened", player: "a", with: "Bob" },
  ]);
  expect(opened("b")).toEqual([
    { type: "tradeOpened", player: "b", with: "Ann" },
  ]);
});

test("an answer from exactly 4 tiles away opens the window without walking anyone", () => {
  sim.queueWalk("b", { x: 5, y: 1 });
  ticks(30);
  events = [];
  sim.trade("a", "b");
  sim.trade("b", "a");
  ticks(1);
  expect(opened("a")).toHaveLength(1);
  expect(opened("b")).toHaveLength(1);
  expect(sim.state.players.get("b")!.x).toBe(5);
});

test("an answer after the asker moved more than 4 tiles away is refused, keeping the request", () => {
  sim.queueWalk("b", { x: 5, y: 1 });
  ticks(30);
  sim.trade("a", "b");
  sim.queueWalk("a", { x: 1, y: 2 });
  sim.queueWalk("b", { x: 10, y: 1 });
  ticks(30);
  events = [];
  sim.trade("b", "a");
  ticks(1);
  expect(told("b")).toEqual(["You need to be closer to trade."]);
  expect(opened("b")).toEqual([]);
});

test("a request lapses after 100 ticks, so an answer then is a new request", () => {
  sim.trade("a", "b");
  ticks(TRADE_REQUEST_TICKS);
  events = [];
  sim.trade("b", "a");
  ticks(1);
  expect(opened("a")).toEqual([]);
  expect(told("a")).toEqual(["Bob wishes to trade with you."]);
});

test("a request still stands a tick before it lapses", () => {
  sim.trade("a", "b");
  ticks(TRADE_REQUEST_TICKS - 1);
  sim.trade("b", "a");
  ticks(1);
  expect(opened("a")).toHaveLength(1);
});

test("a player more than 4 tiles away is refused, with a line to the asker", () => {
  walkAway("b");
  sim.trade("a", "b");
  ticks(1);
  expect(told("a")).toEqual(["Bob is too far away to trade with."]);
  expect(told("b")).toEqual([]);
});

test("exactly 4 tiles away counts as near, a diagonal counting one", () => {
  sim.queueWalk("b", { x: 5, y: 5 });
  ticks(30);
  expect(sim.state.players.get("b")).toMatchObject({ x: 5, y: 5 });
  events = [];
  sim.trade("a", "b");
  ticks(1);
  expect(told("a")).toEqual([]);
  expect(told("b")).toEqual(["Ann wishes to trade with you."]);
});

test("a player who isn't in the world is refused as not online", () => {
  sim.trade("a", "nobody");
  ticks(1);
  expect(told("a")).toEqual(["That player is not online."]);
});

test("trading with yourself is refused", () => {
  sim.trade("a", "a");
  ticks(1);
  expect(told("a")).toEqual(["You can't trade with yourself."]);
});

test("a combat lock on either side refuses the request, naming whose it is", () => {
  sim.lock("a");
  sim.trade("a", "b");
  ticks(1);
  expect(told("a")).toEqual(["You can't trade while in combat."]);
  events = [];
  sim.trade("b", "a");
  ticks(1);
  expect(told("b")).toEqual(["Ann is in combat."]);
});

test("a busy player on either side refuses the request", () => {
  sim.makeBusy("b", 20, { hittable: true });
  sim.trade("a", "b");
  ticks(1);
  expect(told("a")).toEqual(["Bob can't trade right now."]);
  events = [];
  sim.trade("b", "a");
  ticks(1);
  expect(told("b")).toEqual(["You can't trade right now."]);
});

test("a player already trading is refused, and so is asking while trading", () => {
  sim.addPlayer("c", undefined, "Cy");
  sim.trade("a", "b");
  sim.trade("b", "a");
  ticks(1);
  events = [];
  sim.trade("c", "a");
  ticks(1);
  expect(told("c")).toEqual(["Ann is already trading."]);
  events = [];
  sim.trade("a", "c");
  ticks(1);
  expect(told("a")).toEqual(["You are already trading."]);
});

test("a combat lock taken after the request refuses the answer", () => {
  sim.trade("a", "b");
  sim.lock("b");
  ticks(1);
  events = [];
  sim.trade("b", "a");
  ticks(1);
  expect(told("b")).toEqual(["You can't trade while in combat."]);
  expect(opened("a")).toEqual([]);
});

test("closing shuts the window for both, with a line each saying why", () => {
  sim.trade("a", "b");
  sim.trade("b", "a");
  ticks(1);
  events = [];
  sim.closeTrade("a");
  ticks(1);
  expect(closed("a")).toHaveLength(1);
  expect(closed("b")).toHaveLength(1);
  expect(told("a")).toEqual(["You cancel the trade."]);
  expect(told("b")).toEqual(["Ann cancels the trade."]);
});

test("closing with no trade open does nothing", () => {
  sim.closeTrade("a");
  ticks(1);
  expect(events).toEqual([]);
});

test("a walk intent closes both trade windows before the next tick", () => {
  sim.trade("a", "b");
  sim.trade("b", "a");
  const before = ["a", "b"].map((id) => sim.saveOf(id)!.inventory);
  sim.queueWalk("b", { x: 2, y: 1 });
  expect(sim.events).toContainEqual({ type: "tradeClosed", player: "a" });
  ticks(1);
  expect(closed("b")).toHaveLength(1);
  expect(told("a")).toContain("Bob tried to walk, so the trade is cancelled.");
  expect(told("b")).toContain("You tried to walk, so the trade is cancelled.");
  expect(["a", "b"].map((id) => sim.saveOf(id)!.inventory)).toEqual(before);
});

test.each([
  ["walk", () => sim.queueWalk("b", { x: 9, y: 1 }), "tried to walk"],
  ["eat", () => sim.queueEat("b", 1), "took another action"],
  ["drop", () => sim.queueDrop("b", 1, 1), "took another action"],
] as const)(
  "a %s queued before the answer still cancels the trade",
  (_, act, reason) => {
    sim.trade("a", "b");
    act();
    confirmSwap();
    const before = inventories();
    sim.acceptTrade("a", 3);
    sim.acceptTrade("b", 3);
    ticks(1);
    expect(opened("b")).toHaveLength(1);
    expectCancellation(`You ${reason}`, `Bob ${reason}`, "b");
    expect(inventories()).toEqual(before);
  },
);

test("an already running walk cancels the trade on the next step", () => {
  sim.queueWalk("b", { x: 9, y: 1 });
  ticks(1);
  expect(sim.state.players.get("b")!.x).toBe(2);
  confirmSwap();
  const before = inventories();
  ticks(2);
  expect(opened("b")).toHaveLength(1);
  expectCancellation("You continued walking", "Bob continued walking", "b");
  expect(inventories()).toEqual(before);
});

test("once closed, both can trade again", () => {
  sim.trade("a", "b");
  sim.trade("b", "a");
  ticks(1);
  sim.closeTrade("b");
  ticks(1);
  events = [];
  sim.trade("a", "b");
  ticks(1);
  expect(told("b")).toEqual(["Ann wishes to trade with you."]);
});

test("a disconnect closes both windows before the final save", () => {
  confirmSwap();
  const before = inventories();
  events = [];
  let saved = false;
  sim.removePlayer("a", (save) => {
    expect(sim.events).toContainEqual({ type: "tradeClosed", player: "a" });
    expect(inventories()).toEqual(before);
    expect(save).toMatchObject(before[0]!);
    saved = true;
  });
  ticks(1);
  expect(saved).toBe(true);
  expectCancellation("You lost connection", "Ann lost connection", "a");
});

test("a dropped connection closes the other player's window too", () => {
  sim.trade("a", "b");
  sim.trade("b", "a");
  ticks(1);
  events = [];
  sim.dropPlayer("a");
  ticks(1);
  expect(closed("b")).toHaveLength(1);
});

test.each([
  ["attack", () => sim.queueTarget("b", "0")],
  ["gather", () => sim.queueGather("b", "herblaw", "9,1")],
  ["visit", () => sim.queueVisit("b", "aldous")],
  ["eat", () => sim.queueEat("b", 1)],
  ["equip", () => sim.equip("b", 1)],
  ["drop", () => sim.queueDrop("b", 1, 1)],
  ["cast", () => sim.queueCast("b", { spell: "coinTurn", slot: 1 })],
] as const)(
  "a %s intent cancels the trade without exchanging items",
  (_, act) => {
    sim = new Simulation(
      parseRegion(
        ["TTTTTTTTTTTT", "TR......Sb$T", "T..........T", "TTTTTTTTTTTT"].join(
          "\n",
        ),
      ),
      () => 0.99,
    );
    sim.addPlayer("a", undefined, "Ann");
    sim.addPlayer("b", undefined, "Bob");
    confirmSwap();
    const before = inventories();
    sim.acceptTrade("a", 3);
    act();
    sim.acceptTrade("b", 3);
    ticks(1);
    expectCancellation(
      "You took another action",
      "Bob took another action",
      "b",
    );
    expect(inventories()).toEqual(before);
  },
);

test.each(["disconnect", "logout"] as const)(
  "%s cancels the trade before saving the departing player's inventory",
  (exit) => {
    confirmSwap();
    const before = inventories();
    sim.acceptTrade("b", 3);
    if (exit === "logout") sim.queueLogout("a");
    else sim.dropPlayer("a");
    sim.acceptTrade("a", 3);
    ticks(1);
    const reason = exit === "logout" ? "chose to log out" : "lost connection";
    expectCancellation(`You ${reason}`, `Ann ${reason}`, "a");
    expect(inventories()).toEqual(before);
    if (exit === "logout") expect(sim.loggedOut).toEqual(["a"]);
  },
);

test("an enemy hit shuts both trade windows without exchanging either offer", () => {
  sim = new Simulation(
    parseRegion(["TTTTTT", "TR.K.T", "T....T", "TTTTTT"].join("\n")),
    () => 0,
  );
  sim.addPlayer("a", undefined, "Ann");
  sim.addPlayer("b", undefined, "Bob");
  confirmSwap();
  const before = inventories();
  sim.acceptTrade("b", 3);
  ticks(6);
  expectCancellation("You took a hit", "Ann took a hit", "a");
  expect(inventories()).toEqual(before);
});

const inventories = () =>
  ["a", "b"].map((id) => {
    const { inventory, inventoryCounts } = sim.saveOf(id)!;
    return {
      inventory: [...inventory],
      inventoryCounts: [...(inventoryCounts ?? [])],
    };
  });

function expectCancellation(self: string, other: string, actor: "a" | "b") {
  expect(closed("a")).toHaveLength(1);
  expect(closed("b")).toHaveLength(1);
  expect(told(actor)).toContain(`${self}, so the trade is cancelled.`);
  expect(told(actor === "a" ? "b" : "a")).toContain(
    `${other}, so the trade is cancelled.`,
  );
  expect(events.some((e) => e.type === "tradeCompleted")).toBe(false);
}

test("an asker who left before the answer leaves nothing to answer", () => {
  sim.trade("a", "b");
  sim.removePlayer("a");
  ticks(1);
  events = [];
  sim.trade("b", "a");
  ticks(1);
  expect(opened("b")).toEqual([]);
  expect(told("b")).toEqual(["That player is not online."]);
});

test("requests left over from before a window opened don't reopen it after it closes", () => {
  sim.trade("a", "b");
  sim.trade("b", "a");
  sim.trade("b", "a");
  ticks(1);
  sim.closeTrade("a");
  ticks(1);
  events = [];
  sim.trade("a", "b");
  ticks(1);
  expect(opened("a")).toEqual([]);
  expect(told("b")).toEqual(["Ann wishes to trade with you."]);
});

const offers = (player: string) =>
  events.filter(
    (e): e is Extract<WorldEvent, { type: "tradeOffers" }> =>
      e.type === "tradeOffers" && e.player === player,
  );

test("offering part of a stack updates both windows without moving the items", () => {
  const ann = sim.state.players.get("a")!;
  ann.inventory[0] = "berry";
  ann.inventoryCounts[0] = 14;
  sim.trade("a", "b");
  sim.trade("b", "a");

  sim.offerTradeItem("a", 0, "berry", 5);
  ticks(1);

  expect(offers("a")).toEqual([
    {
      type: "tradeOffers",
      screen: "offer",
      accepted: false,
      theyAccepted: false,
      revision: expect.any(Number),
      player: "a",
      yours: [{ item: "berry", count: 5 }],
      theirs: [],
    },
  ]);
  expect(offers("b")).toEqual([
    {
      type: "tradeOffers",
      screen: "offer",
      accepted: false,
      theyAccepted: false,
      revision: expect.any(Number),
      player: "b",
      yours: [],
      theirs: [{ item: "berry", count: 5 }],
      changed: { item: "berry", count: 5 },
    },
  ]);
  expect(ann.inventory[0]).toBe("berry");
  expect(ann.inventoryCounts[0]).toBe(14);
});

test("coins can be offered in any amount and repeated offers trim to what is held", () => {
  const ann = sim.state.players.get("a")!;
  ann.inventory[0] = COINS;
  ann.inventoryCounts[0] = 18_345;
  sim.trade("a", "b");
  sim.trade("b", "a");

  sim.offerTradeItem("a", 0, COINS, 1_213);
  sim.offerTradeItem("a", 0, COINS, 20_000);
  sim.offerTradeItem("a", 0, COINS, 1);
  ticks(1);

  expect(offers("b").map((e) => e.theirs)).toEqual([
    [{ item: COINS, count: 1_213 }],
    [{ item: COINS, count: 18_345 }],
  ]);
  expect(ann.inventoryCounts[0]).toBe(18_345);
});

test("a withdrawal updates both offers and marks the withdrawn item for the other player", () => {
  const ann = sim.state.players.get("a")!;
  const bob = sim.state.players.get("b")!;
  ann.inventory[0] = "berry";
  ann.inventoryCounts[0] = 12;
  bob.inventory[0] = "herb";
  bob.inventoryCounts[0] = 1;
  sim.trade("a", "b");
  sim.trade("b", "a");
  sim.offerTradeItem("a", 0, "berry", 12);
  sim.offerTradeItem("b", 0, "herb", 1);
  sim.withdrawTradeItem("a", 0, "berry", 5);
  sim.withdrawTradeItem("a", 0, "berry", 7);
  ticks(1);

  expect(
    offers("b")
      .slice(-2)
      .map((e) => e.changed),
  ).toEqual([
    { item: "berry", count: 7 },
    { item: "berry", count: 0 },
  ]);
  expect(offers("a").at(-1)).toEqual({
    type: "tradeOffers",
    screen: "offer",
    accepted: false,
    theyAccepted: false,
    revision: expect.any(Number),
    player: "a",
    yours: [],
    theirs: [{ item: "herb", count: 1 }],
  });
  expect(ann.inventoryCounts[0]).toBe(12);
});

test("offering a quest item gives a refusal and leaves both offers alone", () => {
  const ann = sim.state.players.get("a")!;
  ann.inventory[0] = "parcel";
  ann.inventoryCounts[0] = 1;
  sim.trade("a", "b");
  sim.trade("b", "a");

  sim.offerTradeItem("a", 0, "parcel", 1);
  ticks(1);

  expect(told("a")).toEqual(["You can't trade a quest item."]);
  expect(offers("a")).toEqual([]);
  expect(offers("b")).toEqual([]);
  expect(ann.inventory[0]).toBe("parcel");
});

test("only the named item in an occupied inventory slot can be offered", () => {
  const ann = sim.state.players.get("a")!;
  ann.bank[0] = "herb";
  ann.bankCounts[0] = 10;
  ann.equipment.weapon = "copperSword";
  ann.inventory[1] = "berry";
  ann.inventoryCounts[1] = 2;
  sim.offerTradeItem("a", 1, "berry", 1);
  sim.trade("a", "b");
  sim.trade("b", "a");

  sim.offerTradeItem("a", 0, "herb", 10);
  sim.offerTradeItem("a", 1, "copperSword", 1);
  sim.offerTradeItem("a", INVENTORY_SLOTS, "berry", 1);
  sim.offerTradeItem("a", 1, "berry", 1.5);
  ticks(1);

  expect(offers("a")).toEqual([]);
  expect(offers("b")).toEqual([]);
});

test("an offer change trims entries against the current inventory on both sides", () => {
  const ann = sim.state.players.get("a")!;
  const bob = sim.state.players.get("b")!;
  ann.inventory[0] = "berry";
  ann.inventoryCounts[0] = 12;
  bob.inventory[0] = "herb";
  bob.inventoryCounts[0] = 5;
  sim.trade("a", "b");
  sim.trade("b", "a");
  sim.offerTradeItem("a", 0, "berry", 12);
  ann.inventoryCounts[0] = 3;

  sim.offerTradeItem("b", 0, "herb", 1);
  ticks(1);

  expect(offers("b").at(-1)).toEqual({
    type: "tradeOffers",
    screen: "offer",
    accepted: false,
    theyAccepted: false,
    revision: expect.any(Number),
    player: "b",
    yours: [{ item: "herb", count: 1 }],
    theirs: [{ item: "berry", count: 3 }],
    changed: { item: "berry", count: 3 },
  });
  expect(offers("a").at(-1)).toEqual({
    type: "tradeOffers",
    screen: "offer",
    accepted: false,
    theyAccepted: false,
    revision: expect.any(Number),
    player: "a",
    yours: [{ item: "berry", count: 3 }],
    theirs: [{ item: "herb", count: 1 }],
    changed: { item: "herb", count: 1 },
  });
});

test("a player who becomes Busy cannot change an open offer", () => {
  const ann = sim.state.players.get("a")!;
  ann.inventory[0] = "berry";
  ann.inventoryCounts[0] = 12;
  sim.trade("a", "b");
  sim.trade("b", "a");
  sim.offerTradeItem("a", 0, "berry", 5);
  ticks(1);
  events = [];

  sim.makeBusy("a", 20, { hittable: true });
  sim.offerTradeItem("a", 0, "berry", 5);
  sim.withdrawTradeItem("a", 0, "berry", 5);
  ticks(1);

  expect(offers("a")).toEqual([]);
  expect(offers("b")).toEqual([]);
});

test("changing an offer clears acceptance and both players must accept the new offer before confirming", () => {
  sim.trade("a", "b");
  sim.trade("b", "a");
  sim.acceptTrade("a", 0);
  const ann = sim.state.players.get("a")!;
  ann.inventory[0] = "berry";
  ann.inventoryCounts[0] = 2;
  sim.offerTradeItem("a", 0, "berry", 1);
  sim.acceptTrade("b", 0);
  ticks(1);
  expect(offers("b")[0]).toMatchObject({ theyAccepted: true });
  expect(offers("b").at(-1)).toMatchObject({
    accepted: false,
    theyAccepted: false,
    revision: 1,
  });
  sim.acceptTrade("b", 1);
  sim.acceptTrade("a", 1);
  sim.acceptTrade("a", 1);
  sim.withdrawTradeItem("a", 0, "berry", 1);
  ticks(1);
  for (const id of ["a", "b"])
    expect(offers(id).at(-1)).toMatchObject({
      screen: "confirm",
      accepted: false,
      theyAccepted: false,
      revision: 2,
    });
  expect(offers("a").at(-1)?.yours).toEqual([{ item: "berry", count: 1 }]);
});

/** Fills Ann’s inventory so only giving away a berry can make room for Bob’s herbs. */
function confirmSwap(give = true) {
  const a = sim.state.players.get("a")!,
    b = sim.state.players.get("b")!;
  for (let i = 0; i < INVENTORY_SLOTS; i++) {
    a.inventory[i] = "berry";
    a.inventoryCounts[i] = 1;
  }
  b.inventory[0] = "herb";
  b.inventoryCounts[0] = 3;
  sim.trade("a", "b");
  sim.trade("b", "a");
  if (give) sim.offerTradeItem("a", 0, "berry", 1);
  sim.offerTradeItem("b", 0, "herb", 2);
  const revision = give ? 2 : 1;
  sim.acceptTrade("a", revision);
  sim.acceptTrade("b", revision);
  ticks(1);
  return { a, b };
}

test("a full inventory refuses a gift on confirm", () => {
  confirmSwap(false);
  sim.acceptTrade("a", 2);
  sim.acceptTrade("b", 2);
  ticks(1);
  expect(told("a")).toContain("You don't have room for that trade");
  expect(offers("a").at(-1)?.accepted).toBe(false);
});

test("both confirmations swap exact counts into the freed slot in one tick", () => {
  const { a, b } = confirmSwap();
  sim.acceptTrade("b", 3);
  ticks(1);
  expect(b.inventoryCounts[0]).toBe(3);
  expect(offers("a").at(-1)?.theyAccepted).toBe(true);
  sim.acceptTrade("a", 3);
  ticks(1);
  expect(a.inventory[INVENTORY_SLOTS - 1]).toBe("herb");
  expect(a.inventoryCounts[INVENTORY_SLOTS - 1]).toBe(2);
  expect(b.inventoryCounts[0]).toBe(1);
  expect(b.inventory[1]).toBe("berry");
  expect(events).toContainEqual({
    type: "tradeCompleted",
    player: "a",
    other: "b",
    yours: [{ item: "berry", count: 1 }],
    theirs: [{ item: "herb", count: 2 }],
  });
  for (const id of ["a", "b"]) {
    expect(told(id)).toContain("Trade complete.");
    expect(closed(id)).toHaveLength(1);
  }
});

test("losing an offered item after accepting cancels both sides without moving anything", () => {
  const { a, b } = confirmSwap();
  sim.acceptTrade("b", 3);
  ticks(1);
  b.inventoryCounts[0] = 1;
  sim.acceptTrade("a", 3);
  ticks(1);
  expect(closed("a")).toHaveLength(1);
  expect(closed("b")).toHaveLength(1);
  expect(a.inventory[INVENTORY_SLOTS - 1]).toBe("berry");
  expect(b.inventoryCounts[0]).toBe(1);
  expect(events.some((e) => e.type === "tradeCompleted")).toBe(false);
});

test("a missing gift cancels even when the recipient has no room", () => {
  const { b } = confirmSwap(false);
  b.inventoryCounts[0] = 1;
  sim.acceptTrade("a", 2);
  ticks(1);
  expect(closed("a")).toHaveLength(1);
});

test("players can complete the same swap in the Wilderness", () => {
  const wild = TILES.map((row) =>
    row.map((tile) => ({ ...tile, wilderness: "deep" as const })),
  );
  sim = new Simulation(wild, () => 0);
  sim.addPlayer("a", undefined, "Ann");
  sim.addPlayer("b", undefined, "Bob");
  confirmSwap();
  sim.acceptTrade("a", 3);
  sim.acceptTrade("b", 3);
  ticks(1);
  expect(told("b")).toContain("Trade complete.");
});

test("a drop queued during confirmation cancels the swap but still drops the original item", () => {
  const ann = sim.state.players.get("a")!;
  const bob = sim.state.players.get("b")!;
  ann.inventory[0] = "berry";
  ann.inventoryCounts[0] = 1;
  bob.inventory[0] = "herb";
  bob.inventoryCounts[0] = 1;
  sim.trade("a", "b");
  sim.trade("b", "a");
  sim.offerTradeItem("a", 0, "berry", 1);
  sim.offerTradeItem("b", 0, "herb", 1);
  sim.acceptTrade("a", 2);
  sim.acceptTrade("b", 2);
  sim.acceptTrade("b", 3);
  sim.queueDrop("a", 0, 1);
  sim.acceptTrade("a", 3);

  ticks(1);

  expect(ann.inventory[0]).toBe("");
  expect(bob.inventory[0]).toBe("herb");
  expectCancellation("You took another action", "Ann took another action", "a");
});
