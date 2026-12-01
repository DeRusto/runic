import { colouredNames } from "./itemIcons.ts";

/** What a tooltip shows: a plain line, or parts already built, such as coloured names. */
export type TipContent = string | (string | HTMLElement)[];

type Point = { x: number; y: number };
type Size = { width: number; height: number };
type TipTarget = { element: HTMLElement; content: () => TipContent };
type Cursor = { clientX: number; clientY: number };

/** Spec §5. */
const CURSOR_GAP_PX = 12;

/**
 * Where the tooltip's top left corner goes: up and to the right of the cursor, flipped to its
 * left at the window's right edge and below it at the top edge (spec §5).
 */
export function tipPosition(cursor: Point, tip: Size, window: Size) {
  const right = cursor.x + CURSOR_GAP_PX;
  const above = cursor.y - CURSOR_GAP_PX - tip.height;
  return {
    left:
      right + tip.width > window.width
        ? cursor.x - CURSOR_GAP_PX - tip.width
        : right,
    top: above < 0 ? cursor.y + CURSOR_GAP_PX : above,
  };
}

/** Canvas tips are drawn by the world, so only HTML targets supply content for refreshTip. */
let hovered: { cursor: Cursor; target?: TipTarget } | undefined;
let focused: TipTarget | undefined;

const tooltip = () => document.getElementById("tooltip")!;

/** Builds a line using one of the shared tooltip's content styles. */
export function tipLine(text: string, className: string) {
  const line = document.createElement("div");
  line.className = className;
  line.textContent = text;
  return line;
}

function renderTip(content: (string | HTMLElement)[], cursor: Cursor) {
  const tip = tooltip();
  tip.hidden = content.every((part) => part === "");
  if (tip.hidden) return;
  tip.replaceChildren(...content);
  // Measured from the left edge, so a tip last shown near the right edge isn't squeezed.
  tip.style.left = "0px";
  const { left, top } = tipPosition(
    { x: cursor.clientX, y: cursor.clientY },
    { width: tip.offsetWidth, height: tip.offsetHeight },
    { width: innerWidth, height: innerHeight },
  );
  tip.style.left = `${Math.max(0, left)}px`;
  tip.style.top = `${top}px`;
}

/** Shows a canvas tooltip. A state refresh preserves keyboard focus until the pointer moves. */
export function showTip(
  content: (string | HTMLElement)[],
  cursor: Cursor,
  { refresh = false } = {},
) {
  if (refresh && focused && (!hovered || hovered.target)) return;
  hovered = { cursor };
  renderTip(content, cursor);
}

/** Ends the pointer tooltip, optionally only for targets within a closing panel or row. */
export function hidePointerTip(within?: HTMLElement) {
  if (within) {
    const target = hovered?.target?.element;
    if (!target || (target !== within && !within.contains(target))) return;
  }
  hovered = undefined;
  if (focused) refreshTip();
  else tooltip().hidden = true;
}

/** Clears both tooltip targets when leaving the world. */
export function hideTip() {
  hovered = undefined;
  focused = undefined;
  tooltip().hidden = true;
}

function drawTip({ element, content }: TipTarget, cursor: Cursor) {
  const shown = content();
  renderTip(
    typeof shown === "string"
      ? colouredNames(shown, [element.dataset.item ?? ""])
      : shown,
    cursor,
  );
}

/**
 * Shows the tooltip on hover, and also on keyboard focus when opted in. A plain line colours
 * the name of the element's `data-item` (spec §5).
 */
export function addTip(
  element: HTMLElement,
  content: () => TipContent,
  { keyboardFocus = false } = {},
) {
  element.onpointermove = element.onpointerdown = (event) => {
    hovered = {
      target: { element, content },
      cursor: { clientX: event.clientX, clientY: event.clientY },
    };
    refreshTip();
  };
  element.onpointerleave = () => hidePointerTip(element);
  if (!keyboardFocus) return;

  element.onfocus = () => {
    if (!element.matches(":focus-visible")) return;
    hovered = undefined;
    focused = { element, content };
    refreshTip();
  };
  element.onblur = () => {
    if (focused?.element !== element) return;
    focused = undefined;
    if (!hovered) hideTip();
  };
}

/** Redraws an attached tip when its content can change without pointer or focus movement. */
export function refreshTip() {
  if (!hovered && !focused) return;
  if (hovered?.target?.element.isConnected === false) hovered = undefined;
  if (focused?.element.isConnected === false) focused = undefined;
  if (hovered) {
    if (hovered.target) drawTip(hovered.target, hovered.cursor);
  } else if (focused) {
    const { left, top, width } = focused.element.getBoundingClientRect();
    drawTip(focused, { clientX: left + width / 2, clientY: top });
  } else {
    hideTip();
  }
}
