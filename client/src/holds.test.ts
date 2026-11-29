import { MAGE_HOLD_TICKS, TICK_MS } from "@runic/shared";
import { describe, expect, test } from "vitest";
import { Holds } from "./holds.ts";

describe("Holds", () => {
  test("a held event shows the hold's seconds left, rounded up, until it runs out", () => {
    const holds = new Holds();
    holds.apply({ type: "held", player: "a", ticks: MAGE_HOLD_TICKS }, 1000);
    // 6 ticks of 300 ms is 1.8 s.
    expect(holds.secondsLeft("a", 1000)).toBe(2);
    expect(holds.secondsLeft("a", 1900)).toBe(1);
    expect(holds.secondsLeft("a", 1000 + MAGE_HOLD_TICKS * TICK_MS)).toBe(0);
    expect(holds.secondsLeft("b", 1000)).toBe(0);
  });

  test("a later hold restarts the countdown rather than adding to it", () => {
    const holds = new Holds();
    holds.apply({ type: "held", player: "a", ticks: 6 }, 0);
    holds.apply({ type: "held", player: "a", ticks: 6 }, 900);
    expect(holds.secondsLeft("a", 2600)).toBe(1);
    expect(holds.secondsLeft("a", 2700)).toBe(0);
  });

  test("a player who leaves is forgotten", () => {
    const holds = new Holds();
    holds.apply({ type: "held", player: "a", ticks: 6 }, 0);
    holds.forget("a");
    expect(holds.secondsLeft("a", 0)).toBe(0);
  });

  test("dying ends the hold at once", () => {
    const holds = new Holds();
    holds.apply({ type: "held", player: "a", ticks: 6 }, 0);
    holds.apply({ type: "playerDied", player: "a" }, 300);
    expect(holds.secondsLeft("a", 300)).toBe(0);
  });
});
