import { CURIOS, ITEMS } from "@runic/shared";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { describe, expect, test, vi } from "vitest";
import { chatItems, colouredNames, iconUrl } from "./itemIcons.ts";

const ICONS_DIR = "client/public/icons";
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47];

test("a curio shows the committed icon it borrows (#382)", () => {
  for (const curio of Object.keys(CURIOS)) {
    const [, file] = iconUrl(curio).split("/icons/");
    expect(file).not.toBe(`${curio}.png`);
    expect(
      [...readFileSync(`${ICONS_DIR}/${file}`).subarray(0, 4)],
      curio,
    ).toEqual(PNG_SIGNATURE);
  }
});

test("an improved item shows its common form's icon", () => {
  expect(iconUrl("copperChestplate:rare:avoidance")).toBe(
    iconUrl("copperChestplate"),
  );
});

describe("coloured names", () => {
  vi.stubGlobal("document", {
    createElement: () => ({ className: "", textContent: "" }),
  });
  /** A part as `[class]text`, or the plain text. */
  const shown = (parts: ReturnType<typeof colouredNames>) =>
    parts.map((part) =>
      typeof part === "string"
        ? part
        : `[${part.className}]${part.textContent}`,
    );

  test("an improved item's name takes its Quality's colour, and a common one stays plain (spec §5)", () => {
    expect(
      shown(
        colouredNames("You make a Copper sword of Might!", [
          "copperSword:uncommon:might",
        ]),
      ),
    ).toEqual(["You make a ", "[uncommon]Copper sword of Might", "!"]);
    expect(shown(colouredNames("Copper sword (1)", ["copperSword"]))).toEqual([
      "Copper sword (1)",
    ]);
  });

  test("each name in a pile takes its own item's colour, in order", () => {
    expect(
      shown(
        colouredNames(
          "Copper sword (1)\nCopper sword of Might (1)\nCopper sword of Might (1)",
          [
            "copperSword",
            "copperSword:rare:might",
            "copperSword:uncommon:might",
          ],
        ),
      ),
    ).toEqual([
      "Copper sword (1)\n",
      "[rare]Copper sword of Might",
      " (1)\n",
      "[uncommon]Copper sword of Might",
      " (1)",
    ]);
  });
});

describe("chat items", () => {
  vi.stubGlobal("document", {
    createElement: () => ({ className: "", textContent: "" }),
  });
  const shown = (parts: ReturnType<typeof chatItems>) =>
    parts.map((part) =>
      typeof part === "string"
        ? part
        : `<${part.className}>${part.textContent}`,
    );

  test("each named item is a bold tag, brackets and all, coloured by its Quality", () => {
    expect(
      shown(
        chatItems("You burn the [Cooked perch]. A [Iron sword of Might]!", [
          "cookedPerch",
          "ironSword:rare:might",
        ]),
      ),
    ).toEqual([
      "You burn the ",
      "<item-tag>[Cooked perch]",
      ". A ",
      "<item-tag rare>[Iron sword of Might]",
      "!",
    ]);
  });

  test("brackets the line wasn't told about stay plain text", () => {
    expect(shown(chatItems("bob: look at my [Copper ore]", []))).toEqual([
      "bob: look at my [Copper ore]",
    ]);
  });
});

describe("the committed icons", () => {
  const pngs = readdirSync(ICONS_DIR).filter((file) => file.endsWith(".png"));

  test("cover every item but the curios, the workbench's cloak and the five tools (spec §7)", () => {
    expect(pngs.sort()).toEqual(
      [
        ...Object.keys(ITEMS).filter((id) => !Object.hasOwn(CURIOS, id)),
        "gossamerCloak",
        "pickaxe",
        "hammer",
        "axe",
        "rod",
        "tinderbox",
      ]
        .map((id) => `${id}.png`)
        .sort(),
    );
  });

  test("each is the file iconUrl names, and a real PNG", () => {
    for (const id of Object.keys(ITEMS)) {
      const [, file] = iconUrl(id).split("/icons/");
      expect([...readFileSync(`${ICONS_DIR}/${file}`).subarray(0, 4)]).toEqual(
        PNG_SIGNATURE,
      );
    }
  });

  test("average under 17 KB an icon, so the set grows only with its count", () => {
    const bytes = pngs.reduce(
      (total, file) => total + statSync(`${ICONS_DIR}/${file}`).size,
      0,
    );
    expect(bytes / pngs.length).toBeLessThan(17_000);
  });

  // shortcut: spot-checks the single icons; the tiered sets are named per pack in prose, so derive from render-icons' tables if attribution drifts.
  test("the licence copy names Craftpix single icons with their numbers in the pack", () => {
    const licence = readFileSync(`${ICONS_DIR}/LICENSE.txt`, "utf8");
    for (const id of [
      "emberiteSword",
      "copperOre",
      "ironOre",
      "emberiteOre",
      "tin",
      "cinderglass",
      "heartflame",
      "runeEssence",
      "hollowEssence",
      "pickaxe",
      "emberbone",
      "bones",
      "heavyBones",
      "feather",
      "berry",
      "herb",
      "spiderSilk",
      "mightPotion",
      "avoidancePotion",
    ])
      expect(licence).toContain(`${id}.png (`);
    expect(licence).toContain("https://craftpix.net/file-licenses/");
  });
});
