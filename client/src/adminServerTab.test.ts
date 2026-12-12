import { TICK_MS } from "@runic/shared";
import { expect, test } from "vitest";
import { tickHealth } from "./adminServerTab.ts";

const EXPECTED = 5000 / TICK_MS;

test("a server ticking on time reads its full rate per 5 seconds, and healthy", () => {
  const health = tickHealth(
    { uptimeSeconds: 100, tick: 1000 },
    { uptimeSeconds: 105, tick: 1000 + EXPECTED },
  );
  expect(health).toEqual({
    text: `${EXPECTED.toFixed(1)} of ${EXPECTED.toFixed(1)} ticks/5s`,
    healthy: true,
  });
});

test("a rate is scaled to 5 seconds whatever the gap between polls", () => {
  const health = tickHealth(
    { uptimeSeconds: 100, tick: 0 },
    { uptimeSeconds: 110, tick: 2 * EXPECTED },
  );
  expect(health?.text).toBe(
    `${EXPECTED.toFixed(1)} of ${EXPECTED.toFixed(1)} ticks/5s`,
  );
});

test("under 90% of the expected rate is flagged", () => {
  const at = (ratio: number) =>
    tickHealth(
      { uptimeSeconds: 0, tick: 0 },
      { uptimeSeconds: 5, tick: EXPECTED * ratio },
    )?.healthy;
  expect(at(0.9)).toBe(true);
  expect(at(0.89)).toBe(false);
});

test("with no earlier poll, or after a restart, there is nothing to compare", () => {
  const now = { uptimeSeconds: 3, tick: 10 };
  expect(tickHealth(undefined, now)).toBeUndefined();
  expect(tickHealth({ uptimeSeconds: 500, tick: 1600 }, now)).toBeUndefined();
});

test("a restart between polls counts as one even when the new uptime is higher", () => {
  expect(
    tickHealth({ uptimeSeconds: 2, tick: 6 }, { uptimeSeconds: 4, tick: 3 }),
  ).toBeUndefined();
});
