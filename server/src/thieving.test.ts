import {
  flatPlayerOf,
  INVENTORY_SLOTS,
  PICKPOCKET_INTERVAL_TICKS,
  PICKPOCKETS,
  PICKS_BEFORE_EMPTY,
  STACK_SIZE,
  STUN_TICKS,
  parseRegion,
  xpForLevel,
  type WorldEvent,
} from "@runic/shared";
import { describe, expect, test } from "vitest";
import { Simulation } from "./simulation.ts";

// The respawn tile is (1,1), and the drunk stands at (3,1): one step to (2,1) reaches him.
const TILES = parseRegion(
  ["TTTTTTT", "TR.U..T", "T.....T", "TTTTTTT"].join("\n"),
);
// The same, with a Skeleton's home at (1,2), next to the respawn tile. Skeletons attack first.
const SKELETON_TILES = parseRegion(
  ["TTTTTTT", "TR.U..T", "TK....T", "TTTTTTT"].join("\n"),
);

/** Rolls these in order, then `rest` for every roll after. */
const rolls =
  (rest: number, ...first: number[]) =>
  () =>
    first.length ? first.shift()! : rest;

/** A pickpocket that rolls 0 fails at level 1; one that rolls 0.99 succeeds and takes the most coins. */
const FAIL = 0;
const SUCCEED = 0.99;

/** A player at (1,1) with 1,000 max health, `health` of it left, and these items from slot 0. */
function thief(
  random: () => number,
  {
    health = 1000,
    thievingXp = 0,
    items = [] as string[],
    tiles = TILES,
    username = "ada",
  } = {},
) {
  // Jory draws his first barter list as the region is built, so the test's rolls start after it.
  const sim = new Simulation(tiles, () => 0);
  Object.assign(sim, { random });
  const inventory = Array<string>(INVENTORY_SLOTS).fill("");
  inventory.splice(0, items.length, ...items);
  sim.addPlayer(
    "a",
    {
      x: 1,
      y: 1,
      defenseXp: 0,
      herblawXp: 0,
      hitpointsXp: 4050,
      thievingXp,
      health,
      inventory,
      inventoryCounts: items.map(() => STACK_SIZE),
    },
    username,
  );
  return sim;
}

const player = (sim: Simulation) => sim.state.players.get("a")!;

/** Runs ticks, keeping every event. */
function runTicks(sim: Simulation, ticks: number) {
  const events: WorldEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    sim.tick();
    events.push(...sim.events.splice(0));
  }
  return events;
}

const lines = (events: WorldEvent[]) =>
  events.flatMap((event) => (event.type === "told" ? [event.line] : []));

const coins = (sim: Simulation) => {
  const slot = player(sim).inventory.indexOf("coins");
  return slot === -1 ? 0 : player(sim).inventoryCounts[slot];
};

describe("pickpocketing the drunk", () => {
  test("walks next to him and, on the tick of arrival, pays coins and Thieving experience, with Mastery's 7%", () => {
    const sim = thief(() => SUCCEED);
    sim.queuePickpocket("a", "drunk");
    const events = runTicks(sim, 1);

    expect(player(sim)).toMatchObject({ x: 2, y: 1 });
    expect(coins(sim)).toBe(PICKPOCKETS.drunk.coins.most);
    expect(player(sim).skills.thievingXp).toBe(PICKPOCKETS.drunk.xp);
    // 7% of 8 is 56 hundredths of a point.
    expect(player(sim).masteryHundredths).toBe(56);
    expect(lines(events)).toEqual(["You pick Pell's pocket."]);
  });

  test("now and then takes food as well as the coins", () => {
    // The failure roll, then the coins' amount, then the rare item's roll.
    const sim = thief(rolls(SUCCEED, SUCCEED, SUCCEED, 0));
    sim.queuePickpocket("a", "drunk");
    runTicks(sim, 1);

    expect(coins(sim)).toBe(PICKPOCKETS.drunk.coins.most);
    expect(player(sim).inventory).toContain(PICKPOCKETS.drunk.rare.item);
  });

  test("puts on the ground what a full inventory can't hold", () => {
    const sim = thief(() => SUCCEED, {
      items: Array<string>(INVENTORY_SLOTS).fill("berry"),
    });
    sim.queuePickpocket("a", "drunk");
    const events = runTicks(sim, 1);

    expect(coins(sim)).toBe(0);
    expect([...sim.state.groundItems.values()]).toMatchObject([
      { item: "coins", count: 5, x: 2, y: 1 },
    ]);
    expect(lines(events)).toContain(
      "You pick Pell's pocket. It is on the ground.",
    );
  });

  test("a failure deals a small hit, then stuns", () => {
    const sim = thief(() => FAIL);
    sim.queuePickpocket("a", "drunk");
    const events = runTicks(sim, 1);

    expect(player(sim).health).toBe(1000 - PICKPOCKETS.drunk.failHit);
    expect(player(sim).skills.thievingXp).toBe(0);
    expect(coins(sim)).toBe(0);
    expect(lines(events)).toEqual([
      "Pell catches you and shoves you. You're stunned.",
    ]);
    expect(sim.isBusy("a")).toBe(true);
    expect(events).toContainEqual({
      type: "stunned",
      player: "a",
      damage: PICKPOCKETS.drunk.failHit,
    });
  });

  test("a failure's hit never kills", () => {
    const sim = thief(() => FAIL, { health: 50 });
    sim.queuePickpocket("a", "drunk");
    runTicks(sim, 1);

    expect(player(sim).health).toBe(1);
    expect(player(sim).dead).toBe(false);
  });

  test("while stunned, clicks are ignored and the player can't move or eat; after the stun they can", () => {
    const sim = thief(() => FAIL, { health: 500, items: ["cookedPerch"] });
    sim.queuePickpocket("a", "drunk");
    runTicks(sim, 1);

    for (let tick = 1; tick < STUN_TICKS; tick++) {
      sim.queueWalk("a", { x: 2, y: 2 });
      sim.queueEat("a", 0);
      runTicks(sim, 1);
      expect(player(sim)).toMatchObject({ x: 2, y: 1, action: "" });
      expect(player(sim).inventory[0]).toBe("cookedPerch");
    }

    sim.queueWalk("a", { x: 2, y: 2 });
    runTicks(sim, 1);
    expect(sim.isBusy("a")).toBe(false);
    expect(player(sim)).toMatchObject({ x: 2, y: 2 });
  });

  test("no pickpocket of his fails 20 levels above his requirement", () => {
    const sim = thief(() => FAIL, { thievingXp: xpForLevel(21) });
    sim.queuePickpocket("a", "drunk");
    runTicks(sim, 1);

    expect(player(sim).skills.thievingXp).toBe(
      xpForLevel(21) + PICKPOCKETS.drunk.xp,
    );
    expect(sim.isBusy("a")).toBe(false);
  });

  test("clicking again can't beat the attempt interval", () => {
    const sim = thief(() => SUCCEED);
    sim.queuePickpocket("a", "drunk");
    runTicks(sim, 1);
    sim.queuePickpocket("a", "drunk");
    runTicks(sim, PICKPOCKET_INTERVAL_TICKS - 1);
    expect(player(sim).skills.thievingXp).toBe(PICKPOCKETS.drunk.xp);

    runTicks(sim, 1);
    expect(player(sim).skills.thievingXp).toBe(2 * PICKPOCKETS.drunk.xp);
  });

  test.each([["aldous"], ["constructor"], [7], [undefined]])(
    "ignores a click naming %s, which isn't a mark here",
    (target) => {
      const sim = thief(() => SUCCEED);
      sim.queuePickpocket("a", target);
      runTicks(sim, 2);
      expect(flatPlayerOf(player(sim))).toMatchObject({
        x: 1,
        y: 1,
        thievingXp: 0,
      });
    },
  );
});

describe("the busy state", () => {
  test("ignores the clicks that act at once: equipping, taking off, mixing and moving items", () => {
    const sim = thief(() => SUCCEED, {
      items: ["copperSword", "herb", "berry"],
    });
    sim.equip("a", 0);
    sim.makeBusy("a", 5, { hittable: true });
    const before = {
      inventory: [...player(sim).inventory],
      weapon: player(sim).equipment.weapon,
    };

    sim.takeOff("a", "weapon");
    sim.mix("a", 1);
    sim.moveItem("a", 1, 2);
    sim.equip("a", 0);

    expect([...player(sim).inventory]).toEqual(before.inventory);
    expect(player(sim).equipment.weapon).toBe(before.weapon);
  });

  test("a stunned player can still be hit, and doesn't fight back while stunned", () => {
    const sim = thief(() => FAIL, { tiles: SKELETON_TILES });
    sim.makeBusy("a", 20, { hittable: true });
    const events = runTicks(sim, 10);

    expect(events.some((event) => event.type === "enemySwing")).toBe(true);
    expect(player(sim).action).toBe("");
  });

  test("a player busy without being hittable isn't noticed or hit", () => {
    const sim = thief(() => FAIL, { tiles: SKELETON_TILES });
    sim.makeBusy("a", 20, { hittable: false });
    const events = runTicks(sim, 10);

    expect(events.some((event) => event.type === "enemySwing")).toBe(false);
    expect(player(sim).health).toBe(1000);
  });

  test("ends on its tick, after which the player acts again", () => {
    const sim = thief(() => SUCCEED);
    sim.makeBusy("a", 3, { hittable: false });
    runTicks(sim, 2);
    expect(sim.isBusy("a")).toBe(true);
    runTicks(sim, 1);
    expect(sim.isBusy("a")).toBe(false);
  });
});

/** A region like `TILES` with `standing` at (3,1) in the drunk's place. */
const regionWith = (standing: string) =>
  parseRegion(
    ["TTTTTTT", `TR.${standing}..T`, "T.....T", "TTTTTTT"].join("\n"),
  );

describe.each([
  ["jory", "J"],
  ["marta", "M"],
  ["odo", "B"],
  ["hollis", "L"],
] as const)("pickpocketing %s", (target, tile) => {
  const { level, called, xp, failHit, coins: pays, rare } = PICKPOCKETS[target];
  const tiles = regionWith(tile);

  test("is refused a level below the requirement", () => {
    const sim = thief(() => SUCCEED, {
      tiles,
      thievingXp: xpForLevel(level - 1),
    });
    sim.queuePickpocket("a", target);
    runTicks(sim, 2);
    expect(player(sim)).toMatchObject({ x: 1, y: 1 });
    expect(player(sim).skills.thievingXp).toBe(xpForLevel(level - 1));
  });

  test("at the requirement, walks over and pays coins, the rare item and experience", () => {
    // The failure roll, then the coins' amount, then the rare item's roll.
    const sim = thief(rolls(SUCCEED, SUCCEED, SUCCEED, 0), {
      tiles,
      thievingXp: xpForLevel(level),
    });
    sim.queuePickpocket("a", target);
    const events = runTicks(sim, 1);

    expect(player(sim)).toMatchObject({ x: 2, y: 1 });
    expect(coins(sim)).toBe(pays.most);
    expect(player(sim).inventory).toContain(rare.item);
    expect(player(sim).skills.thievingXp).toBe(xpForLevel(level) + xp);
    expect(lines(events)).toEqual([`You pick ${called}'s pocket.`]);
  });

  test("a failure deals its hit, then stuns", () => {
    const sim = thief(() => FAIL, {
      tiles,
      thievingXp: xpForLevel(level),
      health: failHit + 500,
    });
    sim.queuePickpocket("a", target);
    const events = runTicks(sim, 1);
    expect(player(sim).health).toBe(500);
    expect(sim.isBusy("a")).toBe(true);
    expect(lines(events)).toEqual([
      `${called} catches you and shoves you. You're stunned.`,
    ]);
  });

  test("a failure's hit never kills", () => {
    const sim = thief(() => FAIL, {
      tiles,
      thievingXp: xpForLevel(level),
      health: failHit - 1,
    });
    sim.queuePickpocket("a", target);
    runTicks(sim, 1);
    expect(player(sim)).toMatchObject({ health: 1, dead: false });
    expect(sim.isBusy("a")).toBe(true);
  });

  if (target !== "jory")
    test("talk still opens once the stun ends", () => {
      const sim = thief(() => FAIL, { tiles, thievingXp: xpForLevel(level) });
      sim.queuePickpocket("a", target);
      runTicks(sim, 1 + STUN_TICKS);
      sim.queueVisit("a", target);
      expect(runTicks(sim, 1)).toContainEqual(
        expect.objectContaining({
          type: "talk",
          player: "a",
          villager: target,
        }),
      );
    });
});

describe("the villagers who aren't marks", () => {
  test("Aldous, the banker, can't be pickpocketed", () => {
    const sim = thief(() => SUCCEED, {
      tiles: regionWith("$"),
      thievingXp: xpForLevel(99),
    });
    sim.queuePickpocket("a", "aldous");
    runTicks(sim, 2);
    expect(flatPlayerOf(player(sim))).toMatchObject({
      x: 1,
      y: 1,
      thievingXp: xpForLevel(99),
    });
  });

  test.each([
    ["marta", "M"],
    ["aldous", "$"],
  ])("%s can't be attacked", (villager, tile) => {
    const sim = thief(() => SUCCEED, { tiles: regionWith(tile) });
    sim.queueTarget("a", villager);
    runTicks(sim, 3);
    expect(player(sim)).toMatchObject({ x: 1, y: 1, action: "" });
  });

  test("Marta's store still opens for a player she caught", () => {
    const sim = thief(() => FAIL, {
      tiles: regionWith("M"),
      thievingXp: xpForLevel(20),
    });
    sim.queuePickpocket("a", "marta");
    runTicks(sim, 1 + STUN_TICKS);
    sim.queueVisit("a", "marta", "openStore");
    expect(runTicks(sim, 1)).toContainEqual({
      type: "storeOpened",
      player: "a",
    });
  });
});

describe("empty pockets", () => {
  const { emptyTicks, xp } = PICKPOCKETS.drunk;

  /** Picks Pell once, from beside him, and waits out the attempt interval. */
  function pick(sim: Simulation, id = "a") {
    sim.queuePickpocket(id, "drunk");
    return runTicks(sim, PICKPOCKET_INTERVAL_TICKS);
  }

  /** Picks Pell `times` times. */
  function pickTimes(sim: Simulation, times: number) {
    for (let i = 0; i < times; i++) pick(sim);
  }

  function addSecondThief(sim: Simulation, id: string, username: string) {
    sim.addPlayer(
      id,
      {
        x: 1,
        y: 1,
        defenseXp: 0,
        herblawXp: 0,
        hitpointsXp: 4050,
        thievingXp: 0,
        health: 1000,
        inventory: Array<string>(INVENTORY_SLOTS).fill(""),
        inventoryCounts: [],
      },
      username,
    );
  }

  test("after 3 picks Pell's pockets are empty: an attempt doesn't roll, pays nothing and costs nothing", () => {
    const random = rolls(FAIL, ...Array<number>(3 * 3).fill(SUCCEED));
    const sim = thief(random);
    pickTimes(sim, PICKS_BEFORE_EMPTY);
    expect(player(sim).skills.thievingXp).toBe(3 * xp);
    const coinsBefore = coins(sim);

    const events = pick(sim);
    expect(lines(events)).toEqual([
      "Pell's pockets are empty. Come back later.",
    ]);
    expect(coins(sim)).toBe(coinsBefore);
    expect(player(sim).skills.thievingXp).toBe(3 * xp);
    expect(player(sim).health).toBe(1000);
    expect(sim.isBusy("a")).toBe(false);
  });

  test("Pell's pockets fill again once the timer runs out", () => {
    const sim = thief(() => SUCCEED);
    pickTimes(sim, PICKS_BEFORE_EMPTY);
    runTicks(sim, emptyTicks - PICKPOCKET_INTERVAL_TICKS - 1);
    expect(lines(pick(sim))).toEqual([
      "Pell's pockets are empty. Come back later.",
    ]);

    expect(lines(pick(sim))).toEqual(["You pick Pell's pocket."]);
    expect(player(sim).skills.thievingXp).toBe(4 * xp);
  });

  test("a partial count is forgotten once no pick has paid for as long as the pockets stay empty", () => {
    const sim = thief(() => SUCCEED);
    pickTimes(sim, PICKS_BEFORE_EMPTY - 1);
    runTicks(sim, emptyTicks - PICKPOCKET_INTERVAL_TICKS);
    pickTimes(sim, PICKS_BEFORE_EMPTY);
    expect(player(sim).skills.thievingXp).toBe(
      (2 * PICKS_BEFORE_EMPTY - 1) * xp,
    );
    expect(lines(pick(sim))).toEqual([
      "Pell's pockets are empty. Come back later.",
    ]);
  });

  test("a partial count still holds just before its quiet spell ends", () => {
    const sim = thief(() => SUCCEED);
    pickTimes(sim, PICKS_BEFORE_EMPTY - 1);
    runTicks(sim, emptyTicks - PICKPOCKET_INTERVAL_TICKS - 1);
    pick(sim);
    expect(lines(pick(sim))).toEqual([
      "Pell's pockets are empty. Come back later.",
    ]);
  });

  test("failures don't count toward the limit", () => {
    const sim = thief(rolls(SUCCEED, FAIL));
    pick(sim);
    runTicks(sim, STUN_TICKS);
    pickTimes(sim, PICKS_BEFORE_EMPTY);
    expect(player(sim).skills.thievingXp).toBe(3 * xp);
  });

  test("empty pockets for one player leave Pell's pockets full for another", () => {
    const sim = thief(() => SUCCEED);
    addSecondThief(sim, "b", "bo");
    pickTimes(sim, PICKS_BEFORE_EMPTY);
    expect(lines(pick(sim, "b"))).toContain("You pick Pell's pocket.");
  });

  test("Pell's pockets stay empty for a player who leaves and comes back", () => {
    const sim = thief(() => SUCCEED);
    pickTimes(sim, PICKS_BEFORE_EMPTY);
    sim.removePlayer("a");
    addSecondThief(sim, "a2", "ada");
    expect(lines(pick(sim, "a2"))).toEqual([
      "Pell's pockets are empty. Come back later.",
    ]);
  });

  test("a villager whose pockets are empty still talks and trades", () => {
    const sim = thief(() => SUCCEED, {
      tiles: regionWith("M"),
      thievingXp: xpForLevel(20),
    });
    for (let i = 0; i <= PICKS_BEFORE_EMPTY; i++) {
      sim.queuePickpocket("a", "marta");
      runTicks(sim, PICKPOCKET_INTERVAL_TICKS);
    }
    sim.queueVisit("a", "marta", "openStore");
    expect(runTicks(sim, 1)).toContainEqual({
      type: "storeOpened",
      player: "a",
    });
  });
});
