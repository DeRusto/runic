import { expect, test } from "vitest";
import { PlayerCounts, PlayerTimers } from "./playerTimers.ts";

test("a timer runs for its player and thing from the tick it starts until its length is up", () => {
  const timers = new PlayerTimers();
  timers.start("ada", "fish", 10, 5);
  expect(
    [10, 14, 15].map((tick) => timers.running("ada", "fish", tick)),
  ).toEqual([true, true, false]);
});

test("a timer holds for its own player and thing only", () => {
  const timers = new PlayerTimers();
  timers.start("ada", "fish", 10, 5);
  expect(timers.running("bo", "fish", 11)).toBe(false);
  expect(timers.running("ada", "gem", 11)).toBe(false);
});

test("starting a timer again restarts it from that tick", () => {
  const timers = new PlayerTimers();
  timers.start("ada", "fish", 10, 5);
  timers.start("ada", "fish", 14, 5);
  expect(timers.running("ada", "fish", 18)).toBe(true);
  expect(timers.running("ada", "fish", 19)).toBe(false);
});

test("a timer that has run out is forgotten, so the map doesn't grow without end", () => {
  const timers = new PlayerTimers();
  timers.start("ada", "fish", 10, 5);
  timers.start("bo", "gem", 10, 50);
  timers.forgetEnded(15);
  expect(timers.size).toBe(1);
});

test("a count goes up for its own player and thing only, and starts again from 0 once forgotten", () => {
  const counts = new PlayerCounts();
  counts.add("ada", "drunk", 10, 5);
  counts.add("ada", "drunk", 11, 5);
  counts.add("bo", "drunk", 11, 5);
  expect(counts.count("ada", "drunk", 12)).toBe(2);
  expect(counts.count("ada", "odo", 12)).toBe(0);
  expect(counts.count("bo", "drunk", 12)).toBe(1);

  counts.forget("ada", "drunk");
  expect(counts.count("ada", "drunk", 12)).toBe(0);
  expect(counts.size).toBe(1);
});

test("a count lasts its window from the last time it went up, then starts again from 0", () => {
  const counts = new PlayerCounts();
  counts.add("ada", "drunk", 10, 5);
  counts.add("ada", "drunk", 14, 5);
  expect(counts.count("ada", "drunk", 18)).toBe(2);
  expect(counts.count("ada", "drunk", 19)).toBe(0);

  counts.add("ada", "drunk", 19, 5);
  expect(counts.count("ada", "drunk", 19)).toBe(1);
});

test("a count whose window has run out is forgotten, so the map holds only live counts", () => {
  const counts = new PlayerCounts();
  counts.add("ada", "drunk", 10, 5);
  counts.add("bo", "drunk", 10, 50);
  counts.forgetEnded(15);
  expect(counts.size).toBe(1);
  expect(counts.count("bo", "drunk", 15)).toBe(1);
});
