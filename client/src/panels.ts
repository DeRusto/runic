import { hidePointerTip } from "./tooltip.ts";

/** The key a panel hotkey sees: none while typing in chat, held down, or with a modifier. */
export function panelKey(event: KeyboardEvent) {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return "";
  if (event.target instanceof HTMLInputElement) return "";
  return event.key;
}

/** The height of `#bar` in client/index.html; panels stay above it (spec §6). Change both together. */
const BOTTOM_BAR_PX = 198;
/** How far a first opening sits from the screen's edges. */
const EDGE_PX = 8;
/** How far each first opening is offset from the panel before it, so they cascade (spec §6). */
const CASCADE_PX = 24;

type OpenPanel = { element: HTMLElement; close: () => void };

/** The open panels, back to front. */
const open: OpenPanel[] = [];
/** Where each panel was last left. Kept for this login only: logging out reloads the page. */
const leftAt = new Map<HTMLElement, { left: number; top: number }>();

const restack = () =>
  open.forEach(({ element }, i) => {
    element.style.zIndex = String(i);
    element.classList.toggle("front", i === open.length - 1);
  });

const without = (element: HTMLElement) => {
  const i = open.findIndex((p) => p.element === element);
  return i < 0 ? undefined : open.splice(i, 1)[0];
};

/**
 * A panel's size changes while it is open (a folding section opens, a list grows), and its CSS
 * cap is measured from the screen's top, so an open panel is moved back up above the bar. One
 * watcher serves every panel: observing an element again, as a rejoin does, is a no-op.
 */
let sizeWatcher: ResizeObserver | undefined;
const watchSize = (element: HTMLElement) => {
  if (typeof ResizeObserver === "undefined") return;
  sizeWatcher ??= new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const last = leftAt.get(target as HTMLElement);
      if (last && open.some((p) => p.element === target))
        moveTo(target as HTMLElement, last.left, last.top);
    }
  });
  sizeWatcher.observe(element);
};

/** Moves a panel as near to `left`, `top` as stays fully on screen and above the bottom bar. */
const moveTo = (element: HTMLElement, left: number, top: number) => {
  const right = innerWidth - element.offsetWidth;
  const bottom = innerHeight - BOTTOM_BAR_PX - element.offsetHeight;
  const at = {
    left: Math.max(0, Math.min(left, right)),
    top: Math.max(0, Math.min(top, bottom)),
  };
  element.style.left = `${at.left}px`;
  element.style.top = `${at.top}px`;
  leftAt.set(element, at);
};

/** Listens once, for the whole page, for what every panel shares: Escape and the window's size. */
export function watchPanels() {
  document.addEventListener("keydown", (event) => {
    if (panelKey(event) === "Escape") open.at(-1)?.close();
  });
  addEventListener("resize", () => {
    for (const { element } of open) {
      const { left, top } = leftAt.get(element)!;
      moveTo(element, left, top);
    }
  });
}

/**
 * Registers a panel (spec §6): a press on it brings it to the front, and its title bar drags
 * it. `close` is how Escape shuts it, and `side` is where it first opens. Call `opened` once
 * it is shown, so it can be measured, and `closed` once it is hidden. `opened` given a place
 * opens there, over where the panel was last left: for a panel that belongs beside something.
 */
export function addPanel(
  element: HTMLElement,
  close: () => void,
  side: "left" | "right" = "left",
) {
  element.onpointerdown = () => {
    const pressed = without(element);
    if (!pressed) return;
    open.push(pressed);
    restack();
  };
  watchSize(element);
  const titleBar = element.querySelector("h2")!;
  titleBar.onpointerdown = (event) => {
    if ((event.target as HTMLElement).tagName === "BUTTON") return;
    const { left, top } = leftAt.get(element)!;
    const [grabX, grabY] = [event.clientX - left, event.clientY - top];
    titleBar.setPointerCapture(event.pointerId);
    titleBar.onpointermove = (move) =>
      moveTo(element, move.clientX - grabX, move.clientY - grabY);
    // Not pointerup alone: a pointercancel, as when the window loses focus, also ends the drag.
    titleBar.onlostpointercapture = () => (titleBar.onpointermove = null);
  };
  return {
    opened: (at?: { left: number; top: number }) => {
      without(element);
      const last = at ?? leftAt.get(element);
      if (last) moveTo(element, last.left, last.top);
      else {
        const offset = open.length * CASCADE_PX;
        const left =
          side === "right"
            ? innerWidth - element.offsetWidth - EDGE_PX - offset
            : EDGE_PX + offset;
        const top =
          innerHeight - BOTTOM_BAR_PX - element.offsetHeight - EDGE_PX - offset;
        moveTo(element, left, top);
      }
      open.push({ element, close });
      restack();
    },
    closed: () => {
      without(element);
      restack();
      // A hidden element gets no pointerleave, so its tip would stay up.
      hidePointerTip(element);
    },
  };
}

/**
 * Registers a panel that a bar button opens and shuts (spec §6), keeping the panel shown,
 * the button's `aria-pressed` and the front order together. Returns how to open or shut it.
 */
export function addButtonPanel(
  element: HTMLElement,
  button: HTMLElement,
  side?: "left" | "right",
) {
  const setOpen = (open: boolean) => {
    element.hidden = !open;
    button.setAttribute("aria-pressed", String(open));
    if (open) placed.opened();
    else placed.closed();
  };
  const placed = addPanel(element, () => setOpen(false), side);
  return setOpen;
}
