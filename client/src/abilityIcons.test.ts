import { COMBAT_SPELLS, PRAYERS, UTILITY_SPELLS } from "@runic/shared";
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

const ICONS_DIR = "client/public/ability-icons";

test("every prayer and spell has a distinct, credited PNG for its icon", () => {
  const ids = [
    ...Object.keys(PRAYERS),
    ...Object.keys(COMBAT_SPELLS),
    ...Object.keys(UTILITY_SPELLS),
  ];
  const expected = ids.map((id) => `${id}.png`).sort();
  expect(
    readdirSync(ICONS_DIR)
      .filter((file) => file.endsWith(".png"))
      .sort(),
  ).toEqual(expected);

  const licence = readFileSync(`${ICONS_DIR}/LICENSE.txt`, "utf8");
  const contents = new Set<string>();
  for (const file of expected) {
    const png = readFileSync(`${ICONS_DIR}/${file}`);
    expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([72, 72]);
    expect(licence).toContain(`${file} from PNG/`);
    contents.add(png.toString("base64"));
  }
  expect(contents.size).toBe(expected.length);
});
