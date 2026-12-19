import {
  CHAT,
  EVENTS,
  levelFor,
  levelProgress,
  maxPrayerPoints,
  MAX_CHAT_LENGTH,
  MAX_CHAT_LINE_LENGTH,
  MAX_LEVEL,
  PRIVATE_LINE,
  SERVER_LINE,
  SKILLS,
  xpForLevel,
  type ChatLine,
  type TileKind,
  type WorldEvent,
} from "@runic/shared";
import { showCharacterSheet, type OpenMenu } from "./characterSheet.ts";
import { xpTip } from "./numberText.ts";
import { showAbilityBar } from "./abilityBar.ts";
import { showBankWindow } from "./bankWindow.ts";
import { showTradeWindow } from "./tradeWindow.ts";
import { showBarterWindow } from "./barterWindow.ts";
import { showInventory } from "./inventorySlots.ts";
import type { WorldConnection } from "./players.ts";
import { createInventoryClicks } from "./slotTakeover.ts";
import { createSpellPrayerControls } from "./spellPrayerControls.ts";
import { showStoreWindow } from "./storeWindow.ts";
import { addTip } from "./tooltip.ts";

const MAX_CHAT_LINES = 200;

const chatLines = document.getElementById("chat-lines")!;

/** Adds a line to the chat box from its text and coloured names. It's other players' words, so only ever text nodes, never HTML. */
export function printChatLine(...parts: (string | Node)[]) {
  const row = document.createElement("div");
  row.append(...parts);
  chatLines.append(row);
  if (chatLines.childElementCount > MAX_CHAT_LINES)
    chatLines.firstElementChild!.remove();
  chatLines.scrollTop = chatLines.scrollHeight;
}

let holdingResult = false;
let showHeld = () => {};

/** A pick's or mine's item and XP arrive on the tick, but stay hidden until the clip shows the result (spec §7). */
export function holdResult() {
  holdingResult = true;
}

export function revealResult() {
  holdingResult = false;
  showHeld();
}

/** Chat, inventory, skills and health, all read from our own player on each patch. Returns how to open its right-click menu. */
export function showBottomBar(
  room: WorldConnection,
  sayOverhead: (id: string, text: string) => void,
  tiles: TileKind[][],
) {
  room.onMessage(CHAT, ({ id, username, text, emote }: ChatLine) => {
    if (emote) {
      const bold = document.createElement("b");
      bold.textContent = `${username} ${text}`;
      printChatLine(bold);
    } else printChatLine(`${username}: ${text}`);
    sayOverhead(id, text);
  });
  room.onMessage(PRIVATE_LINE, printChatLine);
  room.onMessage(SERVER_LINE, (line: string) => {
    const server = document.createElement("span");
    server.className = "server-line";
    server.textContent = line;
    printChatLine(server);
  });

  const input = document.getElementById("chat-input") as HTMLInputElement;
  input.maxLength = MAX_CHAT_LENGTH;
  // A chat command's limit counts its message, so the line can run past public chat's.
  input.oninput = () => {
    input.maxLength = input.value.startsWith("/")
      ? MAX_CHAT_LINE_LENGTH
      : MAX_CHAT_LENGTH;
  };
  document.getElementById("chat-form")!.onsubmit = (event) => {
    event.preventDefault();
    room.send(CHAT, input.value);
    input.value = "";
  };

  const menu = document.getElementById("slot-menu")!;
  const openMenu: OpenMenu = (event, choices) => {
    const source = event.currentTarget;
    const dismiss = () => {
      if (menu.hidden || menu.firstElementChild !== buttons[0]) return;
      const restoreFocus = menu.contains(document.activeElement);
      menu.hidden = true;
      if (restoreFocus && source instanceof HTMLButtonElement) source.focus();
    };
    const buttons = choices.map(([label, choose]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("role", "menuitem");
      button.textContent = label;
      button.onclick = () => {
        if (menu.hidden || menu.firstElementChild !== buttons[0]) return;
        dismiss();
        choose();
      };
      return button;
    });
    menu.replaceChildren(...buttons);
    const anchor =
      event.detail === 0 &&
      event.clientX === 0 &&
      event.clientY === 0 &&
      source instanceof HTMLElement
        ? source.getBoundingClientRect()
        : undefined;
    const x = anchor?.left ?? event.clientX;
    const y = anchor?.top ?? event.clientY;
    // The bar is at the bottom of the window, so the menu opens upwards.
    menu.style.top = "";
    menu.style.left = "0px";
    menu.style.bottom = `${innerHeight - y}px`;
    menu.hidden = false;
    // A click near the top of the world has no room above, so that menu opens downwards.
    if (menu.offsetHeight > y) {
      menu.style.top = `${y}px`;
      menu.style.bottom = "";
    }
    menu.style.left = `${Math.max(0, Math.min(x, innerWidth - menu.offsetWidth))}px`;
    buttons[0]?.focus();
    return dismiss;
  };
  const inventoryClicks = createInventoryClicks(openMenu);
  const store = showStoreWindow(room, openMenu, inventoryClicks);
  const bank = showBankWindow(room, openMenu, inventoryClicks);
  const barter = showBarterWindow(room);
  const trade = showTradeWindow(room, inventoryClicks);
  const resetInventoryWindows = () => {
    inventoryClicks.reset();
    store.shut();
    bank.shut();
    barter.shut();
    trade.shut();
  };
  room.onLeave(resetInventoryWindows);
  // The server forgets these windows on a drop without sending close events.
  room.onDrop(resetInventoryWindows);
  room.onMessage(EVENTS, (events: WorldEvent[]) => {
    for (const event of events) {
      if (!("player" in event) || event.player !== room.sessionId) continue;
      if (event.type === "storeOpened") store.open();
      if (event.type === "storeClosed") store.shut();
      if (event.type === "bankOpened") bank.open();
      if (event.type === "bankClosed") bank.shut();
      if (event.type === "barterOpened") barter.open();
      if (event.type === "barterClosed") barter.shut();
      if (event.type === "tradeOpened") trade.open(event.with, event.duel);
      if (event.type === "tradeOffers") trade.draw(event);
      if (event.type === "tradeClosed") trade.shut();
      if (event.type === "dealAnswered") store.answer(event.done);
    }
  });
  menu.hidden = true;
  menu.oncontextmenu = (event) => event.preventDefault();
  menu.onkeydown = (event) => {
    if (event.key !== "Escape") return;
    menu.hidden = true;
    // Or the same Esc would shut the character sheet too.
    event.stopPropagation();
  };
  document.onpointerdown = (event) => {
    if (!menu.contains(event.target as Node)) menu.hidden = true;
  };

  const skills = SKILLS.map(([name, field]) => {
    const row = document.createElement("label");
    const text = document.createElement("span");
    const next = document.createElement("span");
    const bar = document.createElement("progress");
    row.append(text, next, bar);
    const skill = { name, field, text, next, bar, row, xp: 0 };
    addTip(bar, () => xpTip(skill.xp));
    return skill;
  });
  const noPins = document.createElement("p");
  noPins.textContent = "Pin skills from the sheet";
  // One row per skill in the sheet's order, so the column follows it whatever order they were pinned in.
  document
    .getElementById("skills")!
    .replaceChildren(...skills.map((skill) => skill.row), noPins);
  // A join resolves before its first state, whose players the controls read as the bar is built.
  const playerOf = () => room.state?.players?.get(room.sessionId);
  const send = room.send.bind(room);
  const controls = createSpellPrayerControls(
    playerOf,
    send,
    printChatLine,
    inventoryClicks,
  );
  const abilityBar = showAbilityBar(
    document.getElementById("ability-bar")!,
    send,
    playerOf,
    controls,
  );
  const drawInventory = showInventory(
    room,
    tiles,
    inventoryClicks,
    printChatLine,
    abilityBar.bindSource,
  );
  const sheet = showCharacterSheet(room, openMenu, controls, abilityBar);

  const prayer = document.getElementById("prayer-points")!;
  const health = document.getElementById("health")!;
  const bar = document.getElementById("bar")!;
  bar.hidden = false;

  // A room left mid-hold never reveals, and a rejoin comes back through here.
  holdingResult = false;
  // The pick events a drop lost never come, so what a reconnect's state brings shows at once.
  room.onReconnect(() => room.onStateChange.once(revealResult));
  let frame = 0;
  room.onStateChange((state) => {
    const me = state.players.get(room.sessionId);
    if (!me) return;
    health.textContent = `Health ${me.health} / ${me.maxHealth}`;
    prayer.textContent = `Prayer ${me.prayerPoints} / ${maxPrayerPoints(me.skills.prayerXp)}`;
    // Pins aren't a pick's result, so they never wait for its clip.
    for (const { name, row } of skills)
      row.hidden = !me.pinnedSkills.includes(name);
    noPins.hidden = me.pinnedSkills.length > 0;
    sheet.drawPins(me);
    sheet.drawTools(me);
    sheet.drawGear(me);
    sheet.drawStats(me);
    sheet.drawStance(me);
    sheet.drawAppearance(me);
    sheet.drawSpellbook();
    abilityBar.draw(me);
    sheet.drawPrayers(me);
    showHeld = () => {
      drawInventory(me);
      for (const skill of skills) {
        const xp = me.skills[skill.field];
        const level = levelFor(xp);
        skill.text.textContent = `${skill.name} ${level}`;
        // Spec §8.
        skill.next.textContent =
          level === MAX_LEVEL
            ? "Max level"
            : `${(xpForLevel(level + 1) - xp).toLocaleString("en")} XP to level ${level + 1}`;
        skill.bar.value = levelProgress(xp);
        skill.xp = xp;
      }
      sheet.drawSkills(me);
    };
    // A tick's pick event comes right after its patch, so draw on the next frame, when it has had the chance to hold.
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!holdingResult) showHeld();
    });
  });
  return openMenu;
}
