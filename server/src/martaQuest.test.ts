import {
  EMPTY_SLOT,
  INVENTORY_SLOTS,
  journalLine,
  nodesOf,
  parseRegion,
  QUEST_DONE,
  QUESTS,
  stageOf,
  type VillagerId,
} from "@runic/shared";
import { expect, test } from "vitest";
import { newSave } from "./playerSave.ts";
import type { PlayerSave } from "./saves.ts";
import { Simulation } from "./simulation.ts";

// Marta stands at (1,1) and Aldous at (3,1), with (2,1) beside them both; the respawn is (4,1).
const STREET = parseRegion(["TTTTTT", "TM.$RT", "TTTTTT"].join("\n"));

/** Opens the street with a player standing between Marta and Aldous. */
function loadOnTheStreet(save: PlayerSave) {
  const sim = new Simulation(STREET, () => 0.99);
  sim.addPlayer("a", save);
  const player = sim.state.players.get("a")!;

  const tick = () => {
    sim.tick();
    return sim.events.splice(0);
  };
  const visit = (villager: VillagerId) => {
    sim.queueVisit("a", villager);
    return tick();
  };
  const choose = (villager: VillagerId, node: string, text: string) => {
    const choice = nodesOf(villager)[node]?.choices?.findIndex(
      (choice) => choice.text === text,
    );
    expect(choice).toBeGreaterThanOrEqual(0);
    sim.choose("a", choice!);
    return tick();
  };
  /** The journal's line for the delivery, as the client shows it. */
  const journal = () => {
    const at = [...player.quests].indexOf("martaDelivery");
    const stage = player.questStages[at];
    if (stage === QUEST_DONE) return "Completed.";
    return journalLine(stageOf(QUESTS.martaDelivery, stage)!, player);
  };
  return { sim, player, visit, choose, journal };
}

/** A new player, holding these [item, count] stacks from slot 0. */
function onTheStreet(...items: [string, number][]) {
  const save = newSave({ x: 2, y: 1 });
  for (const [slot, [item]] of items.entries()) save.inventory[slot] = item;
  return loadOnTheStreet({
    ...save,
    inventoryCounts: save.inventory.map((_, slot) => items[slot]?.[1] ?? 0),
  });
}

const talk = (villager: VillagerId, node: string) => ({
  type: "talk",
  player: "a",
  villager,
  node,
});
const told = (line: string) => ({ type: "told", player: "a", line });

/** Asks Marta about the work and accepts it. */
function acceptDelivery({ visit, choose }: ReturnType<typeof onTheStreet>) {
  visit("marta");
  choose("marta", "greet", "Anything I can help with?");
  return choose("marta", "deliveryOffer", "I'll find it.");
}

test("a new player with no quest points takes the delivery, and the journal sends them to Aldous", () => {
  const street = onTheStreet();
  const { player, journal } = street;
  expect(player.questPoints).toBe(0);
  expect(acceptDelivery(street)).toEqual([talk("marta", "deliveryAccepted")]);
  expect(street.visit("marta")).toContainEqual(talk("marta", "parcelWait"));
  expect([...player.quests]).toEqual(["martaDelivery"]);
  expect([...player.questStages]).toEqual(["collect"]);
  expect(journal()).toMatch(/Aldous/);
});

/** Asks Aldous for the parcel he opens with while the delivery wants it. */
function collectParcel({ visit, choose }: ReturnType<typeof onTheStreet>) {
  expect(visit("aldous")).toContainEqual(talk("aldous", "parcel"));
  return choose("aldous", "parcel", "I'll take it to Marta.");
}

test("Aldous hands over the parcel once, and the journal sends the player back to Marta", () => {
  const street = onTheStreet();
  const { player, visit, journal } = street;
  expect(visit("aldous")).toContainEqual(talk("aldous", "greet"));
  acceptDelivery(street);
  expect(collectParcel(street)).toEqual([
    { ...told("Aldous hands you Marta's [Parcel]."), items: ["parcel"] },
    talk("aldous", "parcelGiven"),
  ]);
  expect([...player.inventory][0]).toBe("parcel");
  expect([...player.questStages]).toEqual(["return"]);
  expect(journal()).toMatch(/back to Marta/);

  // Talking to him again opens with his bank, and gives no second parcel.
  expect(visit("aldous")).toContainEqual(talk("aldous", "greet"));
  expect([...player.inventory].filter((item) => item === "parcel")).toEqual([
    "parcel",
  ]);
});

test("with a full inventory Aldous keeps the parcel until the player makes room and asks again", () => {
  const street = onTheStreet(
    ...Array.from({ length: INVENTORY_SLOTS }, (): [string, number] => [
      "copperSword",
      1,
    ]),
  );
  const { sim, player, choose } = street;
  acceptDelivery(street);
  expect(collectParcel(street)).toEqual([
    told("Your inventory is full."),
    talk("aldous", "parcel"),
  ]);
  expect([...player.inventory]).not.toContain("parcel");
  expect([...player.questStages]).toEqual(["collect"]);

  player.inventory[0] = EMPTY_SLOT;
  player.inventoryCounts[0] = 0;
  expect(choose("aldous", "parcel", "I'll take it to Marta.")).toContainEqual(
    talk("aldous", "parcelGiven"),
  );
  // A click on the handover's index once the talk has moved on cannot hand over a second parcel.
  sim.choose("a", 0);
  sim.tick();
  expect([...player.inventory].filter((item) => item === "parcel")).toEqual([
    "parcel",
  ]);
  expect([...player.questStages]).toEqual(["return"]);
});

test("a return without the parcel keeps the delivery going", () => {
  const street = onTheStreet();
  const { player, visit, choose } = street;
  acceptDelivery(street);
  collectParcel(street);
  // Banked, so the inventory holds none.
  player.inventory[0] = EMPTY_SLOT;
  player.inventoryCounts[0] = 0;
  player.bank[0] = "parcel";
  player.bankCounts[0] = 1;
  expect(visit("marta")).toContainEqual(talk("marta", "parcelReturn"));
  expect(choose("marta", "parcelReturn", "Here's your parcel.")).toEqual([
    { ...told("You have no [Parcel] to hand over."), items: ["parcel"] },
    talk("marta", "parcelReturn"),
  ]);
  expect([...player.questStages]).toEqual(["return"]);
  expect(player.questPoints).toBe(0);
});

test("a saved delivery resumes with the parcel and pays one quest point and 25 coins once, including after reload", () => {
  const street = onTheStreet(["coins", 10]);
  acceptDelivery(street);
  collectParcel(street);

  const savedReturn = street.sim.saveOf("a")!;
  expect(savedReturn.quests).toEqual({
    martaDelivery: { stage: "return", turns: 0 },
  });
  const { sim, player, visit, choose, journal } = loadOnTheStreet(savedReturn);
  expect([...player.inventory].slice(0, 2)).toEqual(["coins", "parcel"]);
  expect(journal()).toMatch(/back to Marta/);
  expect(visit("aldous")).toContainEqual(talk("aldous", "greet"));
  expect(visit("marta")).toContainEqual(talk("marta", "parcelReturn"));
  expect(choose("marta", "parcelReturn", "Here's your parcel.")).toEqual([
    told("You finish Marta's missing delivery. You earn 1 quest point."),
    { ...told("You earn 25 coins."), items: ["coins"] },
    talk("marta", "deliveryDone"),
  ]);
  // Clicking the hand-in's index again, now the store's choice, cannot pay twice.
  sim.choose("a", 0);
  sim.tick();
  expect([...player.inventory].slice(0, 2)).toEqual(["coins", EMPTY_SLOT]);
  expect([...player.inventoryCounts].slice(0, 2)).toEqual([35, 0]);
  expect(journal()).toBe("Completed.");

  const savedDone = sim.saveOf("a")!;
  expect(savedDone).toMatchObject({
    quests: { martaDelivery: { stage: QUEST_DONE, turns: 0 } },
    questPoints: 1,
  });
  const finished = loadOnTheStreet(savedDone);
  expect(finished.visit("marta")).toContainEqual(talk("marta", "deliveryDone"));
  expect(nodesOf("marta").deliveryDone!.choices).not.toContainEqual(
    expect.objectContaining({ action: "quest" }),
  );
  expect(finished.visit("aldous")).toContainEqual(talk("aldous", "greet"));
  expect(finished.player.questPoints).toBe(1);
  expect([...finished.player.inventoryCounts][0]).toBe(35);
});

test("a lost parcel can be fetched again, but one in the bank or inventory stops a second", () => {
  const street = onTheStreet();
  const { player, visit } = street;
  acceptDelivery(street);
  collectParcel(street);

  player.bank[0] = "parcel";
  player.bankCounts[0] = 1;
  player.inventory[0] = EMPTY_SLOT;
  player.inventoryCounts[0] = 0;
  expect(visit("aldous")).toContainEqual(talk("aldous", "greet"));

  // Gone from the bank too, as a dropped parcel left on the ground would be.
  player.bank[0] = EMPTY_SLOT;
  player.bankCounts[0] = 0;
  expect(collectParcel(street)).toEqual([
    { ...told("Aldous hands you Marta's [Parcel]."), items: ["parcel"] },
    talk("aldous", "parcelGiven"),
  ]);
  expect([...player.inventory][0]).toBe("parcel");
  expect([...player.questStages]).toEqual(["return"]);
  expect(visit("aldous")).toContainEqual(talk("aldous", "greet"));
});

test("a dropped parcel is lost rather than left on the ground, so fetching another can't make a spare", () => {
  const street = onTheStreet();
  const { sim, player, visit } = street;
  acceptDelivery(street);
  collectParcel(street);

  sim.queueDrop("a", 0, 1);
  sim.tick();
  expect(sim.events.splice(0)).toContainEqual({
    ...told("The [Parcel] is lost. Aldous may have it back."),
    items: ["parcel"],
  });
  expect([...player.inventory]).not.toContain("parcel");
  expect([...sim.state.groundItems.values()]).toEqual([]);

  collectParcel(street);
  expect(visit("aldous")).toContainEqual(talk("aldous", "greet"));
  expect([...player.inventory].filter((item) => item === "parcel")).toEqual([
    "parcel",
  ]);
});
