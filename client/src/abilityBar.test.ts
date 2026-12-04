import {
  ABILITY_BAR_INTENT,
  CAST_INTENT,
  EAT_INTENT,
  PRAYER_INTENT,
  SPELL_INTENT,
  xpForLevel,
} from "@runic/shared";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { showAbilityBar } from "./abilityBar.ts";
import type { SyncedPlayer } from "./characterSheet.ts";
import { createInventoryClicks } from "./slotTakeover.ts";
import { createSpellPrayerControls } from "./spellPrayerControls.ts";
import { hideTip, refreshTip } from "./tooltip.ts";

class ElementStub {
  tagName: string;
  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }
  children: ElementStub[] = [];
  hidden = true;
  isConnected = true;
  offsetWidth = 100;
  offsetHeight = 20;
  dataset: Record<string, string> = {};
  style = { setProperty: vi.fn() };
  matches() {
    return true;
  }
  getBoundingClientRect() {
    return { left: 400, top: 550, width: 36 };
  }
  setAttribute() {}
  contains() {
    return false;
  }
  removeAttribute() {}
  append(...children: ElementStub[]) {
    this.children.push(...children);
  }
  replaceChildren(...children: ElementStub[]) {
    this.children = children;
  }
  onclick?: () => void;
  textContent = "";
  ondragstart?: (event: DragEvent) => void;
  ondragend?: () => void;
  ondrop?: (event: DragEvent) => void;
}

const element = (tag = "div") => new ElementStub(tag);

const send = vi.fn();
const say = vi.fn();
let player: SyncedPlayer | undefined;
const group = element();
const tooltip = element();
const doc = {
  createElement: element,
  getElementById: () => tooltip,
  ondragover: undefined,
  ondrop: undefined as undefined | ((event: DragEvent) => void),
};
let bar: ReturnType<typeof showAbilityBar>;

beforeEach(() => {
  vi.stubGlobal("document", doc);
  vi.stubGlobal("innerWidth", 1000);
  vi.stubGlobal("innerHeight", 700);
  send.mockClear();
  say.mockClear();
  player = undefined;
  const playerOf = () => player;
  const controls = createSpellPrayerControls(
    playerOf,
    send,
    say,
    createInventoryClicks(() => {}),
  );
  bar = showAbilityBar(
    group as unknown as HTMLElement,
    send,
    playerOf,
    controls,
  );
});
afterEach(() => {
  hideTip();
  vi.unstubAllGlobals();
});

const drawPlayer = (me: SyncedPlayer) => {
  player = me;
  bar.draw(me);
};

const draw = (
  inventory: string[],
  inventoryCounts: number[],
  magicXp = 0,
  first = "airDart",
) =>
  drawPlayer({
    shortcuts: {
      abilitySlots: [
        first,
        "waterDart",
        "cookedPerch",
        "mightPotion",
        ...Array(5).fill(""),
        "villageTeleport",
      ],
    },
    inventory,
    inventoryCounts,
    skills: { magicXp },
    equipment: {},
    prayers: [],
    prayerPoints: 10,
    combatSpell: "airDart",
  } as unknown as SyncedPlayer);

const slot = (i: number) => group.children[i]! as unknown as HTMLButtonElement;
const key = (key: string, target?: { closest: () => object | null }) =>
  ({ key, target, preventDefault() {} }) as unknown as KeyboardEvent;

test("the ten keys use spells and the first matching food or potion, except while typing", () => {
  draw(
    [
      "airRune",
      "focusRune",
      "cookedPerch:delicious",
      "cookedPerch",
      "mightPotion",
      "furyRune",
    ],
    [4, 2, 1, 1, 1, 1],
    xpForLevel(12),
  );
  expect(
    group.children.map((button) => button.children[0]!.textContent),
  ).toEqual("1234567890".split(""));
  bar.keyDown(key("1", { closest: () => ({}) }));
  expect(send).not.toHaveBeenCalled();
  bar.keyDown(key("1"));
  expect(send).toHaveBeenCalledWith(SPELL_INTENT, "airDart");
  group.children[2]!.onclick!();
  expect(send).toHaveBeenLastCalledWith(EAT_INTENT, 2);
  bar.keyDown(key("4"));
  expect(send).toHaveBeenLastCalledWith(EAT_INTENT, 4);
  bar.keyDown(key("0"));
  expect(send).toHaveBeenLastCalledWith(CAST_INTENT, {
    spell: "villageTeleport",
  });
});

test("the bar follows the bag and Magic level while keeping its slots and the picked spell", () => {
  draw(
    [
      "airRune",
      "focusRune",
      "cookedPerch:delicious",
      "cookedPerch",
      "waterRune",
    ],
    [1, 1, 2, 3, 2],
  );
  expect(slot(0).ariaPressed).toBe("true");
  expect(slot(0).ariaDisabled).toBe("false");
  expect(slot(1).ariaDisabled).toBe("true");
  expect(slot(2).dataset.count).toBe("5");
  expect(slot(2).ariaDisabled).toBe("false");
  draw(["focusRune"], [1]);
  expect(slot(0).ariaPressed).toBe("true");
  expect(slot(0).ariaDisabled).toBe("true");
  expect(slot(2).dataset.count).toBe("0");
  expect(slot(2).ariaDisabled).toBe("true");
  expect(slot(2).draggable).toBe(true);
});

test("replacing a shortcut redraws its icon, count and name in the same slot", () => {
  const button = group.children[0]!;
  const redraw = (entry: string) =>
    drawPlayer({
      shortcuts: { abilitySlots: [entry] },
      inventory: ["cookedPerch", "airRune", "focusRune", "fireRune"],
      inventoryCounts: [3, 5, 5, 5],
      skills: { prayerXp: 0, magicXp: xpForLevel(20) },
      equipment: {},
      prayers: ["sureHand"],
      prayerPoints: 10,
      combatSpell: "airDart",
    } as unknown as SyncedPlayer);

  const food = () => {
    redraw("cookedPerch");
    expect(button.style.setProperty).toHaveBeenLastCalledWith(
      "--icon",
      'url("/icons/cookedPerch.png")',
    );
    expect(button.dataset.count).toBe("3");
    expect(slot(0).ariaLabel).toBe("1. Cooked perch. 3 in inventory");
  };
  food();

  for (const [entry, name] of [
    ["sureHand", "Sure Hand"],
    ["airDart", "Air dart"],
    ["coinTurn", "Coin-turn"],
  ] as const) {
    redraw(entry);
    expect(button.style.setProperty).toHaveBeenLastCalledWith(
      "--icon",
      `url("/ability-icons/${entry}.png")`,
    );
    expect(button.dataset.count).toBe("");
    expect(button.children).toHaveLength(1);
    expect(slot(0).title).toBeUndefined();
    expect(slot(0).ariaLabel).toBe(`1. ${name}`);
  }

  redraw("");
  expect(button.style.setProperty).toHaveBeenLastCalledWith("--icon", "");
  expect(button.dataset.count).toBe("");
  expect(slot(0).ariaLabel).toBe("1. Empty slot");
  expect(slot(0).draggable).toBe(false);
  food();
  expect(group.children[0]).toBe(button);
  expect(button.children[0]!.textContent).toBe("1");
});

const tipLines = () => tooltip.children.map((line) => line.textContent);

test("hovering a shortcut shows its shared tooltip and refreshes it when the slot changes", () => {
  draw([], []);
  slot(0).onpointermove?.({ clientX: 400, clientY: 550 } as PointerEvent);
  expect(tooltip.hidden).toBe(false);
  expect(tipLines()).toEqual(["Air dart", "You have run out of runes."]);
  expect(slot(0).ariaLabel).toBe("1. Air dart. You have run out of runes.");

  draw(["cookedPerch"], [3], 0, "cookedPerch");
  refreshTip();
  expect(tipLines()).toEqual(["Cooked perch", "3 in inventory"]);
  expect(slot(0).ariaLabel).toBe("1. Cooked perch. 3 in inventory");

  slot(0).onpointerleave!({} as PointerEvent);
  draw([], []);
  refreshTip();
  expect(tooltip.hidden).toBe(true);
});

test("keyboard focus shows the shared tooltip beside the shortcut until blur", () => {
  draw([], [], 0, "sureHand");
  slot(0).onfocus?.({} as FocusEvent);
  expect(tooltip.hidden).toBe(false);
  expect(tipLines()).toEqual(["Sure Hand"]);
  expect(tooltip.style).toMatchObject({ left: "430px", top: "518px" });

  draw(["airRune", "focusRune"], [5, 5]);
  refreshTip();
  expect(tipLines()).toEqual(["Air dart"]);

  slot(0).onpointermove!({ clientX: 410, clientY: 570 } as PointerEvent);
  expect(tooltip.style).toMatchObject({ left: "422px", top: "538px" });
  slot(0).onpointerleave!({} as PointerEvent);
  expect(tooltip.style).toMatchObject({ left: "430px", top: "518px" });

  slot(0).onblur!({} as FocusEvent);
  draw([], [], 0, "sureHand");
  refreshTip();
  expect(tooltip.hidden).toBe(true);
});

test("dropping sources places entries, slot drags swap, and a drop outside clears", () => {
  const source = element("button");
  const data = new Map<string, string>();
  const drag = {
    preventDefault() {},
    stopPropagation() {},
    dataTransfer: {
      setData: (type: string, value: string) => data.set(type, value),
      getData: (type: string) => data.get(type) ?? "",
    },
  } as unknown as DragEvent;
  bar.bindSource(source as unknown as HTMLElement, () => "airDart");
  source.ondragstart!(drag);
  group.children[0]!.ondrop!(drag);
  expect(send).toHaveBeenLastCalledWith(ABILITY_BAR_INTENT, {
    slot: 0,
    entry: "airDart",
  });

  draw([], []);
  group.children[2]!.ondragstart!(drag);
  group.children[3]!.ondrop!(drag);
  expect(send).toHaveBeenLastCalledWith(ABILITY_BAR_INTENT, {
    from: 2,
    slot: 3,
  });
  group.children[2]!.ondragend!();
  group.children[3]!.ondragstart!(drag);
  doc.ondrop!(drag);
  expect(send).toHaveBeenLastCalledWith(ABILITY_BAR_INTENT, { slot: 3 });
});

test("a prayer slot follows prayer state and sends the tab's intent on click and key", () => {
  const drawPrayer = (
    prayerXp: number,
    prayerPoints: number,
    prayers: string[] = [],
  ) =>
    drawPlayer({
      shortcuts: { abilitySlots: ["lightStep"] },
      inventory: [],
      inventoryCounts: [],
      skills: { prayerXp },
      equipment: {},
      prayerPoints,
      prayers,
    } as unknown as SyncedPlayer);

  drawPrayer(0, 10);
  expect(slot(0).ariaDisabled).toBe("true");
  group.children[0]!.onclick!();
  bar.keyDown(key("1"));
  expect(say).toHaveBeenLastCalledWith("You need Prayer 7 for that.");
  expect(send).not.toHaveBeenCalled();

  drawPrayer(xpForLevel(7), 0);
  expect(slot(0).ariaDisabled).toBe("true");
  bar.keyDown(key("1"));
  expect(say).toHaveBeenLastCalledWith(
    "You have no prayer points left. Pray at a shrine to refill them.",
  );
  expect(send).not.toHaveBeenCalled();

  drawPrayer(xpForLevel(7), 70);
  expect(slot(0).ariaDisabled).toBe("false");
  expect(slot(0).ariaPressed).toBe("false");
  group.children[0]!.onclick!();
  expect(send).toHaveBeenLastCalledWith(PRAYER_INTENT, "lightStep");

  drawPrayer(xpForLevel(7), 70, ["lightStep"]);
  expect(slot(0).ariaPressed).toBe("true");
  bar.keyDown(key("1"));
  expect(send).toHaveBeenCalledTimes(2);
  expect(send).toHaveBeenLastCalledWith(PRAYER_INTENT, "lightStep");
});
