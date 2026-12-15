import {
  isValidPassword,
  MAX_CHAT_LENGTH,
  MAX_PASSWORD_LENGTH,
  PASSWORD_RULE,
} from "@runic/shared";
import { inspectionBlock, type Inspection } from "./adminInspection.ts";
import { el, runCommand, type AccountRow } from "./adminPage.ts";
import { lastOnlineText } from "./lastOnline.ts";

/** The account the drawer shows, with whether its connection has dropped. */
export type DrawerAccount = AccountRow & { dropped: boolean };

export const drawer = el("aside", {
  id: "drawer",
  className: "panel",
  ariaLabel: "Player",
});

/** The account open in the drawer, or null for none. */
export let openName: string | null = null;
/** The outcome of the last command run from the drawer. Set in place, so it never wipes a typed password. */
const noteLine = el("p", { className: "dim", role: "status" });
/** The read-only block under the actions. Drawn apart from them, so a live player's state changing every poll never wipes a typed message or password. */
const inspectionHolder = el("div");
let inspectionDrawn = "";
/** What the drawer last drew, so a poll with no change leaves keyboard focus alone. */
let drawn: string | undefined;
/** Reloads the page's data after a command, set by the page. */
let afterCommand = async () => {};

export const onCommandRun = (reload: () => Promise<unknown>) => {
  afterCommand = async () => void (await reload());
};

export function openDrawer(username: string | null) {
  openName = username;
  noteLine.textContent = "";
  showInspection(undefined);
  void afterCommand();
}

async function command(
  name: string,
  username: string,
  done: string,
  extra: object = {},
) {
  const { ok, refusal } = await runCommand(name, { username, ...extra });
  noteLine.textContent = ok ? done : refusal;
  await afterCommand();
  return ok;
}

/** A one-way line to an online player's chat box, which they can't reply to. */
function messageForm(username: string) {
  const input = el("input", {
    autocomplete: "off",
    ariaLabel: "Private message",
    placeholder: `Message ${username}`,
    maxLength: MAX_CHAT_LENGTH,
  });
  const form = el(
    "form",
    { className: "row" },
    input,
    el("button", { textContent: "Send" }),
  );
  form.onsubmit = async (event) => {
    event.preventDefault();
    const message = input.value;
    const ok = await command("message", username, "Sent.", { message });
    // Typing while it sent starts the next message, so that stays.
    if (ok && input.value === message) input.value = "";
  };
  return form;
}

function passwordForm(username: string) {
  const input = el("input", {
    type: "text",
    autocomplete: "off",
    ariaLabel: "New password",
    placeholder: "New password",
    maxLength: MAX_PASSWORD_LENGTH,
  });
  const form = el(
    "form",
    { className: "row" },
    input,
    el("button", { textContent: "Reset password" }),
  );
  form.onsubmit = (event) => {
    event.preventDefault();
    if (!isValidPassword(input.value)) {
      noteLine.textContent = PASSWORD_RULE;
      return;
    }
    void command(
      "reset-password",
      username,
      `Reset ${username}'s password. Their old logins are signed out.`,
      { password: input.value },
    );
  };
  return form;
}

function actionsFor(account: DrawerAccount) {
  const { username } = account;
  if (account.admin)
    return [
      el("p", {
        className: "dim",
        textContent:
          "Admins can only be changed from the server's command line.",
      }),
    ];
  return [
    el(
      "div",
      { className: "row" },
      account.online
        ? el("button", {
            textContent: "Kick",
            onclick: () => command("kick", username, `Kicked ${username}.`),
          })
        : "",
      account.cutOff
        ? el("button", {
            textContent: "Restore",
            onclick: () =>
              command("restore", username, `Restored ${username}.`),
          })
        : el("button", {
            className: "danger",
            textContent: "Cut off",
            onclick: () =>
              command(
                "cut-off",
                username,
                `Cut off ${username}${account.online ? " and kicked their player" : ""}.`,
              ),
          }),
    ),
    account.online ? messageForm(username) : "",
    passwordForm(username),
  ];
}

const lastOnlineLine = el("p", { className: "dim" });

/** Draws the open account, or "Pick a player"; null for no such account, undefined while it loads. */
export function showDrawer(account: DrawerAccount | null | undefined) {
  // Updated in place, so its relative time moving on never rebuilds the drawer under a typed password.
  const lastOnline = account && lastOnlineText(account, Date.now());
  lastOnlineLine.hidden = !lastOnline;
  lastOnlineLine.textContent = lastOnline
    ? `Last online: ${lastOnline.text}`
    : "";
  lastOnlineLine.title = lastOnline?.title ?? "";
  const key = JSON.stringify([openName, account]);
  if (key === drawn) return;
  drawn = key;
  if (!openName) {
    drawer.replaceChildren(
      el("p", { className: "dim", textContent: "Pick a player" }),
    );
    return;
  }
  const status =
    account === undefined
      ? "Loading…"
      : account === null
        ? "no such account"
        : !account.online
          ? "offline"
          : account.dropped
            ? "online, connection dropped"
            : "online";
  drawer.replaceChildren(
    el(
      "div",
      { className: "drawer-head" },
      el("h2", { textContent: openName }),
      el("button", {
        textContent: "×",
        ariaLabel: "Close",
        onclick: () => openDrawer(null),
      }),
    ),
    el(
      "p",
      {},
      status,
      account?.cutOff ? " · " : "",
      account?.cutOff
        ? el("span", { className: "tag", textContent: "cut off" })
        : "",
    ),
    lastOnlineLine,
    ...(account ? actionsFor(account) : []),
    noteLine,
    inspectionHolder,
  );
}

/** Draws the open account's skills, gear, inventory and bank; undefined while they load. */
export function showInspection(inspection: Inspection | undefined) {
  const key = JSON.stringify(inspection ?? null);
  if (key === inspectionDrawn) return;
  inspectionDrawn = key;
  inspectionHolder.replaceChildren(
    inspection ? inspectionBlock(inspection) : "",
  );
}
