/** How long a restart warns players before the server goes down (map #403). */
export const RESTART_WARNING_SECONDS = 30;
/** The seconds left at which the countdown posts another line after its first. */
const LATER_WARNINGS_SECONDS = [10, 5];

/**
 * A restart counts down in chat lines, then calls `shutdown`, which saves everyone and
 * exits for the host to start the same build again. At most one runs at a time, and
 * there is no cancel from the dashboard.
 */
export function createRestart(shutdown: () => unknown) {
  let timers: ReturnType<typeof setTimeout>[] = [];
  return {
    /** Starts the countdown, saying each warning with `say`; false if one is already running. */
    start(say: (line: string) => void) {
      if (timers.length) return false;
      const warn = (left: number) =>
        say(`Server restarting in ${left} seconds`);
      warn(RESTART_WARNING_SECONDS);
      timers = LATER_WARNINGS_SECONDS.map((left) =>
        setTimeout(() => warn(left), (RESTART_WARNING_SECONDS - left) * 1000),
      );
      timers.push(setTimeout(shutdown, RESTART_WARNING_SECONDS * 1000));
      return true;
    },
    /** Stops a running countdown, for a shutdown that comes some other way first. */
    cancel() {
      timers.forEach(clearTimeout);
      timers = [];
    },
  };
}

export type Restart = ReturnType<typeof createRestart>;
