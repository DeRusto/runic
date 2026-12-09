import {
  CROSS_INTENT,
  GATHER_MOUND_INTENT,
  NO_SPELL_LINE,
  OUT_OF_ARROWS_LINE,
  parseRegion,
  QUEST_OFFER_INTENT,
  TARGET_INTENT,
} from "@runic/shared";
import { expect, test, vi } from "vitest";
import { walkOnClick } from "./clicks.ts";
import type { WorldConnection } from "./players.ts";
import { renderer } from "./scene.ts";
import { addStations } from "./stations.ts";

// The real scene starts a WebGL renderer; the canvas only has to take click listeners.
vi.mock("./scene.ts", async () => {
  const THREE = await import("three");
  return {
    camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200),
    renderer: { domElement: new EventTarget() },
    scene: new THREE.Scene(),
  };
});
vi.mock("./bottomBar.ts", () => ({ printChatLine: vi.fn() }));
vi.mock("./playerMenu.ts", () => ({ playerMenuChoices: () => [] }));

const none = () => undefined;

test("a click on a fire lit on an obstacle's tile cooks there instead of crossing", () => {
  vi.stubGlobal("innerWidth", 800);
  vi.stubGlobal("innerHeight", 600);
  const send = vi.fn();
  const room = {
    send,
    sessionId: "me",
    state: { players: new Map([["me", { action: "" }]]) },
    onLeave: vi.fn(),
  } as unknown as WorldConnection;
  const openSmithingPanel = vi.fn();
  walkOnClick(
    room,
    [],
    none as never,
    none as never,
    none as never,
    (() => ({ x: 38, y: 45 })) as never,
    openSmithingPanel as never,
    none as never,
    none as never,
    none as never,
    none as never,
    (() => ({ obstacle: "balanceBeam", x: 36, y: 45 })) as never,
    none as never,
    vi.fn() as never,
    none as never,
    vi.fn(),
    none as never,
  );
  const click = Object.assign(new Event("click"), {
    clientX: 400,
    clientY: 300,
  });
  renderer.domElement.dispatchEvent(click);
  expect(openSmithingPanel).toHaveBeenCalledWith("fire", { x: 38, y: 45 });
  expect(send).not.toHaveBeenCalledWith(CROSS_INTENT, expect.anything());
});

test("a click on an enemy with a bow and no arrows says why and sends no attack", async () => {
  const { printChatLine } = await import("./bottomBar.ts");
  vi.stubGlobal("innerWidth", 800);
  vi.stubGlobal("innerHeight", 600);
  const send = vi.fn();
  const room = {
    send,
    sessionId: "me",
    state: {
      players: new Map([
        [
          "me",
          {
            action: "",
            skills: {},
            equipment: { weapon: "birchBow", ammo: "" },
          },
        ],
      ]),
    },
    onLeave: vi.fn(),
  } as unknown as WorldConnection;
  walkOnClick(
    room,
    [],
    (() => ({ id: "0", tile: { x: 5, y: 5 } })) as never,
    none as never,
    none as never,
    none as never,
    none as never,
    none as never,
    none as never,
    none as never,
    none as never,
    none as never,
    none as never,
    none as never,
    none as never,
    vi.fn(),
    none as never,
  );
  renderer.domElement.dispatchEvent(
    Object.assign(new Event("click"), { clientX: 400, clientY: 300 }),
  );
  expect(printChatLine).toHaveBeenCalledWith(OUT_OF_ARROWS_LINE);
  expect(send).not.toHaveBeenCalled();
});

test("a click on an enemy with a staff and no spell picked says why and sends no attack", async () => {
  const { printChatLine } = await import("./bottomBar.ts");
  vi.stubGlobal("innerWidth", 800);
  vi.stubGlobal("innerHeight", 600);
  const send = vi.fn();
  const room = {
    send,
    sessionId: "me",
    state: {
      players: new Map([
        [
          "me",
          {
            action: "",
            combatSpell: "",
            skills: {},
            equipment: { weapon: "birchStaff" },
          },
        ],
      ]),
    },
    onLeave: vi.fn(),
  } as unknown as WorldConnection;
  walkOnClick(
    room,
    [],
    (() => ({ id: "0", tile: { x: 5, y: 5 } })) as never,
    none as never,
    none as never,
    none as never,
    none as never,
    none as never,
    none as never,
    none as never,
    none as never,
    none as never,
    none as never,
    none as never,
    none as never,
    vi.fn(),
    none as never,
  );
  renderer.domElement.dispatchEvent(
    Object.assign(new Event("click"), { clientX: 400, clientY: 300 }),
  );
  expect(printChatLine).toHaveBeenCalledWith(NO_SPELL_LINE);
  expect(send).not.toHaveBeenCalled();
});

test("the Thornling's right-click menu names it and sends the selected attack", () => {
  vi.stubGlobal("innerWidth", 800);
  vi.stubGlobal("innerHeight", 600);
  const send = vi.fn();
  const openMenu = vi.fn();
  const room = {
    send,
    sessionId: "me",
    state: {
      players: new Map([["me", { action: "", skills: {}, equipment: {} }]]),
    },
    onLeave: vi.fn(),
  } as unknown as WorldConnection;
  walkOnClick(
    room,
    [],
    () => ({ id: "0", name: "Thornling", tile: { x: 5, y: 5, state: "idle" } }),
    none,
    none,
    none,
    vi.fn(),
    none,
    none,
    none,
    none,
    none,
    none,
    vi.fn(),
    none,
    openMenu,
    none,
  );
  renderer.domElement.dispatchEvent(
    Object.assign(new Event("contextmenu"), { clientX: 400, clientY: 300 }),
  );
  expect(openMenu).toHaveBeenCalledWith(expect.anything(), [
    ["Attack Thornling", expect.any(Function)],
  ]);
  expect(send).not.toHaveBeenCalled();
  openMenu.mock.calls[0]![1][0][1]();
  expect(send).toHaveBeenCalledWith(TARGET_INTENT, "0");
});

test("clicking the Cairns shrine opens its menu and offers the quest bone at that tile", () => {
  vi.stubGlobal("innerWidth", 800);
  vi.stubGlobal("innerHeight", 600);
  const send = vi.fn();
  const openMenu = vi.fn();
  const player = {
    x: 1,
    y: 0,
    quests: ["cairnsOffering"],
    questStages: ["shrineOffering"],
    inventory: ["heavyBones"],
    inventoryCounts: [1],
  };
  const room = {
    send,
    sessionId: "me",
    state: { players: new Map([["me", player]]) },
    onLeave: vi.fn(),
  } as unknown as WorldConnection;
  const tiles = parseRegion("R.+");
  addStations(tiles, {});
  walkOnClick(
    room,
    tiles,
    none,
    none,
    () => "cairnsShrine",
    none,
    vi.fn(),
    none,
    none,
    none,
    none,
    none,
    none,
    vi.fn(),
    none,
    openMenu,
    none,
  );
  renderer.domElement.dispatchEvent(
    Object.assign(new Event("click"), { clientX: 400, clientY: 300 }),
  );
  const choices = openMenu.mock.calls[0]?.[1];
  expect(choices?.map(([label]: [string, () => void]) => label)).toEqual([
    "Pray",
    "Offer bones",
    "Offer heavy bone (quest)",
  ]);
  choices[2][1]();
  expect(send).toHaveBeenCalledWith(QUEST_OFFER_INTENT, { x: 2, y: 0 });
});

test("a click on a burial mound sends the gather intent while the quest asks, and says why when it doesn't", async () => {
  const { printChatLine } = await import("./bottomBar.ts");
  vi.stubGlobal("innerWidth", 800);
  vi.stubGlobal("innerHeight", 600);
  const send = vi.fn();
  const quest = (stage: string) => ({
    action: "",
    skills: {},
    quests: ["cairnsRestoration"],
    questStages: [stage],
    inventory: [""],
    inventoryCounts: [0],
  });
  const players = new Map([["me", quest("fragments")]]);
  const room = {
    send,
    sessionId: "me",
    state: { players },
    onLeave: vi.fn(),
  } as unknown as WorldConnection;
  const open = (event: Event) => renderer.domElement.dispatchEvent(event);
  walkOnClick(
    ...([
      room,
      [],
      ...Array(14).fill(none),
      () => ({ x: 72, y: 9 }),
    ] as unknown as Parameters<typeof walkOnClick>),
  );
  const click = () =>
    Object.assign(new Event("click"), { clientX: 400, clientY: 300 });
  open(click());
  expect(send).toHaveBeenCalledWith(GATHER_MOUND_INTENT, { x: 72, y: 9 });

  send.mockClear();
  players.set("me", quest("done"));
  open(click());
  expect(send).not.toHaveBeenCalled();
  expect(printChatLine).toHaveBeenCalledWith("The mound gives you nothing.");
});
