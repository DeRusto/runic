import {
  drawer,
  onCommandRun,
  openDrawer,
  openName,
  showDrawer,
  showInspection,
} from "./adminDrawer.ts";
import { MAX_CHAT_LENGTH } from "@runic/shared";
import {
  adminGet,
  el,
  POLL_MS,
  runCommand,
  token,
  type AccountRow,
} from "./adminPage.ts";
import { createServerTab } from "./adminServerTab.ts";
import { lastOnlineText } from "./lastOnline.ts";

type OnlinePlayer = { username: string; dropped: boolean; admin: boolean };
type Tab = "online" | "accounts" | "server";

const app = document.querySelector<HTMLElement>("#app")!;
const refreshed = document.querySelector<HTMLElement>("#refreshed")!;

let tab: Tab = "online";
/** What each table last drew, so a poll with no change leaves keyboard focus alone. */
const tableDrawn = new Map<HTMLElement, string>();

/** Replaces the page with one message, for when the dashboard can't be used. */
function showRefusal(message: string) {
  app.replaceChildren(
    el("p", { textContent: message }),
    el("a", { href: "/", textContent: "Go to the game" }),
  );
}

const tabs = el("div", { id: "tabs", role: "tablist" });
const onlinePanel = el("div", { className: "panel", role: "tabpanel" });
const search = el("input", {
  type: "search",
  placeholder: "Search accounts",
  ariaLabel: "Search accounts",
  oninput: () => void refresh(),
});
const accountsTable = el("div");
const accountsPanel = el(
  "div",
  { className: "panel", role: "tabpanel" },
  search,
  accountsTable,
);
const serverTab = createServerTab();
const tabButtons = {
  online: el("button", { role: "tab", textContent: "Online" }),
  accounts: el("button", { role: "tab", textContent: "All accounts" }),
  server: el("button", { role: "tab", textContent: "Server" }),
};

function selectTab(chosen: Tab) {
  tab = chosen;
  for (const [name, button] of Object.entries(tabButtons))
    button.ariaSelected = String(name === tab);
  onlinePanel.hidden = tab !== "online";
  accountsPanel.hidden = tab !== "accounts";
  serverTab.panel.hidden = tab !== "server";
  void refresh();
}

/** The box that puts a line in every online player's chat box. */
function broadcastBox() {
  const input = el("input", {
    ariaLabel: "Broadcast message",
    placeholder: "Message every player's chat box",
    maxLength: MAX_CHAT_LENGTH,
    autocomplete: "off",
  });
  const note = el("p", { className: "dim", role: "status" });
  const form = el(
    "form",
    { className: "row" },
    input,
    el("button", { textContent: "Broadcast" }),
  );
  form.onsubmit = async (event) => {
    event.preventDefault();
    const message = input.value;
    const { ok, refusal } = await runCommand("broadcast", { message });
    // Typing while it sent starts the next message, so that stays.
    if (ok && input.value === message) input.value = "";
    note.textContent = ok
      ? `Sent at ${new Date().toLocaleTimeString()}`
      : refusal;
  };
  return el(
    "section",
    { id: "broadcast", className: "panel", ariaLabel: "Broadcast" },
    el("h2", { textContent: "Broadcast" }),
    form,
    note,
  );
}

function buildShell() {
  for (const [name, button] of Object.entries(tabButtons)) {
    button.onclick = () => selectTab(name as Tab);
    tabs.append(button);
  }
  app.replaceChildren(
    el(
      "div",
      { id: "content" },
      broadcastBox(),
      tabs,
      onlinePanel,
      accountsPanel,
      serverTab.panel,
    ),
    drawer,
  );
  selectTab(tab);
}

const nameButton = (username: string) =>
  el("button", {
    className: "name",
    textContent: username,
    onclick: () => openDrawer(username),
  });
const tag = (text: string) =>
  el("span", { className: "tag", textContent: text });

/** Draws a table into `panel`, or `empty` when it has no rows, only if it changed. */
function showTable(
  panel: HTMLElement,
  data: unknown,
  headings: string[],
  rows: HTMLTableRowElement[],
  empty: string,
) {
  const key = JSON.stringify(data);
  if (tableDrawn.get(panel) === key) return;
  tableDrawn.set(panel, key);
  panel.replaceChildren(
    rows.length === 0
      ? el("p", { className: "dim", textContent: empty })
      : el(
          "table",
          {},
          el(
            "tr",
            {},
            ...headings.map((text) => el("th", { textContent: text })),
          ),
          ...rows,
        ),
  );
}

function showOnline(players: OnlinePlayer[]) {
  tabButtons.online.textContent = `Online (${players.length})`;
  const rows = players.map(({ username, dropped, admin }) =>
    el(
      "tr",
      {},
      el(
        "td",
        {},
        nameButton(username),
        admin ? " " : "",
        admin ? tag("admin") : "",
      ),
      el("td", {}, dropped ? tag("connection dropped") : "online"),
    ),
  );
  showTable(
    onlinePanel,
    players,
    ["Player", "Status"],
    rows,
    "Nobody is online.",
  );
}

function showAccounts(accounts: AccountRow[]) {
  const now = Date.now();
  const rows = accounts.map((account) => {
    const { username, online, cutOff, admin } = account;
    const { text, title } = lastOnlineText(account, now);
    return el(
      "tr",
      {},
      el(
        "td",
        {},
        nameButton(username),
        admin ? " " : "",
        admin ? tag("admin") : "",
      ),
      el(
        "td",
        {},
        online ? "online" : "offline",
        cutOff ? " " : "",
        cutOff ? tag("cut off") : "",
      ),
      el("td", { className: "last-online", title: title ?? "" }, text),
    );
  });
  showTable(
    accountsTable,
    accounts,
    ["Account", "Status", "Last online"],
    rows,
    "No accounts match.",
  );
  // In place, so a relative time moving on never rebuilds the table under keyboard focus.
  const cells = accountsTable.querySelectorAll<HTMLElement>("td.last-online");
  accounts.forEach((account, index) => {
    const { text, title } = lastOnlineText(account, now);
    const cell = cells[index];
    if (!cell) return;
    cell.textContent = text;
    cell.title = title ?? "";
  });
}

/** The body of a GET, or null if it failed or isn't a list (a proxy's error page can arrive with a 200). */
async function listFrom(res: Response | null) {
  const body: unknown = res?.ok ? await res.json().catch(() => null) : null;
  return Array.isArray(body) ? body : null;
}

const accountsMatching = (text: string) =>
  adminGet(`accounts?search=${encodeURIComponent(text)}`).then(listFrom);

let latestRefresh = 0;

/** Loads what the page shows; false once the dashboard has been refused. */
async function refresh() {
  const refreshId = ++latestRefresh;
  const inspectedName = openName;
  const res = await adminGet("online");
  if (refreshId !== latestRefresh) return true;
  if (res?.status === 401) {
    showRefusal("Log in to the game first, then come back.");
    return false;
  }
  if (res?.status === 403) {
    showRefusal("This account is not an admin.");
    return false;
  }
  const [players, accounts, opened, status, inspection] = await Promise.all([
    listFrom(res),
    tab === "accounts" ? accountsMatching(search.value) : null,
    inspectedName ? accountsMatching(inspectedName) : null,
    tab === "server"
      ? adminGet("status").then((reply) => (reply?.ok ? reply.json() : null))
      : null,
    inspectedName
      ? adminGet(`inspect?username=${encodeURIComponent(inspectedName)}`).then(
          (reply) => (reply?.ok ? reply.json() : undefined),
        )
      : undefined,
  ]);
  // A previous refresh can belong to an earlier opening of the same drawer.
  if (refreshId !== latestRefresh) return true;
  if (!players) {
    refreshed.textContent = "Can't reach the server; retrying";
    return true;
  }
  if (!tabs.isConnected) buildShell();
  showOnline(players);
  if (accounts) showAccounts(accounts);
  if (status) await serverTab.show(status);
  if (refreshId !== latestRefresh) return true;
  if (inspectedName && inspectedName === openName) {
    const lower = inspectedName.toLowerCase();
    const row = (opened as AccountRow[] | null)?.find(
      (account) => account.username.toLowerCase() === lower,
    );
    const dropped = players.some(
      (player: OnlinePlayer) =>
        player.username === row?.username && player.dropped,
    );
    showDrawer(opened ? (row ? { ...row, dropped } : null) : undefined);
    showInspection(inspection);
  } else if (!openName) showDrawer(undefined);
  refreshed.textContent = `Refreshed ${new Date().toLocaleTimeString()}`;
  return true;
}

onCommandRun(refresh);
if (!token) showRefusal("Log in to the game first, then come back.");
else if (await refresh()) {
  const poll = setInterval(async () => {
    if (!(await refresh())) clearInterval(poll);
  }, POLL_MS);
}
