import { beforeEach, describe, expect, test, vi } from "vitest";
import {
  addTip,
  hidePointerTip,
  hideTip,
  refreshTip,
  showTip,
  tipPosition,
} from "./tooltip.ts";

describe("the tooltip's placement (spec §5)", () => {
  const size = { width: 100, height: 20 };
  const window = { width: 1000, height: 700 };

  test("sits up and to the right of the cursor, 12 px off", () => {
    expect(tipPosition({ x: 50, y: 600 }, size, window)).toEqual({
      left: 62,
      top: 568,
    });
  });

  test("flips to the left of the cursor at the window's right edge", () => {
    expect(tipPosition({ x: 950, y: 600 }, size, window)).toEqual({
      left: 838,
      top: 568,
    });
  });

  test("flips below the cursor at the window's top edge", () => {
    expect(tipPosition({ x: 50, y: 20 }, size, window)).toEqual({
      left: 62,
      top: 32,
    });
  });

  test("flips both ways in the top right corner", () => {
    expect(tipPosition({ x: 950, y: 20 }, size, window)).toEqual({
      left: 838,
      top: 32,
    });
  });
});

describe("a tooltip under a still pointer", () => {
  let tip: { hidden: boolean; shown: unknown[]; style: Record<string, string> };
  beforeEach(() => {
    tip = { hidden: true, shown: [], style: {} };
    vi.stubGlobal("document", {
      getElementById: () => ({
        ...tip,
        set hidden(value: boolean) {
          tip.hidden = value;
        },
        get hidden() {
          return tip.hidden;
        },
        replaceChildren: (...parts: unknown[]) => (tip.shown = parts),
        style: tip.style,
        offsetWidth: 10,
        offsetHeight: 10,
      }),
    });
    vi.stubGlobal("innerWidth", 1000);
    vi.stubGlobal("innerHeight", 700);
  });

  const hovered = (content: () => string[]) => {
    const element = {
      dataset: {},
      isConnected: true,
    } as unknown as HTMLElement;
    addTip(element, content);
    element.onpointermove!({ clientX: 5, clientY: 500 } as PointerEvent);
    return element;
  };

  test("redraws on a state change, with no pointer move", () => {
    let count = 1;
    hovered(() => [`${count} held`]);
    count = 2;
    refreshTip();
    expect(tip.shown).toEqual(["2 held"]);
    expect(tip.hidden).toBe(false);
  });

  test("stays up through a click, so a Make all can be watched", () => {
    const element = hovered(() => ["Copper bar"]);
    element.onpointerdown!({ clientX: 5, clientY: 500 } as PointerEvent);
    refreshTip();
    expect(tip.hidden).toBe(false);
  });

  test("only opt-in tips attach focus handlers", () => {
    const element = hovered(() => ["Copper bar"]);
    expect(element.onfocus).toBeUndefined();
    expect(element.onblur).toBeUndefined();
  });

  test("stays hidden after a panel hides it, though its row is still under the pointer", () => {
    hovered(() => ["Copper bar"]);
    hideTip();
    refreshTip();
    expect(tip.hidden).toBe(true);
  });

  test("stops redrawing once the pointer leaves, or its element is gone", () => {
    const element = hovered(() => ["Copper bar"]);
    element.onpointerleave!({} as PointerEvent);
    refreshTip();
    expect(tip.hidden).toBe(true);
    const removed = hovered(() => ["Copper bar"]);
    (removed as { isConnected: boolean }).isConnected = false;
    refreshTip();
    expect(tip.hidden).toBe(true);
  });

  const shortcut = () => {
    const element = {
      isConnected: true,
      matches: () => true,
      getBoundingClientRect: () => ({ left: 100, top: 500, width: 36 }),
    } as unknown as HTMLElement;
    addTip(element, () => ["Sure Hand"], { keyboardFocus: true });
    return element;
  };

  test("a world hover survives refresh, then gives way to the shortcut that still has focus", () => {
    const button = shortcut();
    button.onfocus!({} as FocusEvent);
    const cursor = { clientX: 50, clientY: 400 };
    showTip(["Spider"], cursor, { refresh: true });
    expect(tip.shown).toEqual(["Sure Hand"]);

    showTip(["Spider"], cursor);
    refreshTip();
    expect(tip.shown).toEqual(["Spider"]);
    showTip(["Goblin"], cursor, { refresh: true });
    expect(tip.shown).toEqual(["Goblin"]);

    button.onfocus!({} as FocusEvent);
    expect(tip.shown).toEqual(["Sure Hand"]);
    button.onblur!({} as FocusEvent);
    expect(tip.shown).toEqual(["Goblin"]);

    button.onfocus!({} as FocusEvent);
    hidePointerTip();
    expect(tip.hidden).toBe(false);
    expect(tip.shown).toEqual(["Sure Hand"]);
    button.onblur!({} as FocusEvent);
    expect(tip.hidden).toBe(true);
  });

  test("a stationary pointer's tooltip returns after tabbing off a shortcut", () => {
    let count = 1;
    const item = hovered(() => [`${count} copper bars`]);
    const button = shortcut();
    button.onfocus!({} as FocusEvent);
    expect(tip.shown).toEqual(["Sure Hand"]);

    count = 2;
    button.onblur!({} as FocusEvent);
    expect(tip.hidden).toBe(false);
    expect(tip.shown).toEqual(["2 copper bars"]);

    button.onfocus!({} as FocusEvent);
    item.onpointerleave!({} as PointerEvent);
    expect(tip.shown).toEqual(["Sure Hand"]);
    button.onblur!({} as FocusEvent);
    expect(tip.hidden).toBe(true);
  });
});
