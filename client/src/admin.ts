import { storedToken } from "./login.ts";

/** How often the dashboard reloads its data, with no live push (map #403). */
const POLL_MS = 5000;

type OnlinePlayer = { username: string; dropped: boolean };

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
  tabs.firstElementChild!.textContent = `Online (${players.length})`;
  if (players.length === 0) {
    onlinePanel.replaceChildren(
      el("p", { className: "dim", textContent: "Nobody is online." }),
    );
    return;
  }
  const rows = players.map(({ username, dropped }) =>
    el(
      "tr",
      {},
      el("td", {}, el("button", { className: "name", textContent: username })),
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

/** Loads the online list; false once the dashboard has been refused. */
async function refresh(token: string) {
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
  showOnline(players);
  refreshed.textContent = `Refreshed ${new Date().toLocaleTimeString()}`;
  return true;
}

const token = storedToken();
if (!token) showRefusal("Log in to the game first, then come back.");
else if (await refresh(token)) {
  const poll = setInterval(async () => {
    if (!(await refresh(token))) clearInterval(poll);
  }, POLL_MS);
}
