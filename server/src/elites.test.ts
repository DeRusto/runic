import { Decoder, Encoder } from "@colyseus/schema";
import { parseRegion, type EnemyKind } from "@runic/shared";
import { expect, test } from "vitest";
import { newSave } from "./playerSave.ts";
import type { PlayerSave } from "./saves.ts";
import { Simulation } from "./simulation.ts";
import { WorldState } from "./worldState.ts";

function encounter(glyph: string, kind?: EnemyKind) {
  let roll = 0;
  const rolls: number[] = [];
  const tiles = parseRegion(`TR${glyph}........T`);
  if (kind) tiles[0]![2]!.enemy = kind;
  const sim = new Simulation(tiles, () => rolls.shift() ?? roll);
  const enemy = sim.state.enemies.get("0")!;
  const add = (id: string, x = 1, save: Partial<PlayerSave> = {}) => {
    sim.addPlayer(
      id,
      {
        ...newSave({ x, y: 0 }),
        health: 9000,
        hitpointsXp: 400_000,
        ...save,
      },
      id,
    );
    return sim.state.players.get(id)!;
  };
  const advanceUntil = (type: "enemyDied" | "enemyReturned") => {
    for (let i = 0; i < 1500; i++) {
      sim.tick();
      if (sim.events.splice(0).some((event) => event.type === type)) return;
    }
    throw new Error(`No ${type} event`);
  };
  const kill = (id: string) => {
    roll = 0;
    sim.queueTarget(id, "0");
    advanceUntil("enemyDied");
  };
  const returnWith = (value: number) => {
    roll = value;
    advanceUntil("enemyReturned");
  };
  return {
    sim,
    enemy,
    add,
    kill,
    returnWith,
    rolls,
    setRoll: (value: number) => {
      roll = value;
    },
  };
}

test.each(Array.from({ length: 20 }, (_, i) => i / 20))(
  "a Fenwing starts ordinary and returns according to the roll %f",
  (roll) => {
    const { enemy, add, kill, returnWith } = encounter("j");
    expect(enemy).toMatchObject({ elite: false, health: 500, maxHealth: 500 });
    add("a");
    kill("a");
    returnWith(roll);
    expect(enemy).toMatchObject({
      elite: roll === 0,
      health: roll === 0 ? 1000 : 500,
      maxHealth: roll === 0 ? 1000 : 500,
    });
  },
);

test("a Tarn Ox returns ordinary even on a roll of zero", () => {
  const { enemy, add, kill, returnWith } = encounter("X");
  add("a");
  kill("a");
  returnWith(0);
  expect(enemy).toMatchObject({ elite: false, health: 200, maxHealth: 200 });
});

test("the elite flag and its own maximum health are sent to clients", () => {
  const { sim, add, kill, returnWith } = encounter("j");
  const encoder = new Encoder(sim.state);
  const state = new WorldState();
  const decoder = new Decoder(state);
  decoder.decode(encoder.encodeAll());
  expect(state.enemies.get("0")).toMatchObject({
    elite: false,
    maxHealth: 500,
  });
  add("a");
  kill("a");
  returnWith(0.04999);
  decoder.decode(encoder.encode());
  expect(state.enemies.get("0")).toMatchObject({
    elite: true,
    health: 1000,
    maxHealth: 1000,
  });
});

test("an elite keeps its doubled health through leashing, then rolls again on its next return", () => {
  const { sim, enemy, add, kill, returnWith, setRoll } = encounter("j");
  const player = add("a");
  kill("a");
  returnWith(0);
  sim.queueTarget("a", "0");
  sim.tick();
  expect(enemy.health).toBeLessThan(1000);
  expect(enemy.state).toBe("fighting");
  setRoll(0.99);
  sim.queueWalk("a", { x: 9, y: 0 });
  for (let i = 0; i < 30; i++) sim.tick();
  expect(player.x).toBe(9);
  expect(enemy).toMatchObject({
    x: 2,
    elite: true,
    health: 1000,
    state: "idle",
  });
  kill("a");
  returnWith(0.05);
  expect(enemy).toMatchObject({ elite: false, health: 500, maxHealth: 500 });
});

test("an elite Fenwing lands on 39 percent and can hit for 188", () => {
  const { sim, add, kill, returnWith, rolls } = encounter("j");
  add("a");
  kill("a");
  returnWith(0);
  sim.queueTarget("a", "0");
  for (let i = 0; i < 4; i++) sim.tick();
  rolls.push(0.39, 0.9999, 0.1);
  sim.tick();
  expect(sim.events.filter(({ type }) => type === "enemySwing")).toMatchObject([
    { damage: 188, critical: false },
  ]);
});

test.each([
  { glyph: "j", name: "Fenwing", attack: "swing" },
  { glyph: "I", name: "Thornling", attack: "shot" },
])("an elite $name reports a critical $attack", ({ glyph, attack }) => {
  const { sim, add, kill, returnWith, rolls } = encounter(glyph);
  const player = add("a", attack === "shot" ? 3 : 1);
  kill("a");
  returnWith(0);
  sim.queueTarget("a", "0");
  sim.tick();
  // The Thornling can still shoot after its target steps out of melee reach.
  if (attack === "shot") sim.queueWalk("a", { x: 4, y: 0 });
  for (let i = 0; i < 3; i++) sim.tick();
  if (attack === "shot") expect(player.x).toBe(4);
  const health = player.health;
  rolls.push(0, 0, 0);
  sim.tick();
  expect(sim.events.filter(({ type }) => type === "enemySwing")).toMatchObject([
    { enemy: "0", player: "a", damage: 150, blocked: false, critical: true },
  ]);
  expect(player.health).toBe(health - 150);
});

test("an elite Fenwing gives twice the Hitpoints experience through damage", () => {
  const { add, kill, returnWith } = encounter("j");
  const player = add("a");
  const before = player.skills.hitpointsXp;
  kill("a");
  expect(player.skills.hitpointsXp - before).toBe(30);
  returnWith(0);
  const ordinaryXp = player.skills.hitpointsXp;
  kill("a");
  expect(player.skills.hitpointsXp - ordinaryXp).toBe(60);
});

test.each([
  [
    "fenwing",
    "rawFenwing",
    "feather",
    "smoothPebble",
    "bones",
    3,
    "copperRing",
  ],
  [
    "bristleback",
    "rawBristleback",
    "bristleHide",
    "bristleBrush",
    "bones",
    1,
    "ironGloves",
  ],
  [
    "cinderhorn",
    "rawCinderhorn",
    "cinderHide",
    "charredHornTip",
    "heavyBones",
    1,
    "emberiteGloves",
  ],
  [
    "screeRam",
    "rawScreeRam",
    "screeHide",
    "hornShaving",
    "heavyBones",
    1,
    "duskiteGloves",
  ],
  [
    "spider",
    "rawSpiderLeg",
    "spiderSilk",
    "webbedFly",
    undefined,
    1,
    "copperRing",
  ],
] as const)(
  "an elite %s doubles its meat, other material and curio picks, then rolls its elite row",
  (kind, meat, material, curio, bone, count, piece) => {
    const { sim, add, kill, returnWith } = encounter("j", kind);
    add("a");
    kill("a");
    returnWith(0);
    const old = new Set(sim.state.groundItems.keys());
    kill("a");
    const drops = [...sim.state.groundItems]
      .filter(([id]) => !old.has(id))
      .map(([, drop]) => ({
        item: drop.item,
        count: drop.count,
        owner: drop.owner,
      }));
    expect(drops).toEqual([
      { item: material, count, owner: "a" },
      { item: material, count, owner: "a" },
      { item: meat, count: 1, owner: "a" },
      { item: meat, count: 1, owner: "a" },
      { item: curio, count: 1, owner: "a" },
      { item: curio, count: 1, owner: "a" },
      ...(bone ? [{ item: bone, count: 1, owner: "a" }] : []),
      { item: `${piece}:rare:fortitude`, count: 1, owner: "a" },
    ]);
  },
);

test("each damager gets two bag picks, two curio picks and an elite row roll from an elite Gorger", () => {
  const { sim, add, kill, returnWith } = encounter("y");
  add("a");
  kill("a");
  returnWith(0);
  const old = new Set(sim.state.groundItems.keys());
  add("b", 3);
  sim.queueTarget("b", "0");
  kill("a");
  const drops = [...sim.state.groundItems]
    .filter(([id]) => !old.has(id))
    .map(([, { owner, item, count }]) => [owner, item, count]);
  expect(drops.sort()).toEqual([
    ["a", "bronzeSword:rare:fortitude", 1],
    ["a", "chewedBoot", 1],
    ["a", "chewedBoot", 1],
    ["a", "spiderSilk", 1],
    ["a", "spiderSilk", 1],
    ["b", "bronzeSword:rare:fortitude", 1],
    ["b", "chewedBoot", 1],
    ["b", "chewedBoot", 1],
    ["b", "spiderSilk", 1],
    ["b", "spiderSilk", 1],
  ]);
});

test("an elite Mage doubles ordinary picks, gives heavy bones and rolls the offering sigil once per damager", () => {
  const { sim, add, kill, returnWith } = encounter("Z");
  add("a", 1, { quests: { hollisRunes: { stage: "offering", turns: 0 } } });
  kill("a");
  returnWith(0);
  const old = new Set(sim.state.groundItems.keys());
  add("b", 3);
  sim.queueTarget("b", "0");
  kill("a");
  const loot = [...sim.state.groundItems]
    .filter(([id]) => !old.has(id))
    .map(([, { owner, item }]) => [owner, item]);
  expect(loot.sort()).toEqual([
    ["a", "airRune"],
    ["a", "airRune"],
    ["a", "boneSigil"],
    ["a", "candleStub"],
    ["a", "candleStub"],
    ["a", "coins"],
    ["a", "coins"],
    ["a", "heavyBones"],
    ["a", "steelRing:rare:fortitude"],
    ["b", "airRune"],
    ["b", "airRune"],
    ["b", "candleStub"],
    ["b", "candleStub"],
    ["b", "coins"],
    ["b", "coins"],
    ["b", "heavyBones"],
    ["b", "steelRing:rare:fortitude"],
  ]);
});

test("an elite Imp doubles its curio and coin picks, then rolls its elite row", () => {
  const { sim, add, kill, returnWith } = encounter("I", "imp");
  add("a");
  kill("a");
  returnWith(0);
  const old = new Set(sim.state.groundItems.keys());
  kill("a");
  expect(
    [...sim.state.groundItems]
      .filter(([id]) => !old.has(id))
      .map(([, { item }]) => item),
  ).toEqual([
    "tinyPitchfork",
    "tinyPitchfork",
    "coins",
    "coins",
    "ironGloves:rare:fortitude",
  ]);
});

test("an elite Mage still notices at three tiles, stands to shoot, and leashes at four", () => {
  const { sim, enemy, add, kill, returnWith, setRoll } = encounter("Z");
  add("first");
  kill("first");
  sim.removePlayer("first");
  returnWith(0);
  add("a", 6);
  setRoll(0.99);
  sim.tick();
  expect(enemy).toMatchObject({ x: 2, target: "", state: "idle" });
  sim.queueWalk("a", { x: 5, y: 0 });
  sim.tick();
  expect(enemy).toMatchObject({ x: 2, target: "a", state: "fighting" });
  sim.queueWalk("a", { x: 6, y: 0 });
  for (let i = 0; i < 4; i++) sim.tick();
  expect(enemy.x).toBe(2);
  expect(sim.events).toContainEqual(
    expect.objectContaining({ type: "enemySwing", player: "a" }),
  );
  sim.queueWalk("a", { x: 7, y: 0 });
  for (let i = 0; i < 3; i++) sim.tick();
  expect(enemy).toMatchObject({
    x: 2,
    target: "",
    state: "idle",
    elite: true,
    health: 6400,
  });
});

/** The loot an elite of this kind leaves when every roll of the fight and the loot is `roll`, with the lines its damagers are told. */
function eliteLoot(kind: EnemyKind, roll: number, damagers = ["a"]) {
  const { sim, add, kill, returnWith, setRoll } = encounter("j", kind);
  const strong = { attackXp: 400_000, strengthXp: 400_000 };
  damagers.forEach((id, i) => add(id, 1 + 2 * i, strong));
  kill(damagers[0]!);
  returnWith(0);
  expect(sim.state.enemies.get("0")!.elite).toBe(true);
  const old = new Set(sim.state.groundItems.keys());
  setRoll(roll);
  for (const id of damagers) sim.queueTarget(id, "0");
  const told: string[] = [];
  for (
    let i = 0;
    i < 1500 && sim.state.enemies.get("0")!.state !== "dead";
    i++
  ) {
    sim.tick();
    for (const event of sim.events.splice(0))
      if (event.type === "told") told.push(event.line);
  }
  const drops = [...sim.state.groundItems]
    .filter(([id]) => !old.has(id))
    .map(([, { owner, item }]) => [owner, item]);
  return { drops, told };
}

test("an elite Skeleton gives each damager a piece of Iron gear when the row's roll lands", () => {
  const { drops } = eliteLoot("skeleton", 0, ["a", "b"]);
  expect(drops).toContainEqual(["a", "ironSword:rare:fortitude"]);
  expect(drops).toContainEqual(["b", "ironSword:rare:fortitude"]);
});

test("an elite Skeleton gives no piece when the row's roll misses 1 in 4", () => {
  const { drops } = eliteLoot("skeleton", 0.25);
  expect(drops.filter(([, item]) => item!.startsWith("iron"))).toEqual([]);
});

test("a Saltback leaves hide, a cut, heavy bones and a curio when the rolls land", () => {
  const { sim, add, kill } = encounter("4");
  add("a", 1, { attackXp: 400_000, strengthXp: 400_000 });
  kill("a");
  expect(
    [...sim.state.groundItems.values()].map(({ item, count, owner }) => [
      item,
      count,
      owner,
    ]),
  ).toEqual([
    ["saltbackHide", 1, "a"],
    ["rawSaltback", 1, "a"],
    ["saltCrust", 1, "a"],
    ["heavyBones", 1, "a"],
  ]);
});

test("each damager can find Duskite gloves in an elite Saltback's hoard", () => {
  const { drops, told } = eliteLoot("saltback", 0, ["a", "b"]);
  expect(drops).toContainEqual(["a", "duskiteGloves:rare:fortitude"]);
  expect(drops).toContainEqual(["b", "duskiteGloves:rare:fortitude"]);
  expect(told).toContain(
    "From its hoard, you find [Duskite gloves of Fortitude]. It is on the ground.",
  );
});

test("an elite Cinderhorn's Emberite piece lands as a hoard", () => {
  const { drops, told } = eliteLoot("cinderhorn", 0);
  expect(drops).toContainEqual(["a", "emberiteGloves:rare:fortitude"]);
  expect(told).toContain(
    "From its hoard, you find [Cinder hide gloves of Fortitude]. It is on the ground.",
  );
});

test("a Briarwolf leaves hide, bones and a curio when the rolls land", () => {
  const { sim, add, kill } = encounter("j", "briarwolf");
  add("a", 1, { attackXp: 400_000, strengthXp: 400_000 });
  kill("a");
  expect(
    [...sim.state.groundItems.values()].map(({ item, count, owner }) => [
      item,
      count,
      owner,
    ]),
  ).toEqual([
    ["briarwolfHide", 1, "a"],
    ["gnawedBuckle", 1, "a"],
    ["bones", 1, "a"],
  ]);
});

test("each damager can find Emberite jewellery in an elite Briarwolf's hoard", () => {
  const { drops, told } = eliteLoot("briarwolf", 0, ["a", "b"]);
  expect(drops).toContainEqual(["a", "emberiteRing:rare:fortitude"]);
  expect(drops).toContainEqual(["b", "emberiteRing:rare:fortitude"]);
  expect(told).toContain(
    "From its hoard, you find [Emberite ring of Fortitude]. It is on the ground.",
  );
});

test("an ordinary Skeleton never rolls the elite row", () => {
  const { sim, add, kill } = encounter("j", "skeleton");
  add("a");
  kill("a");
  expect(
    [...sim.state.groundItems.values()].filter(({ item }) =>
      item.startsWith("iron"),
    ),
  ).toEqual([]);
});

test("an Outlaw leaves food, coins, gear below Duskite, bones and a curio when every roll lands", () => {
  const { sim, add, kill } = encounter("j", "outlaw");
  add("a", 1, { attackXp: 400_000, strengthXp: 400_000 });
  kill("a");
  const drops = [...sim.state.groundItems.values()].map(({ item }) => item);
  expect(drops).toContain("cookedTrout");
  expect(drops).toContain("coins");
  expect(drops).toContain("loadedDice");
  expect(drops).toContain("heavyBones");
  const gear = drops.filter((item) => /^(emberite|brightember)/.test(item));
  expect(gear).toHaveLength(1);
  expect(drops.some((item) => item.startsWith("duskite"))).toBe(false);
});

test("an elite Outlaw gives each damager a piece of Duskite gear, not as a hoard", () => {
  const { drops, told } = eliteLoot("outlaw", 0, ["a", "b"]);
  expect(drops).toContainEqual(["a", "duskiteSword:rare:fortitude"]);
  expect(drops).toContainEqual(["b", "duskiteSword:rare:fortitude"]);
  expect(told.some((line) => line.includes("hoard"))).toBe(false);
});

test("an elite Outlaw archer's piece is a Greypine bow, chestplate or helmet at Duskite", () => {
  const { drops } = eliteLoot("outlawArcher", 0);
  expect(drops).toContainEqual(["a", "greypineBow:rare:fortitude"]);
});
