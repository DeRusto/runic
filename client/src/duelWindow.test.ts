import { COINS, noDuelOptions, type WorldEvent } from "@runic/shared";
import { beforeEach, describe, expect, test, vi } from "vitest";

/** Just enough of an element for the options row to draw into. */
const element = () => {
  const node = {
    children: [] as any[],
    textContent: "",
    type: "",
    dataset: {} as Record<string, string>,
    attributes: {} as Record<string, string>,
    classes: new Set<string>(),
    onclick: undefined as undefined | (() => void),
    focus: vi.fn(),
    replaceChildren(...children: any[]) {
      node.children = children;
      node.textContent = "";
    },
    setAttribute(name: string, value: string) {
      node.attributes[name] = value;
    },
    classList: {
      toggle: (name: string, on: boolean) =>
        on ? node.classes.add(name) : node.classes.delete(name),
    },
    contains: (other: unknown) => node.children.includes(other),
  };
  return node;
};
const document = {
  activeElement: undefined as unknown,
  createElement: element,
};
vi.stubGlobal("document", document);
const { drawDuelOptions, offerChangeLine, tradeWindowTitle } =
  await import("./duelWindow.ts");

type Row = ReturnType<typeof element>;
let row: Row;
const toggle = vi.fn();
const draw = (
  duel: Parameters<typeof drawDuelOptions>[1],
  confirming = false,
) => drawDuelOptions(row as unknown as HTMLElement, duel, confirming, toggle);
const offers = (
  changes: Partial<Extract<WorldEvent, { type: "tradeOffers" }>>,
): Extract<WorldEvent, { type: "tradeOffers" }> => ({
  type: "tradeOffers",
  player: "a",
  screen: "offer",
  revision: 1,
  accepted: false,
  theyAccepted: false,
  yours: [],
  theirs: [],
  ...changes,
});

beforeEach(() => {
  row = element();
  toggle.mockClear();
  document.activeElement = undefined;
});

describe("drawDuelOptions", () => {
  test("should show six toggles, all off, on the offer screen", () => {
    draw({ options: noDuelOptions() });
    expect(row.children.map((button) => button.textContent)).toEqual([
      "No food",
      "No potions",
      "No prayer",
      "No magic",
      "No ranged",
      "No gear changes",
    ]);
    expect(
      row.children.map((button) => button.attributes["aria-pressed"]),
    ).toEqual(Array(6).fill("false"));
  });

  test("should press the options that are on and highlight only the other player's change", () => {
    draw({
      options: { ...noDuelOptions(), noMagic: true, noFood: true },
      changed: "noMagic",
    });
    const pressed = row.children
      .filter((button) => button.attributes["aria-pressed"] === "true")
      .map((button) => button.dataset.option);
    expect(pressed).toEqual(["noFood", "noMagic"]);
    const highlighted = row.children
      .filter((button) => button.classes.has("changed"))
      .map((button) => button.dataset.option);
    expect(highlighted).toEqual(["noMagic"]);
  });

  test("should send the clicked option's key", () => {
    draw({ options: noDuelOptions() });
    row.children
      .find((button) => button.dataset.option === "noRanged")!
      .onclick();
    expect(toggle).toHaveBeenCalledWith("noRanged");
  });

  test("should keep keyboard focus on the same option after a redraw", () => {
    draw({ options: noDuelOptions() });
    document.activeElement = row.children[2];
    draw({ options: { ...noDuelOptions(), noPrayer: true } });
    expect(row.children[2].focus).toHaveBeenCalled();
  });

  test("should list the chosen options as plain text on the confirm screen", () => {
    draw(
      { options: { ...noDuelOptions(), noFood: true, noRanged: true } },
      true,
    );
    expect(row.children).toEqual([]);
    expect(row.textContent).toBe("Options: No food, No ranged");
    draw({ options: noDuelOptions() }, true);
    expect(row.textContent).toBe("Options: none");
  });
});

describe("tradeWindowTitle", () => {
  test("should start with Duel for a duel and keep the trade titles for a trade", () => {
    expect(tradeWindowTitle("duel", false, "Bob")).toBe("Duel with Bob");
    expect(tradeWindowTitle("duel", true, "Bob")).toBe("Confirm duel with Bob");
    expect(tradeWindowTitle("trade", false, "Bob")).toBe("Trading with Bob");
    expect(tradeWindowTitle("trade", true, "Bob")).toBe(
      "Confirm trade with Bob",
    );
  });
});

describe("offerChangeLine", () => {
  test("should name a toggled option and whether it is now on or off", () => {
    const options = { ...noDuelOptions(), noFood: true };
    expect(
      offerChangeLine(offers({ duel: { options, changed: "noFood" } })),
    ).toBe("No food turned on");
    expect(
      offerChangeLine(
        offers({ duel: { options: noDuelOptions(), changed: "noFood" } }),
      ),
    ).toBe("No food turned off");
  });

  test("should name an offered or withdrawn item when no option changed", () => {
    expect(
      offerChangeLine(offers({ changed: { item: COINS, count: 2500 } })),
    ).toBe("2,500 × Coins now offered");
    expect(
      offerChangeLine(offers({ changed: { item: COINS, count: 0 } })),
    ).toBe("Coins withdrawn");
    expect(offerChangeLine(offers({}))).toBe("");
  });
});
