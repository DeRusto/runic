import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createRestart } from "./restart.ts";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

/** A restart whose lines and shutdown are recorded instead of sent. */
function recordedRestart() {
  const said: string[] = [];
  const shutdown = vi.fn();
  const restart = createRestart(shutdown);
  return { said, shutdown, restart, say: (line: string) => said.push(line) };
}

test("a restart warns at 30, 10 and 5 seconds, then shuts down at 30", () => {
  const { said, shutdown, restart, say } = recordedRestart();
  expect(restart.start(say)).toBe(true);
  expect(said).toEqual(["Server restarting in 30 seconds"]);

  vi.advanceTimersByTime(20_000);
  expect(said.at(-1)).toBe("Server restarting in 10 seconds");
  vi.advanceTimersByTime(5_000);
  expect(said.at(-1)).toBe("Server restarting in 5 seconds");
  expect(shutdown).not.toHaveBeenCalled();

  vi.advanceTimersByTime(5_000);
  expect(said).toHaveLength(3);
  expect(shutdown).toHaveBeenCalledOnce();
});

test("a second restart during the countdown is refused and changes nothing", () => {
  const { said, shutdown, restart, say } = recordedRestart();
  restart.start(say);
  vi.advanceTimersByTime(10_000);
  expect(restart.start(say)).toBe(false);
  vi.advanceTimersByTime(20_000);
  expect(said).toHaveLength(3);
  expect(shutdown).toHaveBeenCalledOnce();
});

test("cancelling, as a shutdown from elsewhere does, stops the countdown", () => {
  const { said, shutdown, restart, say } = recordedRestart();
  restart.start(say);
  restart.cancel();
  vi.advanceTimersByTime(60_000);
  expect(said).toHaveLength(1);
  expect(shutdown).not.toHaveBeenCalled();
});
