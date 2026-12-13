import { TICK_MS } from "@runic/shared";
import { el, POLL_MS, runCommand } from "./adminPage.ts";
import { servedVersion } from "./reconnect.ts";

/** What `/api/admin/status` returns; `lastSaveAt` is milliseconds since the epoch, or null. */
export type ServerStatus = {
  uptimeSeconds: number;
  tick: number;
  lastSaveAt: number | null;
};

/** Ticks per poll window when every tick runs on time. */
const EXPECTED_TICKS = POLL_MS / TICK_MS;
/** Below this share of the expected rate, tick health is flagged. */
const HEALTHY_SHARE = 0.9;

/**
 * Ticks per poll window between two polls, against the expected rate. Undefined with no
 * earlier poll, or after a restart, when the tick count starts again.
 */
export function tickHealth(
  before: Pick<ServerStatus, "uptimeSeconds" | "tick"> | undefined,
  now: Pick<ServerStatus, "uptimeSeconds" | "tick">,
) {
  // A restart resets both counts; the tick count shows one even when the new uptime is higher.
  if (
    !before ||
    now.uptimeSeconds <= before.uptimeSeconds ||
    now.tick < before.tick
  )
    return undefined;
  const perWindow =
    ((now.tick - before.tick) / (now.uptimeSeconds - before.uptimeSeconds)) *
    (POLL_MS / 1000);
  return {
    text: `${perWindow.toFixed(1)} of ${EXPECTED_TICKS.toFixed(1)} ticks/${POLL_MS / 1000}s`,
    // A hair of slack, so a rate rounding to exactly 90% isn't flagged.
    healthy: perWindow >= EXPECTED_TICKS * HEALTHY_SHARE - 1e-9,
  };
}

/** "2h 05m" or "45s". */
function duration(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours) return `${hours}h ${String(minutes).padStart(2, "0")}m`;
  return minutes ? `${minutes}m` : `${Math.floor(seconds)}s`;
}

/** The deploy's version.txt holds its build time in Unix seconds. */
async function buildText() {
  const version = await servedVersion().catch(() => undefined);
  if (!version) return "unknown (no version.txt, as in development)";
  const seconds = Number(version);
  return Number.isFinite(seconds)
    ? `built ${new Date(seconds * 1000).toLocaleString()}`
    : version;
}

/** The Server tab's panel, and how to show each new status. */
export function createServerTab() {
  const stat = (label: string) => {
    const value = el("div", { className: "stat-value", textContent: "…" });
    return [
      value,
      el(
        "div",
        { className: "panel" },
        el("div", { className: "dim", textContent: label }),
        value,
      ),
    ] as const;
  };
  const [uptime, uptimeBox] = stat("Uptime");
  const [health, healthBox] = stat("Tick health");
  const [lastSave, lastSaveBox] = stat("Last save");
  const [version, versionBox] = stat("Version");
  const note = el("p", { className: "dim", role: "status" });
  const saveButton = el("button", { textContent: "Save now" });
  saveButton.onclick = async () => {
    const { ok, refusal, reply } = await runCommand("save", {});
    note.textContent = ok
      ? `Saved ${reply.saved} player${reply.saved === 1 ? "" : "s"} at ${new Date().toLocaleTimeString()}`
      : refusal;
  };
  const restartButton = el("button", {
    className: "danger",
    textContent: "Restart (same build)",
  });
  restartButton.onclick = async () => {
    const sure = confirm(
      "Restart the server on the same build? Players get a 30-second warning in chat, then everyone is saved and drops for a moment.",
    );
    if (!sure) return;
    const { ok, refusal, reply } = await runCommand("restart", {});
    note.textContent = ok
      ? `Restarting in ${reply.restartingInSeconds} seconds. The page reconnects when the server is back.`
      : refusal;
  };
  const panel = el(
    "div",
    { className: "panel", role: "tabpanel" },
    el(
      "div",
      { className: "stats" },
      uptimeBox,
      healthBox,
      lastSaveBox,
      versionBox,
    ),
    el("div", { className: "row" }, saveButton, restartButton),
    note,
  );

  let before: ServerStatus | undefined;
  const show = async (status: ServerStatus) => {
    uptime.textContent = duration(status.uptimeSeconds);
    lastSave.textContent =
      status.lastSaveAt === null
        ? "not yet"
        : new Date(status.lastSaveAt).toLocaleTimeString();
    version.textContent = await buildText();
    // A refresh right after a command or a tab switch is too close to measure a rate over.
    const gap = before ? status.uptimeSeconds - before.uptimeSeconds : Infinity;
    if (gap >= 0 && gap < POLL_MS / 2000) return;
    const measured = tickHealth(before, status);
    before = status;
    health.replaceChildren(
      measured?.text ?? "measuring…",
      measured && !measured.healthy ? " " : "",
      measured && !measured.healthy
        ? el("span", { className: "tag", textContent: "slow" })
        : "",
    );
  };
  return { panel, show };
}
