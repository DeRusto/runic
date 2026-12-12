import { existsSync, readFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { describe, expect, it, test, vi } from "vitest";
import {
  addSeeThroughOutline,
  characterFor,
  CLOTHES,
  ENEMY_LOOKS,
  Figure,
  loadEnemies,
  paintGear,
  SPIDER_GAIT,
  swingFor,
} from "./characters.ts";

const PICK_UP_S = 1.296;
const CLIPS = new Map(
  ["Idle_A", "Running_A", "Spider_Idle", "Spider_Walk"].map((name) => [
    name,
    new THREE.AnimationClip(name, 1, []),
  ]),
);
CLIPS.set("PickUp", new THREE.AnimationClip("PickUp", PICK_UP_S, []));
const DEATH_S = 1.5;
CLIPS.set("Death_A", new THREE.AnimationClip("Death_A", DEATH_S, []));
CLIPS.set("Spawn_Ground", new THREE.AnimationClip("Spawn_Ground", 1, []));
CLIPS.set("Fishing_Cast", new THREE.AnimationClip("Fishing_Cast", 1.8, []));
const PICKAXING_S = 3.733;
CLIPS.set("Pickaxing", new THREE.AnimationClip("Pickaxing", PICKAXING_S, []));

function figureAt(tile: { x: number; y: number }) {
  return new Figure(tile, new THREE.Object3D(), CLIPS);
}

function clipState(figure: Figure, name: string) {
  const action = figure.mixer.clipAction(CLIPS.get(name)!);
  return {
    running: action.isRunning(),
    weight: action.getEffectiveWeight(),
    speed: action.getEffectiveTimeScale(),
  };
}

test("a see-through outline redraws each mesh beside it, skeleton included, with no second shadow", () => {
  const bone = new THREE.Bone();
  const skeleton = new THREE.Skeleton([bone]);
  const body = new THREE.SkinnedMesh(
    new THREE.BufferGeometry(),
    new THREE.MeshStandardMaterial(),
  );
  body.castShadow = true;
  body.bind(skeleton);
  const sword = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshStandardMaterial(),
  );
  const model = new THREE.Group().add(body, bone);
  bone.add(sword);

  addSeeThroughOutline(model);

  const outline = model.children.find(
    (o) => o !== body && o instanceof THREE.SkinnedMesh,
  ) as THREE.SkinnedMesh;
  expect(outline.skeleton).toBe(skeleton);
  expect(outline.castShadow).toBe(false);
  expect(bone.children).toHaveLength(2);
  expect(body.material.stencilWrite).toBe(true);
  expect(outline.material).not.toBe(body.material);
});

test("a Spider dead when first seen is hidden, counts as down, and can come back", () => {
  const figure = figureAt({ x: 1, y: 1 });
  figure.alreadyGone("Death_A");
  expect(figure.model.visible).toBe(false);
  expect(figure.downed).toBe(true);

  figure.reappear();
  expect(figure.model.visible).toBe(true);
  expect(figure.downed).toBe(false);
});

/** A GLB's JSON chunk alone, as its embedded textures won't decode outside a browser. */
const glbJson = (file: string) => {
  const glb = readFileSync(`client/public/models/${file}.glb`);
  return JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
};
const clipsOf = (file: string): string[] =>
  glbJson(file).animations.map((clip: { name: string }) => clip.name);

describe("a player already dead when first seen", () => {
  const deathClip = (figure: Figure) =>
    figure.mixer.clipAction(CLIPS.get("Death_A")!);

  it("lies in the clip's last pose, with no fall to watch", () => {
    const figure = figureAt({ x: 1, y: 1 });
    figure.alreadyDown("Death_A");
    figure.update(16);
    expect(figure.downed).toBe(true);
    expect(deathClip(figure).time).toBe(DEATH_S);
    figure.update(32);
    expect(deathClip(figure).time).toBe(DEATH_S);
    expect(figure.downed).toBe(true);
  });

  it("gets up when the respawn comes", () => {
    const figure = figureAt({ x: 1, y: 1 });
    figure.alreadyDown("Death_A");
    figure.update(16);
    figure.respawn();
    expect(figure.downed).toBe(false);
    expect(clipState(figure, "Spawn_Ground").running).toBe(true);
  });
});

describe("characterFor", () => {
  it("gives a name the same character every time", () => {
    expect(characterFor("alice")).toBe(characterFor("alice"));
  });

  it("gives both characters across a group of names", () => {
    const names = Array.from({ length: 100 }, (_, i) => `player${i}`);
    const knights = names.filter((n) => characterFor(n) === "Knight").length;
    const barbarians = names.filter(
      (n) => characterFor(n) === "Barbarian",
    ).length;
    expect(knights + barbarians).toBe(100);
    expect(knights).toBeGreaterThan(25);
    expect(barbarians).toBeGreaterThan(25);
  });
});

describe("Figure", () => {
  test("a crossing slide moves through its marked start before the landing", () => {
    const tile = { x: 0, y: 0 };
    const figure = new Figure(tile, new THREE.Object3D(), CLIPS);
    const crossing = { landing: { x: 1, y: 2 }, ms: 1200 };
    figure.update(1000);
    tile.x = 1;
    figure.update(1000, crossing);
    figure.update(1150, crossing);
    expect(figure.model.position).toMatchObject({ x: 0.5, z: 0 });
    figure.update(1300, crossing);
    expect(figure.model.position).toMatchObject({ x: 1, z: 0 });
    figure.update(1750, crossing);
    expect(figure.model.position).toMatchObject({ x: 1, z: 1 });
    tile.y = 2;
    figure.update(2200);
    expect(figure.model.position).toMatchObject({ x: 1, z: 2 });
  });

  it("stands on its tile playing Idle_A", () => {
    const figure = figureAt({ x: 3, y: 4 });
    figure.update(16);
    expect(figure.model.position.x).toBe(3);
    expect(figure.model.position.z).toBe(4);
    expect(clipState(figure, "Idle_A")).toMatchObject({
      running: true,
      weight: 1,
      speed: 1,
    });
  });

  it("is moving from the moment its tile changes until its slide and run hold end", () => {
    const tile = { x: 0, y: 0 };
    const figure = figureAt(tile);
    figure.update(0);
    expect(figure.moving).toBe(false);

    tile.x = 1;
    expect(figure.moving).toBe(true); // Before the next frame has seen it.
    figure.update(100);
    expect(figure.moving).toBe(true);
    figure.update(2000);
    expect(figure.moving).toBe(false);
  });

  it("a shot facing an enemy holds once a step that came in the same patch is over", () => {
    const tile = { x: 0, y: 0 };
    const figure = figureAt(tile);
    figure.update(0);
    // The step east and a shot at an enemy to the south arrive together, with no fight target left.
    tile.x = 1;
    figure.face({ x: 1, y: 5 });
    figure.once("Fishing_Cast");
    for (let now = 16; now <= 1000; now += 16) figure.update(now);
    expect(figure.model.rotation.y).toBeCloseTo(0, 2);
  });

  it("forgets a shot's facing at death, so the respawn faces where it walked last", () => {
    const tile = { x: 0, y: 0 };
    const figure = figureAt(tile);
    figure.update(0);
    tile.x = 1;
    for (let now = 16; now <= 1000; now += 16) figure.update(now);
    figure.face({ x: 1, y: 5 });
    figure.once("Fishing_Cast");
    figure.alreadyDown("Death_A");
    figure.respawn();
    figure.once("Fishing_Cast");
    for (let now = 1016; now <= 2000; now += 16) figure.update(now);
    expect(figure.model.rotation.y).toBeCloseTo(Math.PI / 2, 2);
  });

  it("runs at 2x, crossfading over 0.12 s, when its tile changes", () => {
    const tile = { x: 0, y: 0 };
    const figure = figureAt(tile);
    figure.update(0);

    tile.x = 1;
    figure.update(0);
    figure.update(60);
    expect(clipState(figure, "Running_A").speed).toBe(2);
    expect(clipState(figure, "Running_A").weight).toBeCloseTo(0.5);
    expect(clipState(figure, "Idle_A").weight).toBeCloseTo(0.5);

    figure.update(120);
    expect(clipState(figure, "Running_A").weight).toBe(1);
    expect(clipState(figure, "Idle_A").weight).toBe(0);
  });

  it("slides to the new tile over 600 ms", () => {
    const tile = { x: 0, y: 0 };
    const figure = figureAt(tile);
    figure.update(0);

    tile.x = 1;
    figure.update(1000);
    figure.update(1300);
    expect(figure.model.position.x).toBeCloseTo(0.5);
    figure.update(1600);
    expect(figure.model.position.x).toBe(1);
  });

  it("keeps running between tiles of a walk, then returns to Idle_A", () => {
    const tile = { x: 0, y: 0 };
    const figure = figureAt(tile);
    figure.update(0);

    tile.x = 1;
    figure.update(0);
    // The next step's patch can land a little after the 600 ms slide ends.
    figure.update(620);
    expect(clipState(figure, "Running_A").weight).toBe(1);

    figure.update(800);
    figure.update(1000);
    expect(clipState(figure, "Idle_A").weight).toBe(1);
    expect(clipState(figure, "Running_A").running).toBe(false);
  });

  it.each([
    { to: { x: 1, y: 0 }, yaw: Math.PI / 2 },
    { to: { x: -1, y: 0 }, yaw: -Math.PI / 2 },
    { to: { x: 0, y: 1 }, yaw: 0 },
    { to: { x: 1, y: -1 }, yaw: (3 * Math.PI) / 4 },
  ])("turns to face its move to $to", ({ to, yaw }) => {
    const tile = { x: 0, y: 0 };
    const figure = figureAt(tile);
    figure.update(0);

    Object.assign(tile, to);
    for (let now = 0; now <= 600; now += 16) figure.update(now);
    expect(figure.model.rotation.y).toBeCloseTo(yaw);
  });
});

describe("Figure.onceWithin", () => {
  const started = (tile = { x: 0, y: 0 }, withinMs = 2400) => {
    const figure = figureAt(tile);
    figure.update(0);
    const ms = figure.onceWithin("PickUp", withinMs);
    figure.update(0);
    return { figure, ms };
  };

  it("plays at its own speed when it fits, and says how long it takes", () => {
    const { figure, ms } = started();
    expect(clipState(figure, "PickUp").speed).toBe(1);
    expect(ms).toBeCloseTo(PICK_UP_S * 1000);
  });

  it("speeds up to fit a shorter time: 1.08x at 4 ticks", () => {
    const { figure, ms } = started(undefined, 1200);
    expect(clipState(figure, "PickUp").speed).toBeCloseTo(1.08);
    expect(ms).toBeCloseTo(1200);
  });

  it("returns to Idle_A when it finishes, once", () => {
    const { figure } = started();
    figure.update(500);
    expect(clipState(figure, "PickUp").running).toBe(true);
    figure.update(1400);
    figure.update(1600);
    expect(clipState(figure, "Idle_A").weight).toBe(1);
    expect(clipState(figure, "PickUp").running).toBe(false);
  });

  it("isn't overridden by the slide of the step it arrived on ending", () => {
    const tile = { x: 0, y: 0 };
    const figure = figureAt(tile);
    figure.update(0);
    tile.x = 1;
    figure.onceWithin("PickUp", 2400);
    figure.update(0);
    expect(clipState(figure, "PickUp").running).toBe(true);
    figure.update(100);
    figure.update(700);
    expect(clipState(figure, "PickUp").weight).toBe(1);
    expect(clipState(figure, "Idle_A").weight).toBe(0);
  });

  it("is cut short by a new step", () => {
    const tile = { x: 0, y: 0 };
    const { figure } = started(tile);
    figure.update(500);
    tile.x = 1;
    figure.update(600);
    figure.update(800);
    expect(clipState(figure, "Running_A").weight).toBe(1);
    expect(clipState(figure, "PickUp").running).toBe(false);
  });
});

describe("a Spider's Figure", () => {
  it("idles on Spider_Idle and moves on Spider_Walk looped at 2.9x", () => {
    const tile = { x: 0, y: 0 };
    const figure = new Figure(tile, new THREE.Object3D(), CLIPS, SPIDER_GAIT);
    figure.update(16);
    expect(clipState(figure, "Spider_Idle").running).toBe(true);

    tile.x = 1;
    figure.update(16);
    expect(clipState(figure, "Spider_Walk").running).toBe(true);
    expect(clipState(figure, "Spider_Walk").speed).toBe(2.9);

    figure.update(1000);
    figure.update(1200);
    expect(clipState(figure, "Spider_Idle").weight).toBe(1);
  });
});

describe("fight clips", () => {
  const FIGHT_CLIPS = new Map(
    [
      "Idle_A",
      "Running_A",
      "Melee_Unarmed_Idle",
      "Melee_Unarmed_Attack_Punch_A",
      "Spider_Idle",
      "Spider_Walk",
      "Spider_Death",
      "Death_A",
      "Spawn_Ground",
    ].map((name) => [name, new THREE.AnimationClip(name, 1, [])]),
  );
  const weight = (figure: Figure, name: string) =>
    figure.mixer.clipAction(FIGHT_CLIPS.get(name)!).getEffectiveWeight();
  const PUNCH = "Melee_Unarmed_Attack_Punch_A";

  const fighter = (tile = { x: 0, y: 0 }) => {
    const figure = new Figure(tile, new THREE.Object3D(), FIGHT_CLIPS);
    figure.update(1000);
    return figure;
  };

  test("stands in the fight stance while it has a target, and idles after", () => {
    const figure = fighter();
    figure.fightTile = { x: 1, y: 0 };
    figure.update(1000);
    figure.update(1200);
    expect(weight(figure, "Melee_Unarmed_Idle")).toBe(1);
    figure.fightTile = undefined;
    figure.update(1200);
    figure.update(1400);
    expect(weight(figure, "Idle_A")).toBe(1);
  });

  test("faces its target between moves", () => {
    const figure = fighter();
    figure.fightTile = { x: 1, y: 0 };
    for (let now = 1000; now <= 1600; now += 16) figure.update(now);
    expect(figure.model.rotation.y).toBeCloseTo(Math.PI / 2);
  });

  test("a one-shot plays once, then fades back to what it should be doing", () => {
    const figure = fighter();
    figure.once(PUNCH);
    expect(figure.playingOnce).toBe(true);
    figure.update(1200);
    figure.update(1400);
    expect(weight(figure, PUNCH)).toBe(1);
    figure.update(2000); // The 1 s clip is over.
    expect(figure.playingOnce).toBe(false);
    figure.update(2200);
    expect(weight(figure, "Idle_A")).toBe(1);
  });

  test("a stance change waits for the one-shot to end", () => {
    const figure = fighter();
    figure.once(PUNCH);
    figure.fightTile = { x: 1, y: 0 };
    figure.update(1200);
    figure.update(1400);
    expect(weight(figure, PUNCH)).toBe(1);
    figure.update(2100);
    figure.update(2300);
    expect(weight(figure, "Melee_Unarmed_Idle")).toBe(1);
  });

  test("arriving and swinging at the same moment keeps the swing", () => {
    const tile = { x: 0, y: 0 };
    const figure = fighter(tile);
    figure.once(PUNCH);
    tile.x = 1;
    figure.update(1016);
    expect(figure.playingOnce).toBe(true);
  });

  test("walking off later cuts the swing short", () => {
    const tile = { x: 0, y: 0 };
    const figure = fighter(tile);
    figure.once(PUNCH);
    figure.update(1300);
    tile.x = 1;
    figure.update(1316);
    expect(figure.playingOnce).toBe(false);
    figure.update(1500);
    expect(weight(figure, "Running_A")).toBe(1);
  });

  describe("a Spider's death", () => {
    const dying = (tile = { x: 2, y: 3 }) => {
      const model = new THREE.Object3D();
      model.scale.setScalar(0.5);
      const figure = new Figure(tile, model, FIGHT_CLIPS, SPIDER_GAIT);
      figure.update(1000);
      figure.dieAndSink("Spider_Death");
      return figure;
    };

    test("holds the clip, then sinks, then disappears", () => {
      const figure = dying();
      figure.update(1500);
      expect(figure.model.position.y).toBe(0);
      figure.update(2000); // The 1 s clip is over, and it starts to sink.
      expect(figure.model.position.y).toBeCloseTo(-0.25);
      expect(figure.model.visible).toBe(true);
      expect(weight(figure, "Spider_Death")).toBe(1);
      figure.update(4100);
      expect(figure.model.visible).toBe(false);
    });

    test("it comes back on its tile, not sliding, and scales up to full size", () => {
      const tile = { x: 2, y: 3 };
      const figure = dying(tile);
      figure.update(2000);
      figure.update(5000);
      Object.assign(tile, { x: 7, y: 8 });
      figure.reappear();
      expect(figure.model.visible).toBe(true);
      figure.update(5016);
      expect(figure.model.position.x).toBe(7);
      expect(figure.model.position.y).toBe(0);
      expect(figure.model.scale.x).toBeLessThan(0.1);
      figure.update(5600);
      expect(figure.model.scale.x).toBe(0.5);
      expect(weight(figure, "Spider_Idle")).toBe(1);
    });
  });

  test("a player's death holds, then the respawn jumps to the new tile and plays through to idle", () => {
    const tile = { x: 2, y: 3 };
    const figure = fighter(tile);
    figure.once("Death_A", 1, true);
    figure.update(1500);
    figure.update(2500); // The 1 s clip is over; it holds, without sinking.
    expect(weight(figure, "Death_A")).toBe(1);
    expect(figure.model.visible).toBe(true);

    Object.assign(tile, { x: 7, y: 8 });
    figure.update(2600); // A frame can land between the patch and the event.
    figure.respawn();
    figure.update(2700);
    expect(figure.model.position.x).toBe(7);
    expect(figure.model.position.z).toBe(8);
    expect(weight(figure, "Spawn_Ground")).toBeGreaterThan(0);
    figure.update(3800); // The 1 s clip is over.
    figure.update(4000);
    expect(weight(figure, "Idle_A")).toBe(1);
  });

  test("a nudge shoves it away from the attacker, and fades", () => {
    const figure = new Figure(
      { x: 2, y: 0 },
      new THREE.Object3D(),
      FIGHT_CLIPS,
      SPIDER_GAIT,
    );
    figure.update(1000);
    figure.nudgeFrom({ x: 1, y: 0 });
    figure.update(1010);
    expect(figure.model.position.x).toBeGreaterThan(2.1);
    figure.update(1500);
    figure.update(2000);
    expect(figure.model.position.x).toBe(2);
  });

  test("a flash turns its materials red, then back", () => {
    vi.useFakeTimers();
    const material = new THREE.MeshStandardMaterial();
    const figure = new Figure(
      { x: 0, y: 0 },
      new THREE.Mesh(new THREE.BoxGeometry(), material),
      FIGHT_CLIPS,
      SPIDER_GAIT,
    );
    figure.flash();
    expect(material.emissive.r).toBeGreaterThan(0.3);
    vi.advanceTimersByTime(200);
    expect(material.emissive.r).toBe(0);
    vi.useRealTimers();
  });
});

/** A stand-in model 2 wide, 1 tall and 1 deep, with both hand slots, a clip named for its file, and the idle clips a Figure starts on. */
async function fakeModel(path: string) {
  const scene = new THREE.Group();
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1)));
  const hand = new THREE.Object3D();
  hand.name = "handslotr";
  const shieldHand = new THREE.Object3D();
  shieldHand.name = "handslotl";
  scene.add(hand, shieldHand);
  scene.name = path;
  return {
    scene,
    animations: [
      `${path} clip`,
      "Idle",
      "idle",
      "Spider_Idle",
      "Slime_Idle",
      "Idle_A",
      "Idle_B",
      "Idle_Loop",
      "AnimalArmature|Idle",
    ].map((name) => new THREE.AnimationClip(name, 1, [])),
  } as unknown as GLTF;
}

describe("loadEnemies", () => {
  const tile = { x: 0, y: 0 };
  const sizeOf = (model: THREE.Object3D) => {
    model.position.x = model.position.z = 0;
    return new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  };

  it("names a committed model for every kind, and its held weapon", () => {
    for (const { file, held } of Object.values(ENEMY_LOOKS)) {
      expect(existsSync(`client/public/models/${file}`)).toBe(true);
      for (const { file } of held ?? [])
        expect(existsSync(`client/public/models/${file}`)).toBe(true);
    }
  });

  it.each([
    ["fenwing", "Fenwing"],
    ["gorger", "Gorger"],
    ["briarwolf", "Briarwolf"],
  ] as const)(
    "gives %s a named look with five clips in its own model",
    (kind, name) => {
      const look = ENEMY_LOOKS[kind];
      expect(look.name).toBe(name);
      expect(look.clips).toBe("own");
      const clips = clipsOf(look.file.replace(/\.glb$/, ""));
      const used = [
        look.gait?.idle,
        look.gait?.move,
        look.swing("0", 0).clip,
        look.hit,
        look.death,
      ];
      expect(new Set(used).size).toBe(5);
      for (const clip of used) expect(clips).toContain(clip);
    },
  );

  it("names the Cairn warden and gives it all five combat and movement clips", () => {
    const look = ENEMY_LOOKS.cairnWarden;
    expect(look.name).toBe("Cairn warden");
    expect(look.file).toBe("CairnWarden.glb");
    const clips = [
      ...clipsOf("Rig_Medium_MovementBasic"),
      ...clipsOf("Rig_Medium_General"),
      ...clipsOf("Rig_Medium_CombatMelee"),
    ];
    for (const clip of [
      look.gait?.idle,
      look.gait?.move,
      look.swing("0", 0).clip,
      look.hit,
      look.death,
    ])
      expect(clips).toContain(clip);
  });

  it("sizes each kind by its row: its wide side across the tile, or the Skeleton by height", async () => {
    const newEnemy = await loadEnemies(fakeModel);
    for (const [kind, { fit }] of Object.entries(ENEMY_LOOKS)) {
      const size = sizeOf(newEnemy[kind as keyof typeof newEnemy](tile).model);
      if ("height" in fit) expect(size.y).toBeCloseTo(fit.height);
      else expect(Math.max(size.x, size.z)).toBeCloseTo(fit.width);
    }
  });

  it("gives each kind its clips: its own, or the players' packs", async () => {
    const newEnemy = await loadEnemies(fakeModel);
    const clipsOf = (figure: Figure) => [...figure["clips"].keys()];
    expect(clipsOf(newEnemy.spider(tile))).toContain("Spider.glb clip");
    expect(clipsOf(newEnemy.tarnOx(tile))).toContain("TarnOx.glb clip");
    expect(clipsOf(newEnemy.bristleback(tile))).toContain(
      "Bristleback.glb clip",
    );
    expect(clipsOf(newEnemy.skeleton(tile))).toContain(
      "Rig_Medium_General.glb clip",
    );
  });

  it("puts the Skeleton's blade in its hand and keeps it armed, and no one else's", async () => {
    const newEnemy = await loadEnemies(fakeModel);
    const skeleton = newEnemy.skeleton(tile);
    expect(skeleton.model.getObjectByName("Skeleton_Blade.gltf")).toBeDefined();
    expect(skeleton.alwaysArmed).toBe(true);
    expect(newEnemy.spider(tile).alwaysArmed).toBeFalsy();
  });

  it("puts the Cairn warden's axe and shield in opposite hands", async () => {
    const warden = (await loadEnemies(fakeModel)).cairnWarden(tile);
    expect(
      warden.model.getObjectByName("Skeleton_Axe.gltf")?.parent?.name,
    ).toBe("handslotr");
    expect(
      warden.model.getObjectByName("Skeleton_Shield_Large_A.gltf")?.parent
        ?.name,
    ).toBe("handslotl");
    expect(warden.alwaysArmed).toBe(true);
  });

  it("gives both outlaws a private dark atlas while preserving the Rogue atlas and blade", async () => {
    const atlas = new THREE.Texture({ width: 1024, height: 1024 });
    atlas.flipY = false;
    atlas.colorSpace = THREE.SRGBColorSpace;
    const shared = new THREE.MeshStandardMaterial({ map: atlas });
    const load = async (path: string) => {
      const model = await fakeModel(path);
      if (path === "Rogue_Hooded.glb" || path === "sword_A.gltf") {
        (model.scene.children[0] as THREE.Mesh).material = shared;
      }
      return model;
    };
    const context = {
      drawImage: vi.fn(),
      getImageData: vi.fn(() => ({
        data: new Uint8ClampedArray([0, 160, 80, 255, 0, 120, 100, 255]),
      })),
      putImageData: vi.fn(),
    };
    vi.stubGlobal("document", {
      createElement: () => ({ getContext: () => context }),
    });
    try {
      const newEnemy = await loadEnemies(load);
      const outlaw = newEnemy.outlaw(tile);
      const archer = newEnemy.outlawArcher(tile);
      const body = (figure: Figure) =>
        (figure.model.children[0] as THREE.Mesh)
          .material as THREE.MeshStandardMaterial;
      for (const figure of [outlaw, archer]) {
        expect(body(figure).map).toBeInstanceOf(THREE.CanvasTexture);
        expect(body(figure).map).toMatchObject({
          flipY: false,
          colorSpace: THREE.SRGBColorSpace,
        });
      }
      expect(context.getImageData.mock.calls).toEqual([
        [0, 256, 256, 256],
        [0, 256, 256, 256],
      ]);
      expect(context.putImageData.mock.calls).toEqual([
        [
          { data: new Uint8ClampedArray([46, 46, 46, 255, 35, 35, 35, 255]) },
          0,
          256,
        ],
        [
          { data: new Uint8ClampedArray([46, 46, 46, 255, 35, 35, 35, 255]) },
          0,
          256,
        ],
      ]);
      expect(body(newEnemy.outlaw(tile)).map).toBe(body(outlaw).map);
      expect(body(newEnemy.outlaw(tile))).not.toBe(body(outlaw));
      const blade = outlaw.model.getObjectByName("sword_A.gltf")!;
      expect((blade.children[0] as THREE.Mesh).material).toMatchObject({
        map: atlas,
      });
      expect(shared.map).toBe(atlas);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("the owner's Meshy villagers", () => {
  it.each([
    ["Odo", "Idle_Loop"],
    ["Aldous", "Idle_Loop"],
    ["Marta", "Idle_02"],
    ["Tamsin", "Idle_02"],
  ])("%s.glb carries the clip it idles on", (file, idle) => {
    expect(clipsOf(file)).toContain(idle);
  });
});

describe("the Meshy creatures, rigged on the Bull's skeleton", () => {
  it.each(["Bristleback", "Cinderhorn"])(
    "%s.glb carries the clips its look plays",
    (file) => {
      expect(clipsOf(file)).toEqual(
        expect.arrayContaining(["Idle", "Walk", "Death", "Idle_HitReact1"]),
      );
    },
  );
});

describe("Imp.glb", () => {
  it("carries the Universal Animation Library clips its look plays", async () => {
    expect(clipsOf("Imp").sort()).toEqual([
      "Death01",
      "Hit_Chest",
      "Idle_Loop",
      "Jog_Fwd_Loop",
      "Punch_Jab",
    ]);
  });
});

describe("Spider.glb", () => {
  const load = async () => {
    const { buffer } = readFileSync("client/public/models/Spider.glb");
    return new GLTFLoader().parseAsync(buffer as ArrayBuffer, "");
  };

  it("has the clips the spec names, and opaque materials", async () => {
    const { scene, animations } = await load();
    expect(animations.map((clip) => clip.name)).toEqual(
      expect.arrayContaining([
        "Spider_Idle",
        "Spider_Walk",
        "Spider_Attack",
        "Spider_Death",
      ]),
    );
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      for (const material of [o.material].flat()) {
        expect(material.opacity).toBe(1);
        expect(material.transparent).toBe(false);
      }
    });
  });

  it("fits to about 1.1 units wide, standing on the ground", async () => {
    const { scene } = await load();
    const newEnemy = await loadEnemies(async (path) =>
      path === "Spider.glb" ? load() : fakeModel(path),
    );
    scene.position.set(0, 0, 0);
    const box = new THREE.Box3().setFromObject(
      newEnemy.spider({ x: 0, y: 0 }).model,
    );
    const size = box.getSize(new THREE.Vector3());
    expect(Math.max(size.x, size.z)).toBeCloseTo(1.1);
    expect(box.min.y).toBeCloseTo(0);
  });
});

describe("working at a station", () => {
  const worker = (tile = { x: 1, y: 1 }) => {
    const hammer = new THREE.Object3D();
    hammer.name = "hammer in hand";
    const model = new THREE.Object3D().add(hammer);
    return { hammer, figure: new Figure(tile, model, CLIPS) };
  };
  const WORK_CLIPS = ["Hammering", "Working_A"];
  WORK_CLIPS.forEach((name) =>
    CLIPS.set(name, new THREE.AnimationClip(name, 2, [])),
  );

  test("faces the station between moves", () => {
    const { figure } = worker();
    figure.work = { tile: { x: 2, y: 1 }, hammer: false };
    for (let now = 1000; now <= 1600; now += 16) figure.update(now);
    expect(figure.model.rotation.y).toBeCloseTo(Math.PI / 2);
  });

  test("the hammer shows while Hammering plays, even once the action has ended", () => {
    const { figure, hammer } = worker();
    figure.update(1000);
    expect(hammer.visible).toBe(false);
    figure.onceWithin("Hammering", 3600);
    figure.update(1010);
    expect(hammer.visible).toBe(true);
    figure.update(3500);
    figure.update(3510);
    expect(hammer.visible).toBe(false);
  });

  test("the hammer stays out between items at the anvil, but not on the walk there", () => {
    const tile = { x: 1, y: 1 };
    const { figure, hammer } = worker(tile);
    figure.work = { tile: { x: 3, y: 1 }, hammer: true };
    tile.x = 2;
    figure.update(1000);
    expect(hammer.visible).toBe(false);
    figure.update(2000);
    expect(hammer.visible).toBe(true);
    figure.work = undefined;
    figure.update(2010);
    expect(hammer.visible).toBe(false);
  });

  test("the furnace keeps hands empty", () => {
    const { figure, hammer } = worker();
    figure.work = { tile: { x: 2, y: 1 }, hammer: false };
    figure.onceWithin("Working_A", 1800);
    figure.update(1000);
    expect(hammer.visible).toBe(false);
  });

  test("a figure's own model of a hammer isn't the one that hides", () => {
    const ownHammer = new THREE.Object3D();
    ownHammer.name = "hammer";
    const figure = new Figure(
      { x: 1, y: 1 },
      new THREE.Object3D().add(ownHammer),
      CLIPS,
    );
    figure.update(1000);
    expect(ownHammer.visible).toBe(true);
  });

  test("the committed clip pack has both clips", () => {
    const glb = readFileSync("client/public/models/Rig_Medium_Tools.glb");
    for (const name of WORK_CLIPS)
      expect(glb.toString("latin1")).toContain(`"name":"${name}"`);
  });
});

describe("the pickaxe in hand", () => {
  const miner = (tile = { x: 1, y: 1 }) => {
    const pickaxe = new THREE.Object3D();
    pickaxe.name = "pickaxe in hand";
    const model = new THREE.Object3D().add(pickaxe);
    return { pickaxe, figure: new Figure(tile, model, CLIPS) };
  };

  test("shows only while Pickaxing plays, even once the action has ended", () => {
    const { figure, pickaxe } = miner();
    figure.update(1000);
    expect(pickaxe.visible).toBe(false);
    figure.onceWithin("Pickaxing", 2400);
    figure.update(1010);
    expect(pickaxe.visible).toBe(true);
    figure.update(3500);
    figure.update(3510);
    expect(pickaxe.visible).toBe(false);
  });

  test("stays out between attempts on the mining action, but not on the walk there", () => {
    const tile = { x: 1, y: 1 };
    const { figure, pickaxe } = miner(tile);
    figure.action = "mining";
    tile.x = 2;
    figure.update(1000);
    expect(pickaxe.visible).toBe(false);
    figure.update(2000);
    expect(pickaxe.visible).toBe(true);
    figure.action = "";
    figure.update(2010);
    expect(pickaxe.visible).toBe(false);
  });

  test("another clip puts it away", () => {
    const { figure, pickaxe } = miner();
    figure.onceWithin("Pickaxing", 2400);
    figure.update(1000);
    figure.once("PickUp");
    figure.update(1010);
    expect(pickaxe.visible).toBe(false);
  });

  test("a figure with no pickaxe is fine", () => {
    const figure = figureAt({ x: 1, y: 1 });
    figure.onceWithin("Pickaxing", 2400);
    expect(() => figure.update(1000)).not.toThrow();
  });

  test("the clip is sped up to fit one attempt", () => {
    expect(miner().figure.onceWithin("Pickaxing", 2400)).toBeCloseTo(2400);
  });

  test("the committed clip pack has Pickaxing", () => {
    const glb = readFileSync("client/public/models/Rig_Medium_Tools.glb");
    expect(glb.toString("latin1")).toContain('"name":"Pickaxing"');
  });
});

describe("the axe in hand", () => {
  test("stays out on the woodcutting action only, and the pickaxe stays away", () => {
    const axe = new THREE.Object3D();
    axe.name = "axe in hand";
    const pickaxe = new THREE.Object3D();
    pickaxe.name = "pickaxe in hand";
    const figure = new Figure(
      { x: 1, y: 1 },
      new THREE.Object3D().add(axe, pickaxe),
      CLIPS,
    );
    figure.action = "woodcutting";
    figure.update(1000);
    expect([axe.visible, pickaxe.visible]).toEqual([true, false]);
    figure.action = "mining";
    figure.update(1010);
    expect([axe.visible, pickaxe.visible]).toEqual([false, true]);
  });

  test("a villager's own axe isn't the one that hides", () => {
    const ownAxe = new THREE.Object3D();
    ownAxe.name = "axe";
    const figure = new Figure(
      { x: 1, y: 1 },
      new THREE.Object3D().add(ownAxe),
      CLIPS,
    );
    figure.update(1000);
    expect(ownAxe.visible).toBe(true);
  });

  test("the committed clip pack has Chopping", () => {
    const glb = readFileSync("client/public/models/Rig_Medium_Tools.glb");
    expect(glb.toString("latin1")).toContain('"name":"Chopping"');
  });
});

describe("swingFor", () => {
  const ARMED = {
    Melee_1H_Attack_Chop: 580,
    Melee_1H_Attack_Slice_Diagonal: 420,
    Melee_1H_Attack_Stab: 380,
  };

  test("a sword picks one of the three armed clips, with that clip's contact", () => {
    for (let tick = 0; tick < 50; tick++) {
      const { clip, contactMs } = swingFor("copperSword", "a", tick);
      expect(ARMED[clip as keyof typeof ARMED]).toBe(contactMs);
    }
  });

  test("the same swinger on the same tick gets the same clip", () => {
    expect(swingFor("ironSword", "someId", 408)).toEqual(
      swingFor("ironSword", "someId", 408),
    );
  });

  test("a bow shoots with the cast clip, its blow landing once the arrow has flown", () => {
    expect(swingFor("birchBow", "a", 8)).toEqual({
      clip: "Fishing_Cast",
      contactMs: 1000,
    });
    expect(swingFor("charwoodBow", "b", 9)).toEqual(
      swingFor("birchBow", "a", 8),
    );
  });

  test("a staff casts with its own clip, its blow landing at the enemy as a shot's does", () => {
    const cast = swingFor("birchStaff", "a", 8);
    expect(cast).toEqual({ clip: "Use_Item", contactMs: 700 });
    expect(swingFor("charwoodStaff", "b", 9)).toEqual(cast);
    expect(cast.clip).not.toBe(swingFor("birchBow", "a", 8).clip);
    expect(clipsOf("Adventurer")).toContain(cast.clip);
  });

  test("the adventurer every player wears has the bow shot's clip among its animations", () => {
    expect(clipsOf("Adventurer")).toContain(swingFor("birchBow", "a", 8).clip);
  });

  test("no sword punches at 550 ms", () => {
    expect(swingFor("", "a", 8)).toEqual({
      clip: "Melee_Unarmed_Attack_Punch_A",
      contactMs: 550,
    });
  });

  test("one fighter's swings, 8 ticks apart, mix all three clips about evenly", () => {
    for (const id of ["a", "Xk3_pQ9zT", "lZ0mNv-w2"]) {
      const counts = new Map<string, number>();
      for (let swing = 0; swing < 300; swing++) {
        const { clip } = swingFor("copperSword", id, 1000 + swing * 8);
        counts.set(clip, (counts.get(clip) ?? 0) + 1);
      }
      expect(counts.size).toBe(3);
      for (const count of counts.values()) expect(count).toBeGreaterThan(60);
    }
  });
});

describe("gear in hand", () => {
  const GEAR_CLIPS = new Map(
    [
      "Idle_A",
      "Running_A",
      "Melee_Unarmed_Idle",
      "Melee_Blocking",
      "Melee_Unarmed_Attack_Punch_A",
      "Melee_1H_Attack_Chop",
      "Melee_Block_Hit",
      "Fishing_Cast",
      "Pickaxing",
      "Hammering",
      "Death_A",
    ].map((name) => [name, new THREE.AnimationClip(name, 1, [])]),
  );
  const named = (name: string) => {
    const object = new THREE.Object3D();
    object.name = name;
    object.visible = false;
    return object;
  };
  const wearer = (tile = { x: 0, y: 0 }) => {
    const sword = named("copperSword");
    const otherSword = named("ironSword");
    const shield = named("copperShield");
    const pickaxe = named("pickaxe in hand");
    const hammer = named("hammer in hand");
    const model = new THREE.Object3D().add(
      sword,
      otherSword,
      shield,
      pickaxe,
      hammer,
    );
    const figure = new Figure(tile, model, GEAR_CLIPS);
    figure.update(1000);
    return { figure, sword, otherSword, shield, pickaxe };
  };
  // An action never played still reports a weight of 1, so check it's running too.
  const weight = (figure: Figure, name: string) => {
    const action = figure.mixer.clipAction(GEAR_CLIPS.get(name)!);
    return action.isRunning() ? action.getEffectiveWeight() : 0;
  };
  const FOE = { x: 1, y: 0 };

  test("nothing shows out of a fight, worn or not", () => {
    const { figure, sword, shield } = wearer();
    figure.weapon = "copperSword";
    figure.shield = "copperShield";
    figure.update(1016);
    expect(sword.visible).toBe(false);
    expect(shield.visible).toBe(false);
  });

  test("in a fight only what's worn shows", () => {
    const { figure, sword, otherSword, shield } = wearer();
    figure.weapon = "copperSword";
    figure.fightTile = FOE;
    figure.update(1016);
    expect(sword.visible).toBe(true);
    expect(otherSword.visible).toBe(false);
    expect(shield.visible).toBe(false);
  });

  test("taking it off mid-fight puts it away", () => {
    const { figure, sword } = wearer();
    figure.weapon = "copperSword";
    figure.fightTile = FOE;
    figure.update(1016);
    figure.weapon = "";
    figure.update(1032);
    expect(sword.visible).toBe(false);
  });

  test("a walk to the fight looks like any walk, until the swing on arrival", () => {
    const tile = { x: 0, y: 0 };
    const { figure, sword } = wearer(tile);
    figure.weapon = "copperSword";
    figure.fightTile = FOE;
    tile.x = -1;
    figure.update(1100);
    expect(sword.visible).toBe(false);
    figure.once("Melee_1H_Attack_Chop");
    figure.update(1116);
    expect(sword.visible).toBe(true);
  });

  test("the killing swing stays in hand once the fight has ended", () => {
    const { figure, sword } = wearer();
    figure.weapon = "copperSword";
    figure.once("Melee_1H_Attack_Chop");
    figure.update(1016);
    expect(sword.visible).toBe(true);
    figure.update(2100);
    figure.update(2116);
    expect(sword.visible).toBe(false);
  });

  test("a killing bow shot keeps a worn shield up, as a killing swing does", () => {
    const { figure, shield } = wearer();
    figure.weapon = "birchBow";
    figure.shield = "copperShield";
    figure.face(FOE);
    figure.once(swingFor("birchBow", "a", 8).clip);
    figure.update(1016);
    expect(shield.visible).toBe(true);
  });

  test("a fishing cast, the bow shot's clip, shows nothing worn", () => {
    const { figure, shield } = wearer();
    figure.shield = "copperShield";
    figure.once("Fishing_Cast");
    figure.update(1016);
    expect(shield.visible).toBe(false);
  });

  test("a punch with a shield worn keeps the shield up after the kill", () => {
    const { figure, shield } = wearer();
    figure.shield = "copperShield";
    figure.once("Melee_Unarmed_Attack_Punch_A");
    figure.update(1016);
    expect(shield.visible).toBe(true);
  });

  test("a block shows the shield, even with no fight going on", () => {
    const { figure, shield } = wearer();
    figure.shield = "copperShield";
    figure.once("Melee_Block_Hit");
    figure.update(1016);
    expect(shield.visible).toBe(true);
  });

  test("a tool in hand beats gear, even as a fight starts", () => {
    const { figure, sword, pickaxe } = wearer();
    figure.weapon = "copperSword";
    figure.fightTile = FOE;
    figure.onceWithin("Pickaxing", 2400);
    figure.update(1016);
    expect(pickaxe.visible).toBe(true);
    expect(sword.visible).toBe(false);
  });

  test("death puts gear away", () => {
    const { figure, sword } = wearer();
    figure.weapon = "copperSword";
    figure.fightTile = FOE;
    figure.update(1016);
    figure.once("Death_A", 1, true);
    figure.update(1032);
    expect(sword.visible).toBe(false);
  });

  test.each([
    ["a sword", { weapon: "copperSword" }],
    ["a shield", { shield: "copperShield" }],
    ["both", { weapon: "copperSword", shield: "copperShield" }],
  ])("holding %s stands in Melee_Blocking", (_, worn) => {
    const { figure } = wearer();
    Object.assign(figure, worn);
    figure.fightTile = FOE;
    figure.update(1016);
    figure.update(1300);
    expect(weight(figure, "Melee_Blocking")).toBe(1);
  });

  test("holding nothing stands in Melee_Unarmed_Idle, and a swap mid-fight changes stance", () => {
    const { figure } = wearer();
    figure.fightTile = FOE;
    figure.update(1016);
    figure.update(1300);
    expect(weight(figure, "Melee_Unarmed_Idle")).toBe(1);
    figure.shield = "copperShield";
    figure.update(1316);
    figure.update(1600);
    expect(weight(figure, "Melee_Blocking")).toBe(1);
  });

  test("worn gear changes nothing when idle", () => {
    const { figure } = wearer();
    figure.weapon = "copperSword";
    figure.update(1016);
    figure.update(1300);
    expect(weight(figure, "Idle_A")).toBe(1);
  });

  test("the committed clip packs have every swing, stance and block", () => {
    const glb = readFileSync("client/public/models/Rig_Medium_CombatMelee.glb");
    for (const name of [
      "Melee_1H_Attack_Chop",
      "Melee_1H_Attack_Slice_Diagonal",
      "Melee_1H_Attack_Stab",
      "Melee_Blocking",
      "Melee_Block_Hit",
    ])
      expect(glb.toString("latin1")).toContain(`"name":"${name}"`);
  });
});

describe("paintGear", () => {
  const painted = (look: { tint: number; glow?: number }) => {
    const material = new THREE.MeshStandardMaterial({
      map: new THREE.Texture(),
    });
    const grey = new THREE.Texture();
    paintGear(
      new THREE.Group().add(new THREE.Mesh(undefined, material)),
      look,
      grey,
    );
    return { material, grey };
  };

  test("tints over the grey atlas", () => {
    const { material, grey } = painted({ tint: 0xf0935a });
    expect(material.map).toBe(grey);
    expect(material.color.getHex()).toBe(0xf0935a);
    expect(material.emissive.getHex()).toBe(0);
  });

  test("Emberite glows at 0.15", () => {
    const { material } = painted({ tint: 0x7a2a22, glow: 0xff4a10 });
    expect(material.emissive.getHex()).toBe(0xff4a10);
    expect(material.emissiveIntensity).toBe(0.15);
  });
});

describe("the Skeleton", () => {
  /** The joint names in a GLB. */
  const jointsOf = (file: string) => {
    const { nodes, skins } = glbJson(file);
    return skins[0].joints.map((i: number) => nodes[i].name).sort();
  };
  const STANCE_CLIPS = new Map(
    ["Idle_A", "Running_A", "Melee_Blocking", "Melee_1H_Attack_Chop"].map(
      (name) => [name, new THREE.AnimationClip(name, 1, [])],
    ),
  );

  it("is on the players' rig, with a right hand for the blade", () => {
    const joints = jointsOf("Skeleton_Warrior");
    expect(joints).toContain("handslot.r");
    expect(joints).toEqual(jointsOf("Knight"));
  });

  it("holds its blade in a stance, walking and swinging, as it isn't worn gear", () => {
    const blade = new THREE.Object3D();
    blade.name = "Skeleton_Blade";
    const tile = { x: 1, y: 1 };
    const figure = new Figure(
      tile,
      new THREE.Object3D().add(blade),
      STANCE_CLIPS,
    );
    figure.alwaysArmed = true;
    figure.update(1000);
    expect(blade.visible).toBe(true);
    figure.fightTile = { x: 2, y: 1 };
    figure.update(2000);
    const stance = figure.mixer.clipAction(STANCE_CLIPS.get("Melee_Blocking")!);
    expect(stance.isRunning()).toBe(true);
    figure.once("Melee_1H_Attack_Chop");
    figure.update(2100);
    expect(blade.visible).toBe(true);
    Object.assign(tile, { x: 2 });
    figure.update(2200);
    expect(blade.visible).toBe(true);
  });

  it("comes back visible from a respawn, having sunk out of sight", () => {
    const figure = new Figure(
      { x: 1, y: 1 },
      new THREE.Object3D(),
      new Map([
        ...STANCE_CLIPS,
        ["Death_A", new THREE.AnimationClip("Death_A", 1, [])],
        ["Spawn_Ground", new THREE.AnimationClip("Spawn_Ground", 1, [])],
      ]),
    );
    figure.alreadyGone("Death_A");
    expect(figure.model.visible).toBe(false);
    figure.respawn();
    expect(figure.model.visible).toBe(true);
    expect(figure.downed).toBe(false);
  });

  it("has its blade's files and its licence committed", () => {
    const gltf = JSON.parse(
      readFileSync("client/public/models/Skeleton_Blade.gltf", "utf8"),
    );
    expect(gltf.nodes[0].name).toBe("Skeleton_Blade");
    for (const { uri } of [...gltf.buffers, ...gltf.images])
      expect(existsSync(`client/public/models/${uri}`)).toBe(true);
    expect(
      readFileSync("client/public/models/LICENSE-KayKit-Skeletons.txt", "utf8"),
    ).toContain("Creative Commons Zero");
  });
});

test("every tier's model and its licence are committed", () => {
  for (const file of [
    "sword_A",
    "sword_B",
    "sword_C",
    "shield_A",
    "shield_B",
    "shield_C",
  ]) {
    const gltf = JSON.parse(
      readFileSync(`client/public/models/${file}.gltf`, "utf8"),
    );
    expect(existsSync(`client/public/models/${gltf.buffers[0].uri}`)).toBe(
      true,
    );
    expect(gltf.images[0].uri).toBe("weapons_bits_texture.png");
  }
  expect(existsSync("client/public/models/weapons_bits_texture.png")).toBe(
    true,
  );
  expect(
    readFileSync(
      "client/public/models/LICENSE-KayKit-Fantasy-Weapons-Bits.txt",
      "utf8",
    ),
  ).toContain("Creative Commons Zero");
});

describe("worn clothes", () => {
  const dressed = () => {
    const pieces = CLOTHES.map((name) =>
      Object.assign(new THREE.Object3D(), { name }),
    );
    const model = new THREE.Object3D().add(...pieces);
    return { pieces, figure: new Figure({ x: 1, y: 1 }, model, CLIPS) };
  };

  test("shows only the pieces worn, and hides one taken off", () => {
    const { figure, pieces } = dressed();
    figure.clothes = ["leafTunic", "burlapBoots"];
    figure.update(1000);
    expect(pieces.map((piece) => piece.visible)).toEqual([true, false, true]);
    figure.clothes = ["burlapBoots"];
    figure.update(1010);
    expect(pieces.map((piece) => piece.visible)).toEqual([false, false, true]);
  });

  test.each(CLOTHES)(
    "%s.glb is skinned to the Adventurer's own bones",
    (file) => {
      const jointNames = (json: {
        skins: { joints: number[] }[];
        nodes: { name: string }[];
      }) => json.skins[0]!.joints.map((joint) => json.nodes[joint]!.name);
      expect(jointNames(glbJson(file))).toEqual(
        jointNames(glbJson("Adventurer")),
      );
    },
  );
});
