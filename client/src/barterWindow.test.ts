import { describe, expect, test } from "vitest";
import { barterLines } from "./barterWindow.ts";

const jory = {
  gives: ["oakLog", "tin"],
  giveCounts: [5, 5],
  gets: ["rope", "coal"],
  getCounts: [1, 2],
};

describe("barterLines", () => {
  test("should list each swap as what the player gives for what Jory gives", () => {
    const lines = barterLines(jory, { inventory: [], inventoryCounts: [] });
    expect(lines.map(({ text }) => text)).toEqual([
      "5 × Oak log for 1 × Rope",
      "5 × Tin for 2 × Coal",
    ]);
  });

  test("should give the reason a swap is refused when the player holds too few", () => {
    const lines = barterLines(jory, {
      inventory: ["oakLog", "tin"],
      inventoryCounts: [5, 4],
    });
    expect(lines.map(({ refusal }) => refusal)).toEqual([
      undefined,
      "You need 5 × Tin for that swap.",
    ]);
  });

  test("should name each side's item, for its icon", () => {
    const [line] = barterLines(jory, { inventory: [], inventoryCounts: [] });
    expect(line).toMatchObject({ give: "oakLog", get: "rope" });
  });
});
