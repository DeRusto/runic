import { expect, test } from "vitest";
import { lastOnlineText } from "./lastOnline.ts";

const NOW = new Date("2026-12-15T12:00:00.000Z").getTime();
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

test("an online account reads Online now, with no hover time", () => {
  expect(lastOnlineText({ online: true, lastOnlineAt: null }, NOW)).toEqual({
    text: "Online now",
  });
});

test("an account with no recorded time reads Unknown", () => {
  expect(lastOnlineText({ online: false, lastOnlineAt: null }, NOW)).toEqual({
    text: "Unknown",
  });
});

test.each([
  [10_000, "Just now"],
  [MINUTE, "1 minute ago"],
  [5 * MINUTE, "5 minutes ago"],
  [HOUR, "1 hour ago"],
  [3 * HOUR, "3 hours ago"],
  [DAY, "1 day ago"],
  [2 * DAY, "2 days ago"],
  [45 * DAY, "45 days ago"],
])("an account last online %i ms ago reads %s", (gap, text) => {
  expect(
    lastOnlineText({ online: false, lastOnlineAt: ago(gap) }, NOW).text,
  ).toBe(text);
});

test("the hover text is the exact date and time", () => {
  const at = ago(3 * HOUR);
  expect(lastOnlineText({ online: false, lastOnlineAt: at }, NOW).title).toBe(
    new Date(at).toLocaleString(),
  );
});

test("a time in the future (clock skew) reads Just now", () => {
  expect(
    lastOnlineText({ online: false, lastOnlineAt: ago(-HOUR) }, NOW).text,
  ).toBe("Just now");
});
