import {
  FOOD_HEALS,
  parseRegion,
  VILLAGERS,
  type DialogueNode,
  type WorldEvent,
} from "@runic/shared";
import { beforeEach, describe, expect, test } from "vitest";
import { Simulation } from "./simulation.ts";

/** Brannoc stands at (7, 1) and Wenna at (1, 3); the player starts by neither. */
const TILES = parseRegion(
  ["TTTTTTTTT", "TR.....{T", "T.......T", "T}......T", "TTTTTTTTT"].join("\n"),
);
const BRANNOC_SPOT = { x: 6, y: 2 };
const WENNA_SPOT = { x: 2, y: 2 };

let sim: Simulation;
let told: string[];
let talks: WorldEvent[];
const me = () => sim.state.players.get("a")!;
const ticks = (n: number) => {
  for (let i = 0; i < n; i++) {
    sim.tick();
    for (const event of sim.events.splice(0)) {
      if (event.type === "told") told.push(event.line);
      if (event.type === "talk") talks.push(event);
    }
  }
};
const held = (item: string) => {
  const at = [...me().inventory].indexOf(item);
  return at < 0 ? 0 : me().inventoryCounts[at]!;
};
const give = (item: string, count: number) => {
  me().inventory.push(item);
  me().inventoryCounts.push(count);
};
const nodesOf = (villager: "brannoc" | "wenna") =>
  Object.values<DialogueNode>(VILLAGERS[villager].nodes);
const choicesOf = (villager: "brannoc" | "wenna") =>
  nodesOf(villager).flatMap((node) => node.choices ?? []);
const choiceOf = (villager: "brannoc" | "wenna", text: string) =>
  choicesOf(villager).findIndex((choice) => choice.text === text);

beforeEach(() => {
  told = [];
  talks = [];
  sim = new Simulation(TILES, () => 0.99);
  sim.addPlayer("a");
});

describe("Brannoc", () => {
  test("a player who talks to him hears about the Grimfells' veins", () => {
    Object.assign(me(), BRANNOC_SPOT);
    sim.queueVisit("a", "brannoc");
    ticks(1);
    expect(talks).toMatchObject([{ villager: "brannoc", node: "greet" }]);
    const lines = VILLAGERS.brannoc.nodes.greet!.lines.map((l) => l.text);
    expect(lines.join(" ")).toMatch(/vein/i);
  });

  test("he offers neither a store nor a bank", () => {
    const actions = choicesOf("brannoc").map((choice) => choice.action);
    expect(actions).not.toContain("openStore");
    expect(actions).not.toContain("openBank");
  });
});

describe("Wenna", () => {
  const talkToWenna = () => {
    Object.assign(me(), WENNA_SPOT);
    sim.queueVisit("a", "wenna");
    ticks(1);
  };

  test("her talk passes on rumours about the Wilderness and the areas beyond", () => {
    talkToWenna();
    expect(talks).toMatchObject([{ villager: "wenna" }]);
    const said = nodesOf("wenna")
      .flatMap((node) => node.lines.map((l) => l.text))
      .join(" ");
    expect(said).toMatch(/Wilderness/);
    expect(said).toMatch(/Saltfen/);
  });

  test("she sells one drink, which heals less than cooked Pike", () => {
    expect(FOOD_HEALS.get("cider")!.perTick).toBeLessThan(
      FOOD_HEALS.get("cookedPike")!.perTick,
    );
    const buys = choicesOf("wenna").filter(
      (choice) => choice.action === "buyDrink",
    );
    expect(buys).toHaveLength(1);
  });

  test("buying the drink takes its price in coins and gives one", () => {
    give("coins", 20);
    talkToWenna();
    const drink = choiceOf("wenna", "A cider, please.");
    expect(drink).toBeGreaterThanOrEqual(0);
    sim.choose("a", drink);
    ticks(1);
    expect(held("cider")).toBe(1);
    expect(held("coins")).toBeLessThan(20);
  });

  test("buying with no coins gives nothing", () => {
    talkToWenna();
    sim.choose("a", choiceOf("wenna", "A cider, please."));
    ticks(1);
    expect(held("cider")).toBe(0);
    expect(told.join(" ")).toMatch(/coin/);
    // She does not say "Here you are": the talk stays on her greeting.
    expect(talks.at(-1)).toMatchObject({ node: "greet" });
  });

  test("she sells no meals and opens no store or bank", () => {
    const actions = choicesOf("wenna").map((choice) => choice.action);
    expect(actions).not.toContain("openStore");
    expect(actions).not.toContain("openBank");
  });
});
