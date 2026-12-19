import {
  CHAT,
  CAST_INTENT,
  CLOSE_BANK_INTENT,
  CLOSE_STORE_INTENT,
  DEPOSIT_INTENT,
  EVENTS,
  xpForLevel,
  type WorldEvent,
  BURY_INTENT,
  DROP_INTENT,
  EAT_INTENT,
  EMPTY_SLOT,
  EQUIP_INTENT,
  LIGHT_INTENT,
  MIX_INTENT,
  INVENTORY_SLOTS,
  MAX_XP,
  MOVE_INTENT,
  PRIVATE_LINE,
  PRAYER_INTENT,
  SERVER_LINE,
  SPELL_INTENT,
  type TileKind,
} from "@runic/shared";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { WorldConnection } from "./players.ts";
import { refreshTip } from "./tooltip.ts";

const element = () => ({
  append(...children: any[]) {
    this.children.push(...children);
  },
  replaceChildren(...children: any[]) {
    this.children = children;
  },
  setAttribute(name: string, value: string) {
    if (name === "aria-pressed") this.ariaPressed = value;
    if (name === "aria-disabled") this.ariaDisabled = value;
  },
  removeAttribute(name: string) {
    if (name === "aria-pressed") this.ariaPressed = null;
  },
  ariaPressed: null as string | null,
  ariaDisabled: null as string | null,
  get lastElementChild() {
    return this.children.at(-1);
  },
  contains: (other: unknown) => other === "inside",
  focus() {},
  children: [] as any[],
  dataset: {} as Record<string, string>,
  // The methods sit on the prototype, so a style still equals a plain object of its properties.
  style: Object.create({
    setProperty(this: Record<string, string>, name: string, value: string) {
      this[name] = value;
    },
    getPropertyValue(this: Record<string, string>, name: string) {
      return this[name] ?? "";
    },
  }),
  classList: { toggle() {} },
  querySelector: () => ({ setPointerCapture() {} }),
  hidden: false,
  textContent: "",
  offsetWidth: 100,
  offsetHeight: 20,
  onclick: undefined as undefined | (() => void),
  oncontextmenu: undefined as undefined | ((event: unknown) => void),
  get firstElementChild() {
    return this.children[0];
  },
});
const slotsBox = element();
const menu = element();
const skillsBox = element();
const prayer = element();
const chatLines = element();
const tip = element();
const extraElements = new Map<string, ReturnType<typeof element>>();
const el = (id: string) => {
  if (!extraElements.has(id)) extraElements.set(id, element());
  return extraElements.get(id)!;
};
const fakeDocument = {
  getElementById: (id: string) =>
    id === "chat-lines"
      ? chatLines
      : id === "tooltip"
        ? tip
        : id === "slots"
          ? slotsBox
          : id === "slot-menu"
            ? menu
            : id === "skills"
              ? skillsBox
              : id === "prayer-points"
                ? prayer
                : el(id),
  createElement: (tagName: string) => Object.assign(element(), { tagName }),
  onpointerdown: undefined as undefined | ((event: unknown) => void),
};
vi.stubGlobal("document", fakeDocument);
vi.stubGlobal("HTMLInputElement", class {});
class FakeHTMLElement {
  getBoundingClientRect() {
    return { left: 120, top: 650 };
  }
}
vi.stubGlobal("HTMLElement", FakeHTMLElement);
vi.stubGlobal("HTMLButtonElement", FakeHTMLElement);
vi.stubGlobal("innerHeight", 700);
vi.stubGlobal("innerWidth", 1000);
let frames: (() => void)[] = [];
vi.stubGlobal("requestAnimationFrame", (draw: () => void) => frames.push(draw));
vi.stubGlobal("cancelAnimationFrame", () => (frames = []));
/** The next paint. The server sends a tick's events right after its patch, so both come before it. */
const nextFrame = () => frames.splice(0).forEach((draw) => draw());
// After the stub, since the module looks up the chat box as it loads.
const { holdResult, revealResult, showBottomBar } =
  await import("./bottomBar.ts");

function signal<Args extends unknown[]>() {
  let handlers: ((...args: Args) => void)[] = [];
  const add = (handler: (...args: Args) => void) => void handlers.push(handler);
  return Object.assign(add, {
    invoke: (...args: Args) => handlers.forEach((h) => h(...args)),
    once: (handler: (...args: Args) => void) => {
      const wrapper = (...args: Args) => {
        handlers = handlers.filter((h) => h !== wrapper);
        handler(...args);
      };
      handlers.push(wrapper);
    },
  });
}

const TODAY = [
  "Attack",
  "Strength",
  "Defense",
  "Herblaw",
  "Hitpoints",
  "Mining",
];

/** Our player, holding these [item, count] stacks from slot 0. */
const stateHolding = (...stacks: [string, number][]) => ({
  players: new Map([
    [
      "me",
      {
        health: 1000,
        maxHealth: 1000,
        prayerPoints: 10,
        prayers: [] as string[],
        combatSpell: "",
        skills: {
          magicXp: xpForLevel(20),
          prayerXp: 0,
          attackXp: 0,
          strengthXp: 0,
          defenseXp: 0,
          herblawXp: 0,
          hitpointsXp: 0,
          miningXp: 0,
          smithingXp: 0,
          blockingXp: 0,
          masteryXp: 0,
        },
        shortcuts: { abilitySlots: [] as string[] },
        pinnedSkills: TODAY,
        tools: [],
        equipment: { weapon: "", shield: "" },
        bank: [],
        bankCounts: [],
        inventory: [
          ...stacks.map(([item]) => item),
          ...Array<string>(INVENTORY_SLOTS - stacks.length).fill(EMPTY_SLOT),
        ],
        inventoryCounts: [
          ...stacks.map(([, count]) => count),
          ...Array<number>(INVENTORY_SLOTS - stacks.length).fill(0),
        ],
      },
    ],
  ]),
});
const stateWith = (...food: string[]) =>
  stateHolding(...food.map((item) => [item, 1] as [string, number]));

let room: ReturnType<typeof fakeRoom>;
const fakeRoom = () => {
  const connection = {
    sessionId: "me",
    messages: new Map<string, (payload: any) => void>(),
    onMessage(type: string, handler: (payload: any) => void) {
      this.messages.set(type, handler);
    },
    send: vi.fn(),
    onReconnect: signal<[]>(),
    onLeave: signal<[]>(),
    onDrop: signal<[]>(),
    onStateChange: signal<[ReturnType<typeof stateWith>]>(),
    /** The world's fires and enemies, for a light's tile checks (#224). */
    state: {
      players: stateWith().players,
      shelf: [],
      shelfCounts: [],
      fires: new Map<string, unknown>(),
      enemies: new Map<string, { state: string; x: number; y: number }>(),
    },
  };
  connection.onStateChange((state) => {
    connection.state.players = state.players;
  });
  return connection;
};
const slot = (i = 0) => slotsBox.children[i]!;
const shownFood = () => slot().dataset.item;
const rightClick = (i = 0) =>
  slot(i).oncontextmenu!({
    preventDefault() {},
    clientX: 50,
    clientY: 600,
  });
const menuChoices = () => menu.children.map((choice) => choice.textContent);
/** Points at a slot, and reads the tooltip it shows: a coloured name as `[quality]name`, or undefined when hidden. */
const pointAt = (i = 0) => {
  slot(i).onpointermove!({ clientX: 50, clientY: 600 });
  return tip.hidden
    ? undefined
    : tip.children
        .map((part) =>
          typeof part === "string"
            ? part
            : `[${part.className}]${part.textContent}`,
        )
        .join("");
};

/** A couple of plain grass rows, the player standing at (2,1) in the light tests (#224). */
let tiles: TileKind[][];

beforeEach(() => {
  frames = [];
  room = fakeRoom();
  el("store").hidden = true;
  tiles = Array.from({ length: 2 }, () =>
    Array.from({ length: 4 }, () => ({ ground: "grass", blocks: false })),
  ) as unknown as TileKind[][];
  showBottomBar(room as unknown as WorldConnection, () => {}, tiles);
  room.onStateChange.invoke(stateWith());
  nextFrame();
});

afterEach(() => room.onLeave.invoke());

// A join resolves before the first state arrives, so the room's state has no players yet (RUNI-60).
test("the bar shows for a room whose first state hasn't arrived yet", () => {
  room.onLeave.invoke();
  room = fakeRoom();
  delete (room.state as { players?: unknown }).players;
  el("bar").hidden = true;
  showBottomBar(room as unknown as WorldConnection, () => {}, tiles);
  expect(el("bar").hidden).toBe(false);
});

describe("holding a pick's result", () => {
  test("a pick's food stays hidden until its clip reveals it", () => {
    room.onStateChange.invoke(stateWith("berry"));
    holdResult();
    nextFrame();
    expect(shownFood()).toBe("");
    revealResult();
    expect(shownFood()).toBe("berry");
  });

  test("so does food landing on an existing stack, which fills no new slot", () => {
    room.onStateChange.invoke(stateHolding(["berry", 3]));
    nextFrame();
    room.onStateChange.invoke(stateHolding(["berry", 4]));
    holdResult();
    nextFrame();
    expect(slot().dataset.count).toBe("3");
    revealResult();
    expect(slot().dataset.count).toBe("4");
  });

  test("a slot filling with no pick event isn't held", () => {
    room.onStateChange.invoke(stateWith("berry"));
    nextFrame();
    expect(shownFood()).toBe("berry");
  });

  test("patches during the hold don't show until the reveal", () => {
    holdResult();
    room.onStateChange.invoke(stateWith("berry"));
    nextFrame();
    room.onStateChange.invoke(stateWith("berry"));
    nextFrame();
    expect(shownFood()).toBe("");
    revealResult();
    expect(shownFood()).toBe("berry");
  });

  test("food a reconnect's state brings shows with no pick event to reveal it", () => {
    room.onReconnect.invoke();
    room.onStateChange.invoke(stateWith("berry"));
    expect(shownFood()).toBe("berry");
    room.onStateChange.invoke(stateWith());
    nextFrame();
    expect(shownFood()).toBe("");
  });

  test("a reconnect shows a pick already held when the connection dropped", () => {
    room.onStateChange.invoke(stateWith("berry"));
    holdResult();
    room.onReconnect.invoke();
    room.onStateChange.invoke(stateWith("berry"));
    expect(shownFood()).toBe("berry");
  });
});

describe("a filled slot", () => {
  test("shows its item's icon, with its name as a tooltip and label and no text", () => {
    room.onStateChange.invoke(stateHolding(["copperOre", 2]));
    nextFrame();
    expect(slot().style.getPropertyValue("--icon")).toBe(
      'url("/icons/copperOre.png")',
    );
    expect(slot().ariaLabel).toBe("Copper ore");
    expect(pointAt()).toBe("[tip-name common]Copper ore[tip-kind]Material");
    expect(slot().textContent).toBe("");
  });

  test("loses them all when it empties", () => {
    room.onStateChange.invoke(stateHolding(["copperOre", 2]));
    nextFrame();
    room.onStateChange.invoke(stateHolding());
    nextFrame();
    expect(slot().style.getPropertyValue("--icon")).toBe("");
    expect(slot().ariaLabel).toBe("Empty slot");
    expect(pointAt()).toBe(undefined);
  });

  test("an improved item's tooltip shows its name in its Quality's colour, beside the cursor, until the pointer leaves (spec §5)", () => {
    room.onStateChange.invoke(stateHolding(["copperSword:rare:might", 1]));
    nextFrame();
    expect(pointAt()).toMatch(
      /^\[tip-name rare\]Copper sword of Might\[tip-kind\].*\[tip-stat\]/,
    );
    expect(tip.style).toEqual({ left: "62px", top: "568px" });
    slot().onpointerleave!();
    expect(tip.hidden).toBe(true);
  });

  test("the tooltip flips to the left of the cursor at the window's right edge", () => {
    room.onStateChange.invoke(stateHolding(["copperOre", 1]));
    nextFrame();
    slot().onpointermove!({ clientX: 990, clientY: 600 });
    expect(tip.style.left).toBe("878px");
  });

  test("a click keeps the tooltip up, and the next state redraws it with what the slot holds now", () => {
    room.onStateChange.invoke(stateHolding(["copperOre", 1]));
    nextFrame();
    pointAt();
    slot().onpointerdown!({ clientX: 50, clientY: 600 });
    expect(tip.hidden).toBe(false);
    room.onStateChange.invoke(stateHolding());
    nextFrame();
    refreshTip();
    expect(tip.hidden).toBe(true);
  });
});

describe("the skills column", () => {
  const statePinning = (...pinnedSkills: string[]) => {
    const state = stateWith();
    Object.assign(state.players.get("me")!, { pinnedSkills });
    return state;
  };
  /** Each row's first child is its "Name level" text. */
  const shown = () =>
    skillsBox.children
      .filter((child) => !child.hidden)
      .map((child) => child.children[0]?.textContent ?? child.textContent);

  test("shows pinned skills in the sheet's order, not the order of pinning", () => {
    room.onStateChange.invoke(
      statePinning("Smithing", "Blocking", "Strength", "Attack"),
    );
    nextFrame();
    expect(shown()).toEqual([
      "Attack 1",
      "Strength 1",
      "Smithing 1",
      "Blocking 1",
    ]);
  });

  test("a skill's bar shows its total experience in the tooltip (spec §5)", () => {
    const state = statePinning("Attack");
    state.players.get("me")!.skills.attackXp = 12345;
    room.onStateChange.invoke(state);
    nextFrame();
    const bar = skillsBox.children[0].children.at(-1);
    bar.onpointermove({ clientX: 50, clientY: 600 });
    expect(tip.children).toEqual(["12,345 XP"]);
  });

  test("asks for pins when there are none", () => {
    room.onStateChange.invoke(statePinning());
    nextFrame();
    expect(shown()).toEqual(["Pin skills from the sheet"]);
  });

  test("a pin shows at once, even while a pick's result is held", () => {
    holdResult();
    room.onStateChange.invoke(statePinning("Blocking"));
    expect(shown()).toEqual(["Blocking 1"]);
    revealResult();
  });

  /** The right-hand label over Mining's bar, with this much Mining experience. */
  const nextLevelLabel = (miningXp: number) => {
    const state = statePinning("Mining");
    Object.assign(state.players.get("me")!.skills, { miningXp });
    room.onStateChange.invoke(state);
    nextFrame();
    return skillsBox.children.find((child) => !child.hidden).children[1]
      .textContent;
  };

  test("shows the experience its next level needs, with thousands separated by commas", () => {
    expect(nextLevelLabel(1000)).toBe("250 XP to level 6");
    expect(nextLevelLabel(5050)).toBe("1,000 XP to level 12");
  });

  test("counts the whole level at its first experience", () => {
    expect(nextLevelLabel(5000)).toBe("1,050 XP to level 12");
  });

  test("reads Max level at the max level", () => {
    expect(nextLevelLabel(MAX_XP)).toBe("Max level");
  });
});

describe("a slot's stack count", () => {
  test("shows above 1", () => {
    room.onStateChange.invoke(stateHolding(["berry", 2], ["herb", 20]));
    nextFrame();
    expect(slot(0).dataset.count).toBe("2");
    expect(slot(1).dataset.count).toBe("20");
  });

  test("doesn't show at 1 or on an empty slot", () => {
    room.onStateChange.invoke(stateHolding(["berry", 1]));
    nextFrame();
    expect(slot(0).dataset.count).toBe("");
    expect(slot(1).dataset.count).toBe("");
  });

  test("of coins shows in short form, and the tooltip gives the exact count", () => {
    room.onStateChange.invoke(
      stateHolding(["coins", 999], ["coins", 12_345], ["coins", 3_456_789]),
    );
    nextFrame();
    expect([0, 1, 2].map((i) => slot(i).dataset.count)).toEqual([
      "999",
      "12K",
      "3.4M",
    ]);
    expect(pointAt(2)).toBe("[tip-name common]Coins[tip-kind]3,456,789 coins");
  });
});

test("a left-click eats food, and does nothing on a material", () => {
  room.onStateChange.invoke(stateHolding(["berry", 5], ["copperOre", 3]));
  nextFrame();
  room.send.mockClear();
  slot(1).onclick!();
  expect(room.send).not.toHaveBeenCalled();
  slot(0).onclick!();
  expect(room.send).toHaveBeenCalledWith(EAT_INTENT, 0);
});

describe("gear in the bar", () => {
  const LEVEL_10_XP = 4050;
  beforeEach(() => {
    room.onStateChange.invoke(stateHolding(["ironSword", 1]));
    nextFrame();
    room.send.mockClear();
  });

  test("a left-click equips, even gear above the player's level, so the server can say why not", () => {
    slot(0).onclick!();
    expect(room.send).toHaveBeenCalledWith(EQUIP_INTENT, 0);
  });

  test("a right-click offers Equip and Drop", () => {
    rightClick(0);
    expect(menuChoices()).toEqual(["Equip", "Drop"]);
    menu.children[0].onclick!();
    expect(room.send).toHaveBeenCalledWith(EQUIP_INTENT, 0);
  });

  test("gear they can't wear yet is greyed with the reason, until they can", () => {
    expect(slot(0).dataset.locked).toBe("true");
    expect(slot(0).ariaLabel).toBe(
      "Iron sword. You need Attack 10 to equip this.",
    );
    expect(pointAt(0)).toMatch(
      /\[tip-refusal\]You need Attack 10 to equip this\.$/,
    );
    const state = stateHolding(["ironSword", 1]);
    state.players.get("me")!.skills.attackXp = LEVEL_10_XP;
    room.onStateChange.invoke(state);
    nextFrame();
    expect(slot(0).dataset.locked).toBe("false");
    expect(slot(0).ariaLabel).toBe("Iron sword");
  });
});

test("improved gear equips from the bar like its common form, and names its Virtue", () => {
  room.onStateChange.invoke(stateHolding(["copperSword:uncommon:might", 1]));
  nextFrame();
  room.send.mockClear();
  slot(0).onclick!();
  expect(room.send).toHaveBeenCalledWith(EQUIP_INTENT, 0);
  rightClick(0);
  expect(menuChoices()).toEqual(["Equip", "Drop"]);
  expect(slot(0).ariaLabel).toBe("Copper sword of Might");
});

describe("the right-click menu", () => {
  beforeEach(() => {
    room.onStateChange.invoke(
      stateHolding(["berry", 5], ["copperOre", 3], ["cookedPerch", 1]),
    );
    nextFrame();
  });

  test("offers Eat and each Drop amount on a stack of food", () => {
    rightClick(0);
    expect(menu.hidden).toBe(false);
    expect(menuChoices()).toEqual([
      "Eat",
      "Drop 1",
      "Drop 5",
      "Drop 10",
      "Drop X",
      "Drop All",
    ]);
  });

  test("offers only plain Drop on a lone item", () => {
    rightClick(2);
    expect(menuChoices()).toEqual(["Eat", "Drop"]);
  });

  test("offers only the Drop amounts on a material, whose slot can still catch the click", () => {
    expect(slot(1).ariaDisabled).toBe("false");
    rightClick(1);
    expect(menu.hidden).toBe(false);
    expect(menuChoices()[0]).toBe("Drop 1");
  });

  test("opens at the pointer, upwards from it", () => {
    rightClick(0);
    expect(menu.style.left).toBe("50px");
    expect(menu.style.bottom).toBe("100px");
  });

  test("keeps the menu inside the right edge of the window", () => {
    slot(0).oncontextmenu!({
      preventDefault() {},
      clientX: 990,
      clientY: 600,
    });
    expect(menu.style.left).toBe("900px");
  });

  test("anchors a keyboard-opened menu to the slot's corner", () => {
    slot(0).oncontextmenu!({
      preventDefault() {},
      detail: 0,
      clientX: 0,
      clientY: 0,
      currentTarget: new FakeHTMLElement(),
    });
    expect(menu.style.left).toBe("120px");
    expect(menu.style.bottom).toBe("50px");
  });

  test("opens nothing on an empty slot", () => {
    menu.hidden = true;
    rightClick(9);
    expect(menu.hidden).toBe(true);
  });

  test("Eat eats from the slot clicked, and closes", () => {
    rightClick(2);
    menu.children[0]!.onclick!();
    expect(room.send).toHaveBeenCalledWith(EAT_INTENT, 2);
    expect(menu.hidden).toBe(true);
  });

  test("a Delicious fish eats like its common form (#221)", () => {
    room.onStateChange.invoke(stateHolding(["cookedTrout:delicious", 1]));
    nextFrame();
    rightClick(0);
    expect(menuChoices()).toEqual(["Eat", "Drop"]);
  });

  test("a potion drinks on a click and from the menu, by the eat flow (#222)", () => {
    room.onStateChange.invoke(stateHolding(["mightPotion", 1]));
    nextFrame();
    slot(0).onclick!();
    expect(room.send).toHaveBeenCalledWith(EAT_INTENT, 0);
    rightClick(0);
    expect(menuChoices()).toEqual(["Drink", "Drop"]);
    menu.children[0]!.onclick!();
    expect(room.send).toHaveBeenCalledWith(EAT_INTENT, 0);
    expect(menu.hidden).toBe(true);
  });

  test("a potion plant offers Mix potion, which sends the plant's slot (#222)", () => {
    room.onStateChange.invoke(stateHolding(["dewpetal", 1]));
    nextFrame();
    rightClick(0);
    expect(menuChoices()).toEqual(["Mix potion", "Drop"]);
    menu.children[0]!.onclick!();
    expect(room.send).toHaveBeenCalledWith(MIX_INTENT, { slot: 0 });
    expect(menu.hidden).toBe(true);
  });

  test("the base herb, which the range cooks, offers no mixing (#222)", () => {
    room.onStateChange.invoke(stateHolding(["herb", 1]));
    nextFrame();
    rightClick(0);
    expect(menuChoices()).toEqual(["Drop"]);
  });

  test.each([
    ["Drop 1", 1],
    ["Drop 5", 5],
    ["Drop 10", 10],
    ["Drop All", 3],
  ])(
    "%s drops that many from the slot clicked, and closes",
    (label, amount) => {
      rightClick(1);
      menu.children.find((choice) => choice.textContent === label)!.onclick!();
      expect(room.send).toHaveBeenCalledWith(DROP_INTENT, { slot: 1, amount });
      expect(menu.hidden).toBe(true);
    },
  );

  test("Drop X asks how many, and sends even more than the stack for the server to cap", () => {
    vi.stubGlobal("prompt", () => "300");
    rightClick(1);
    menu.children.find((choice) => choice.textContent === "Drop X")!.onclick!();
    expect(room.send).toHaveBeenCalledWith(DROP_INTENT, {
      slot: 1,
      amount: 300,
    });
  });

  test.each([[null], [""], ["0"], ["2.5"], ["lots"]])(
    "Drop X answered with %j sends nothing",
    (answer) => {
      vi.stubGlobal("prompt", () => answer);
      room.send.mockClear();
      rightClick(1);
      menu.children.find((choice) => choice.textContent === "Drop X")!
        .onclick!();
      expect(room.send).not.toHaveBeenCalled();
    },
  );

  test("clicking anywhere else closes it, and clicking inside doesn't", () => {
    rightClick(0);
    fakeDocument.onpointerdown!({ target: "inside" });
    expect(menu.hidden).toBe(false);
    fakeDocument.onpointerdown!({ target: "outside" });
    expect(menu.hidden).toBe(true);
  });
});

describe("dragging", () => {
  beforeEach(() => {
    room.onStateChange.invoke(stateHolding(["berry", 5], ["copperOre", 3]));
    nextFrame();
  });

  const drag = (from: number, to: number) => {
    slot(from).ondragstart!({});
    slot(to).ondragover!({ preventDefault() {} });
    slot(to).ondrop!({ preventDefault() {} });
    slot(from).ondragend!();
  };

  test("only a filled slot can be dragged", () => {
    expect(slot(0).draggable).toBe(true);
    expect(slot(5).draggable).toBe(false);
  });

  test("a slot dropped onto another, empty or not, asks the server to move it", () => {
    drag(0, 7);
    expect(room.send).toHaveBeenCalledWith(MOVE_INTENT, { from: 0, to: 7 });
    drag(1, 0);
    expect(room.send).toHaveBeenCalledWith(MOVE_INTENT, { from: 1, to: 0 });
  });

  test("dropping a slot back onto itself, or something from outside, sends nothing", () => {
    room.send.mockClear();
    drag(0, 0);
    slot(3).ondrop!({ preventDefault() {} });
    expect(room.send).not.toHaveBeenCalled();
  });
});

test("a private line from the server prints as it came, with nothing overhead", () => {
  const said = vi.fn();
  showBottomBar(room as unknown as WorldConnection, said, tiles);
  chatLines.children = [];
  room.messages.get(PRIVATE_LINE)!("From Ada: hi");
  expect(chatLines.children.map((line) => line.children.join(""))).toEqual([
    "From Ada: hi",
  ]);
  expect(said).not.toHaveBeenCalled();
});

test("a server line prints as it came in the server's style, with nothing overhead", () => {
  const said = vi.fn();
  showBottomBar(room as unknown as WorldConnection, said, tiles);
  chatLines.children = [];
  room.messages.get(SERVER_LINE)!("Server: back in five");
  const [line] = chatLines.children[0].children;
  expect(line.className).toBe("server-line");
  expect(line.textContent).toBe("Server: back in five");
  expect(said).not.toHaveBeenCalled();
});

test("public chat prints with a colon and says the text overhead", () => {
  const said = vi.fn();
  showBottomBar(room as unknown as WorldConnection, said, tiles);
  chatLines.children = [];
  room.messages.get(CHAT)!({
    id: "ada",
    username: "Ada",
    text: "hi",
    emote: false,
  });
  expect(chatLines.children.map((line) => line.children.join(""))).toEqual([
    "Ada: hi",
  ]);
  expect(said).toHaveBeenCalledWith("ada", "hi");
});

test("an emote prints bold as the name then the text, and says the text alone overhead", () => {
  const said = vi.fn();
  showBottomBar(room as unknown as WorldConnection, said, tiles);
  chatLines.children = [];
  room.messages.get(CHAT)!({
    id: "ada",
    username: "DeRusto",
    text: "dances",
    emote: true,
  });
  const [bold] = chatLines.children[0].children;
  expect(bold.tagName).toBe("b");
  expect(bold.textContent).toBe("DeRusto dances");
  expect(said).toHaveBeenCalledWith("ada", "dances");
});

describe("lighting a fire from a log's slot (#224)", () => {
  /** The player on a tile of `tiles` at (2,1), holding one stack, with `tools` and `firemakingXp`. */
  const lighter = (
    held: [string, number],
    {
      tools = ["tinderbox"],
      firemakingXp = 0,
      fires = [],
      enemies = [],
      tile = { ground: "grass", blocks: false },
    }: {
      tools?: string[];
      firemakingXp?: number;
      fires?: string[];
      enemies?: { state: string; x: number; y: number }[];
      tile?: TileKind;
    } = {},
  ) => {
    // The tile the player stands on, as the server would know it.
    tiles[1]![2] = tile;
    const base = stateHolding(held).players.get("me")!;
    const me = {
      ...base,
      x: 2,
      y: 1,
      skills: {
        ...base.skills,
        woodcuttingXp: 0,
        fishingXp: 0,
        cookingXp: 0,
        firemakingXp,
      },
      tools,
    };
    room.state.fires = new Map(fires.map((id) => [id, { log: "birchLog" }]));
    room.state.enemies = new Map(enemies.map((enemy) => [enemy.state, enemy]));
    return { players: new Map([["me", me]]) } as unknown as ReturnType<
      typeof stateWith
    >;
  };
  const chooseLight = () =>
    menu.children
      .find((choice: any) => choice.textContent === "Light fire")
      ?.onclick();

  test("a log's slot offers it, and sends the slot to light from", () => {
    room.onStateChange.invoke(lighter(["birchLog", 3]));
    nextFrame();
    rightClick(0);
    expect(menuChoices()).toContain("Light fire");
    chooseLight();
    expect(room.send).toHaveBeenCalledWith(LIGHT_INTENT, 0);
  });

  test("a slot without a log never offers it", () => {
    room.onStateChange.invoke(lighter(["berry", 1]));
    nextFrame();
    rightClick(0);
    expect(menuChoices()).not.toContain("Light fire");
  });

  test.each([
    [
      "no tinderbox",
      { tools: [] },
      "You need a tinderbox. The Forester will give you one.",
    ],
    ["a log too high a tier", { held: ["oakLog", 1] }, "Needs Firemaking 10"],
    [
      "a fire already burning here",
      { fires: ["2,1"] },
      "There is already a fire here.",
    ],
    [
      "water underfoot",
      { tile: { ground: "water", blocks: false } },
      "You can't light a fire here.",
    ],
    [
      "a prop on the tile",
      { tile: { ground: "grass", prop: "tuft", blocks: false } },
      "You can't light a fire here.",
    ],
    [
      "an enemy standing here",
      { enemies: [{ state: "idle", x: 2, y: 1 }] },
      "You can't light a fire here.",
    ],
  ] as const)(
    "lighting with %s prints the reason and sends nothing",
    (_, setup, line) => {
      const { held, tile, ...rest } = setup as {
        held?: [string, number];
        tile?: TileKind;
        tools?: string[];
        fires?: string[];
        enemies?: { state: string; x: number; y: number }[];
      };
      room.onStateChange.invoke(
        lighter(held ?? ["birchLog", 1], { ...rest, tile }),
      );
      nextFrame();
      rightClick(0);
      chooseLight();
      expect(room.send).not.toHaveBeenCalled();
      expect(chatLines.children.at(-1)?.children.join("")).toBe(line);
    },
  );
});

test("Prayer shows synced current points beside the maximum for its level", () => {
  expect(prayer.textContent).toBe("Prayer 10 / 10");
  const state = stateWith();
  Object.assign(state.players.get("me")!, { prayerPoints: 7 });
  Object.assign(state.players.get("me")!.skills, { prayerXp: 50 });
  room.onStateChange.invoke(state);
  expect(prayer.textContent).toBe("Prayer 7 / 20");
});

test("clicking bones or choosing Bury sends only the selected slot", () => {
  room.onStateChange.invoke(stateWith("bones", "heavyBones"));
  nextFrame();
  slot().onclick!();
  expect(room.send).toHaveBeenLastCalledWith(BURY_INTENT, 0);
  rightClick(1);
  expect(menuChoices()).toEqual(["Bury", "Drop"]);
  menu.children[0]!.onclick!();
  expect(room.send).toHaveBeenLastCalledWith(BURY_INTENT, 1);
});

function drawCoinTurn(
  abilitySlots = ["coinTurn"],
  item = "oakLog",
  fireRunes = 10,
) {
  const state = stateHolding(
    [item, 1],
    ["fireRune", fireRunes],
    ["focusRune", 10],
  );
  state.players.get("me")!.shortcuts.abilitySlots = abilitySlots;
  room.onStateChange.invoke(state);
  nextFrame();
}

function windowEvents(
  ...types: ("bankOpened" | "bankClosed" | "storeOpened" | "storeClosed")[]
) {
  const events: WorldEvent[] = types.map((type) => ({ type, player: "me" }));
  room.messages.get(EVENTS)!(events);
}

test("opening the bank clears the armed shortcut before the next click deposits", () => {
  drawCoinTurn();
  const shortcut = el("ability-bar").children[0];
  shortcut.onclick();
  expect(shortcut.ariaPressed).toBe("true");

  windowEvents("bankOpened");
  slot().onclick!();
  expect(room.send).toHaveBeenLastCalledWith(DEPOSIT_INTENT, {
    slot: 0,
    amount: 1,
  });
  expect(shortcut.ariaPressed).toBe("false");
});

const shortcut = (i = 0) => el("ability-bar").children[i];
const coinTurn = () => el("utility-spells").children[1];
const sellTray = () => el("store-sell").children;
const menuAction = (label: string) =>
  menu.children.find((choice) => choice.textContent === label).onclick;

test("the Spellbook can pick Air dart without runes while its shortcut waits for runes", () => {
  drawCoinTurn(["airDart"]);
  const airDart = el("spellbook").children[0];
  expect(airDart.ariaDisabled).toBe("false");
  expect(shortcut().ariaDisabled).toBe("true");
  expect(shortcut().ariaLabel).toBe("1. Air dart. You have run out of runes.");

  const chatCount = chatLines.children.length;
  shortcut().onclick();
  expect(room.send).not.toHaveBeenCalled();
  airDart.onclick();
  expect(room.send).toHaveBeenCalledExactlyOnceWith(SPELL_INTENT, "airDart");
  expect(chatLines.children).toHaveLength(chatCount);

  const state = stateHolding(["airRune", 1], ["focusRune", 1]);
  const me = state.players.get("me")!;
  me.combatSpell = "airDart";
  me.shortcuts.abilitySlots = ["airDart"];
  room.onStateChange.invoke(state);
  expect([airDart.ariaPressed, shortcut().ariaPressed]).toEqual([
    "true",
    "true",
  ]);
  room.send.mockClear();
  shortcut().onclick();
  expect(room.send).toHaveBeenCalledExactlyOnceWith(SPELL_INTENT, "airDart");
});

test("spell shortcuts use the latest synced slot and runes even when their ARIA state is stale", () => {
  const state = stateHolding(["airRune", 1], ["focusRune", 1]);
  const me = state.players.get("me")!;
  me.shortcuts.abilitySlots = ["airDart"];
  room.onStateChange.invoke(state);

  shortcut().ariaDisabled = "true";
  shortcut().onclick();
  expect(room.send).toHaveBeenCalledExactlyOnceWith(SPELL_INTENT, "airDart");

  room.send.mockClear();
  me.inventoryCounts[0] = 0;
  shortcut().ariaDisabled = "false";
  shortcut().onclick();
  expect(room.send).not.toHaveBeenCalled();

  me.shortcuts.abilitySlots[0] = "sureHand";
  shortcut().onclick();
  expect(room.send).toHaveBeenCalledExactlyOnceWith(PRAYER_INTENT, "sureHand");
});

test.each([
  [0, "villageTeleport", "You don't have the runes to cast Village teleport."],
  [1, "coinTurn", "You don't have the runes to cast Coin-turn."],
  [
    2,
    "hollowTeleport",
    "You must finish Hollis's quest to cast Hollow teleport.",
  ],
])(
  "a refused utility spell at row %i speaks from the Spellbook and greys its shortcut",
  (row, spell, refusal) => {
    const state = stateHolding();
    const me = state.players.get("me")!;
    me.skills.magicXp = xpForLevel(28);
    me.shortcuts.abilitySlots = [spell];
    room.onStateChange.invoke(state);
    const button = el("utility-spells").children[row];
    expect(button.ariaDisabled).toBe("false");
    expect(shortcut().ariaDisabled).toBe("true");
    expect(shortcut().ariaLabel).toContain(refusal);

    const chatCount = chatLines.children.length;
    shortcut().onclick();
    expect(chatLines.children).toHaveLength(chatCount);
    button.onclick();
    expect(chatLines.lastElementChild.children).toEqual([refusal]);
    expect(room.send).not.toHaveBeenCalled();
  },
);

test("both prayer controls toggle and explain zero points after a redraw", () => {
  const drawPrayer = (points: number, prayers: string[]) => {
    const state = stateHolding();
    const me = state.players.get("me")!;
    me.shortcuts.abilitySlots = ["sureHand"];
    me.prayerPoints = points;
    me.prayers = prayers;
    room.onStateChange.invoke(state);
  };
  drawPrayer(10, []);
  const row = el("prayers").children[0];
  row.onclick();
  shortcut().onclick();
  expect(room.send.mock.calls).toEqual([
    [PRAYER_INTENT, "sureHand"],
    [PRAYER_INTENT, "sureHand"],
  ]);

  drawPrayer(0, ["sureHand"]);
  expect([row.ariaPressed, shortcut().ariaPressed]).toEqual(["true", "true"]);
  expect([row.ariaDisabled, shortcut().ariaDisabled]).toEqual([
    "false",
    "false",
  ]);
  room.send.mockClear();
  shortcut().onclick();
  row.onclick();
  expect(room.send.mock.calls).toEqual([
    [PRAYER_INTENT, "sureHand"],
    [PRAYER_INTENT, "sureHand"],
  ]);

  drawPrayer(0, []);
  expect([row.ariaPressed, shortcut().ariaPressed]).toEqual(["false", "false"]);
  expect([row.ariaDisabled, shortcut().ariaDisabled]).toEqual([
    "false",
    "true",
  ]);
  room.send.mockClear();
  const chatCount = chatLines.children.length;
  row.onclick();
  shortcut().onclick();
  expect(
    chatLines.children.slice(chatCount).map((line) => line.children),
  ).toEqual(
    Array(2).fill([
      "You have no prayer points left. Pray at a shrine to refill them.",
    ]),
  );
  expect(room.send).not.toHaveBeenCalled();
});

test("the Spellbook and every Coin-turn shortcut arm and cancel together across redraws", () => {
  drawCoinTurn(["coinTurn", "coinTurn"]);
  coinTurn().onclick();
  expect(
    [coinTurn(), shortcut(), shortcut(1)].map((button) => button.ariaPressed),
  ).toEqual(["true", "true", "true"]);

  drawCoinTurn(["", "airDart", "coinTurn"]);
  expect(
    [coinTurn(), shortcut(), shortcut(1), shortcut(2)].map(
      (button) => button.ariaPressed,
    ),
  ).toEqual(["true", null, "false", "true"]);
  shortcut(2).onclick();
  expect([coinTurn(), shortcut(2)].map((button) => button.ariaPressed)).toEqual(
    ["false", "false"],
  );

  shortcut(2).onclick();
  coinTurn().onclick();
  expect(shortcut(2).ariaPressed).toBe("false");
  expect(room.send).not.toHaveBeenCalled();
});

test("a shortcut can cancel by hotkey after the runes needed to arm it run out", () => {
  drawCoinTurn();
  coinTurn().onclick();
  drawCoinTurn(["coinTurn"], "oakLog", 2);
  expect(shortcut().ariaDisabled).toBe("false");

  document.onkeydown!({
    key: "1",
    preventDefault() {},
  } as KeyboardEvent);
  expect(coinTurn().ariaPressed).toBe("false");
  expect(shortcut().ariaPressed).toBe("false");
  expect(shortcut().ariaDisabled).toBe("true");
  expect(room.send).not.toHaveBeenCalled();
});

test("casting from the slot menu gives clicks back to the bank", () => {
  drawCoinTurn();
  windowEvents("bankOpened");
  coinTurn().onclick();
  expect(chatLines.lastElementChild.children).toEqual([
    "Choose an item to turn into coins.",
  ]);

  slot(3).onclick!(); // Empty slots leave the selection armed.
  expect(shortcut().ariaPressed).toBe("true");
  rightClick();
  menuAction("Coin-turn")();
  expect(room.send).toHaveBeenLastCalledWith(CAST_INTENT, {
    spell: "coinTurn",
    slot: 0,
  });
  expect(shortcut().ariaPressed).toBe("false");
  slot().onclick!();
  expect(room.send).toHaveBeenLastCalledWith(DEPOSIT_INTENT, {
    slot: 0,
    amount: 1,
  });
});

test("the store keeps its sell tray while Coin-turn takes a click and gives it back", () => {
  drawCoinTurn();
  windowEvents("storeOpened");
  slot().onclick!();
  expect(sellTray()[0].children[0].textContent).toBe("1 × Oak log");

  shortcut().onclick();
  slot().onclick!();
  expect(room.send).toHaveBeenLastCalledWith(CAST_INTENT, {
    spell: "coinTurn",
    slot: 0,
  });
  expect(sellTray()[0].children[0].textContent).toBe("1 × Oak log");

  coinTurn().onclick();
  rightClick();
  menuAction("Cancel")();
  expect(coinTurn().ariaPressed).toBe("false");
  rightClick();
  expect(menuChoices()).toEqual(["Sell"]);
});

test("a refused Coin-turn releases its selection and restores the bank", () => {
  drawCoinTurn(["coinTurn"], "coins");
  windowEvents("bankOpened");
  shortcut().onclick();
  room.send.mockClear();
  slot().onclick!();
  expect(chatLines.lastElementChild.children).toEqual([
    "The store doesn't buy coins.",
  ]);
  expect(room.send).not.toHaveBeenCalled();
  expect(coinTurn().ariaPressed).toBe("false");
  slot().onclick!();
  expect(room.send).toHaveBeenLastCalledWith(DEPOSIT_INTENT, {
    slot: 0,
    amount: 1,
  });
});

test.each([
  ["bankOpened", "bankClosed", "bank-close", CLOSE_BANK_INTENT],
  ["storeOpened", "storeClosed", "store-close", CLOSE_STORE_INTENT],
] as const)(
  "%s followed by a local close cancels Coin-turn and ignores the later close",
  (open, close, button, intent) => {
    drawCoinTurn(["coinTurn"], "cookedPerch");
    windowEvents(open);
    shortcut().onclick();
    el(button).onclick!();
    expect(room.send).toHaveBeenLastCalledWith(intent);
    expect(shortcut().ariaPressed).toBe("false");
    slot().onclick!();
    expect(room.send).toHaveBeenLastCalledWith(EAT_INTENT, 0);

    coinTurn().onclick();
    windowEvents(close);
    expect(coinTurn().ariaPressed).toBe("true");
    slot().onclick!();
    expect(room.send).toHaveBeenLastCalledWith(CAST_INTENT, {
      spell: "coinTurn",
      slot: 0,
    });
  },
);

test.each([
  ["bankOpened", "bankClosed"],
  ["storeOpened", "storeClosed"],
] as const)(
  "%s followed by a room close cancels Coin-turn and restores normal inventory",
  (open, close) => {
    drawCoinTurn(["coinTurn"], "cookedPerch");
    windowEvents(open);
    coinTurn().onclick();
    windowEvents(close);
    expect(coinTurn().ariaPressed).toBe("false");
    slot().onclick!();
    expect(room.send).toHaveBeenLastCalledWith(EAT_INTENT, 0);
  },
);

test("room events hand clicks to the last opened window even when sent in one batch", () => {
  drawCoinTurn();
  windowEvents("bankOpened", "storeOpened", "bankClosed");
  slot().onclick!();
  expect(sellTray()[0].children[0].textContent).toBe("1 × Oak log");
  coinTurn().onclick();
  windowEvents("bankClosed");
  expect(coinTurn().ariaPressed).toBe("true");
});

test("old Coin-turn, Deposit and Sell menu actions expire on ownership changes", () => {
  drawCoinTurn();
  coinTurn().onclick();
  rightClick();
  const staleCast = menuAction("Coin-turn");
  windowEvents("bankOpened");
  expect(menu.hidden).toBe(true);

  rightClick();
  const staleDeposit = menuAction("Deposit");
  windowEvents("storeOpened");
  expect(menu.hidden).toBe(true);

  rightClick();
  const staleSell = menuAction("Sell");
  shortcut().onclick();
  expect(menu.hidden).toBe(true);
  shortcut().onclick(); // Restoring the store does not bring the old Sell action back.
  rightClick();
  staleCast();
  staleDeposit();
  staleSell();
  expect(room.send).not.toHaveBeenCalled();
  expect(sellTray()[0].textContent).toBe("Nothing yet");
  expect(menu.hidden).toBe(false);
  menuAction("Sell")();
  expect(sellTray()[0].children[0].textContent).toBe("1 × Oak log");
});

test("leaving clears the pressed state, window and pending inventory menu", () => {
  drawCoinTurn();
  windowEvents("bankOpened");
  shortcut().onclick();
  rightClick();
  const staleCast = menuAction("Coin-turn");
  room.onLeave.invoke();
  expect(el("bank").hidden).toBe(true);
  expect(shortcut().ariaPressed).toBe("false");
  expect(menu.hidden).toBe(true);
  staleCast();
  expect(room.send).not.toHaveBeenCalled();
});

test.each([
  ["bankOpened", "bank"],
  ["storeOpened", "store"],
] as const)(
  "%s followed by a reconnect clears the window and Coin-turn",
  (open, panel) => {
    drawCoinTurn(["coinTurn"], "cookedPerch");
    windowEvents(open);
    shortcut().onclick();
    rightClick();

    room.onDrop.invoke();
    expect(el(panel).hidden).toBe(true);
    expect(shortcut().ariaPressed).toBe("false");
    expect(menu.hidden).toBe(true);
    room.onReconnect.invoke();
    drawCoinTurn(["coinTurn"], "cookedPerch");
    slot().onclick!();
    expect(room.send).toHaveBeenLastCalledWith(EAT_INTENT, 0);
  },
);
