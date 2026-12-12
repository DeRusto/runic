import { storedToken } from "./login.ts";

/** How often the dashboard reloads its data, with no live push (map #403). */
const POLL_MS = 5000;

type OnlinePlayer = { username: string; dropped: boolean; admin: boolean };

const token = storedToken();
/** The latest online list, which the drawer reads between polls. */
let online: OnlinePlayer[] = [];
/** The account open in the drawer, or null for none. */
let openName: string | null = null;
/** The outcome of the last command run from the drawer, shown under its buttons. */
let note = "";
/** What the drawer and the online table last drew, so a poll with no change leaves keyboard focus alone. */
let drawn = "";
let tableDrawn = "";

const app = document.querySelector<HTMLElement>("#app")!;
const refreshed = document.querySelector<HTMLElement>("#refreshed")!;

/** Replaces the page with one message, for when the dashboard can't be used. */
function showRefusal(message: string) {
  app.replaceChildren(
    Object.assign(document.createElement("p"), { textContent: message }),
  );
  const back = Object.assign(document.createElement("a"), {
    href: "/",
    textContent: "Go to the game",
  });
  app.append(back);
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
) {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
}

const tabs = el("div", { id: "tabs", role: "tablist" });
const onlinePanel = el("div", { className: "panel", role: "tabpanel" });
const drawer = el(
  "aside",
  { id: "drawer", className: "panel", ariaLabel: "Player" },
  el("p", { className: "dim", textContent: "Pick a player" }),
);

function buildShell() {
  // The broadcast box and the other tabs arrive with their own issues.
  for (const [label, enabled] of [
    ["Online", true],
    ["All accounts", false],
    ["Server", false],
  ] as const) {
    tabs.append(
      el("button", {
        role: "tab",
        textContent: label,
        disabled: !enabled,
        ariaSelected: String(enabled),
      }),
    );
  }
  app.replaceChildren(
    el(
      "div",
      { id: "content" },
      el("div", { id: "broadcast" }),
      tabs,
      onlinePanel,
    ),
    drawer,
  );
}

function showOnline(players: OnlinePlayer[]) {
  const key = JSON.stringify(players);
  if (key === tableDrawn) return;
  tableDrawn = key;
  tabs.firstElementChild!.textContent = `Online (${players.length})`;
  if (players.length === 0) {
    onlinePanel.replaceChildren(
      el("p", { className: "dim", textContent: "Nobody is online." }),
    );
    return;
  }
  const rows = players.map(({ username, dropped, admin }) =>
    el(
      "tr",
      {},
      el(
        "td",
        {},
        el("button", {
          className: "name",
          textContent: username,
          onclick: () => openDrawer(username),
        }),
        admin ? " " : "",
        admin ? el("span", { className: "tag", textContent: "admin" }) : "",
      ),
      el(
        "td",
        {},
        dropped
          ? el("span", { className: "tag", textContent: "connection dropped" })
          : "online",
      ),
    ),
  );
  onlinePanel.replaceChildren(
    el(
      "table",
      {},
      el(
        "tr",
        {},
        el("th", { textContent: "Player" }),
        el("th", { textContent: "Status" }),
      ),
      ...rows,
    ),
  );
}

function openDrawer(username: string) {
  openName = username;
  note = "";
  showDrawer();
}

/** Draws the open account: its status, and Kick unless it is an admin or offline. */
function showDrawer() {
  const player = online.find((other) => other.username === openName);
  const key = JSON.stringify([openName, player, note]);
  if (key === drawn) return;
  drawn = key;
  if (!openName) {
    drawer.replaceChildren(
      el("p", { className: "dim", textContent: "Pick a player" }),
    );
    return;
  }
  const status = !player
    ? "offline"
    : player.dropped
      ? "online, connection dropped"
      : "online";
  const actions = player?.admin
    ? el("p", {
        className: "dim",
        textContent:
          "Admins can only be changed from the server's command line.",
      })
    : player
      ? el("button", {
          textContent: "Kick",
          onclick: () => kick(player.username),
        })
      : "";
  drawer.replaceChildren(
    el(
      "div",
      { className: "drawer-head" },
      el("h2", { textContent: openName }),
      el("button", {
        textContent: "×",
        ariaLabel: "Close",
        onclick: () => {
          openName = null;
          showDrawer();
        },
      }),
    ),
    el("p", { textContent: status }),
    actions,
    el("p", { className: "dim", role: "status", textContent: note }),
  );
}

async function kick(username: string) {
  const res = await fetch("/api/admin/kick", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ username }),
  }).catch(() => null);
  const body = await res?.json().catch(() => null);
  note = res?.ok
    ? `Kicked ${username}.`
    : (body?.message ?? "Can't reach the server; try again.");
  if (openName === username) showDrawer();
  await refresh();
}

/** Loads the online list; false once the dashboard has been refused. */
async function refresh() {
  const res = await fetch("/api/admin/online", {
    headers: { authorization: `Bearer ${token}` },
  }).catch(() => null);
  if (res?.status === 401) {
    showRefusal("Log in to the game first, then come back.");
    return false;
  }
  if (res?.status === 403) {
    showRefusal("This account is not an admin.");
    return false;
  }
  // A proxy's error page can arrive with a 200, so the body is checked too.
  const players: unknown = res?.ok ? await res.json().catch(() => null) : null;
  if (!Array.isArray(players)) {
    refreshed.textContent = "Can't reach the server; retrying";
    return true;
  }
  if (!tabs.isConnected) buildShell();
  online = players;
  showOnline(players);
  showDrawer();
  refreshed.textContent = `Refreshed ${new Date().toLocaleTimeString()}`;
  return true;
}

if (!token) showRefusal("Log in to the game first, then come back.");
else if (await refresh()) {
  const poll = setInterval(async () => {
    if (!(await refresh())) clearInterval(poll);
  }, POLL_MS);
}
