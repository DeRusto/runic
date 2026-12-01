import { colouredNames } from "./itemIcons.ts";

/** What a tooltip shows: a plain line, or parts already built, such as coloured names. */
export type TipContent = string | (string | HTMLElement)[];

type Point = { x: number; y: number };
type Size = { width: number; height: number };
type Cursor = { clientX: number; clientY: number };
type TipParts = (string | HTMLElement)[];
type TipTarget = { element: HTMLElement; parts: () => TipParts };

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

/** A canvas tip has no HTML target, but can still return after the shortcut loses focus. */
let hovered:
  { cursor: Cursor; parts: () => TipParts; element?: HTMLElement } | undefined;
let focused: TipTarget | undefined;
let focusTakesPrecedence = false;

const tooltip = () => document.getElementById("tooltip")!;

/** Builds a line using one of the shared tooltip's content styles. */
export function tipLine(text: string, className: string) {
  const line = document.createElement("div");
  line.className = className;
  line.textContent = text;
  return line;
}

function renderTip(content: TipParts, cursor: Cursor) {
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
  content: TipParts,
  cursor: Cursor,
  { refresh = false } = {},
) {
  if (!refresh) focusTakesPrecedence = false;
  hovered = { cursor, parts: () => content };
  refreshTip();
}

/** Ends the pointer tooltip, optionally only for targets within a closing panel or row. */
export function hidePointerTip(within?: HTMLElement) {
  if (within) {
    const target = hovered?.element;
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
  focusTakesPrecedence = false;
  tooltip().hidden = true;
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
  const target = {
    element,
    parts: () => {
      const shown = content();
      return typeof shown === "string"
        ? colouredNames(shown, [element.dataset.item ?? ""])
        : shown;
    },
  };
  element.onpointermove = element.onpointerdown = (event) => {
    focusTakesPrecedence = false;
    hovered = {
      ...target,
      cursor: { clientX: event.clientX, clientY: event.clientY },
    };
    refreshTip();
  };
  element.onpointerleave = () => hidePointerTip(element);
  if (!keyboardFocus) return;

  element.onfocus = () => {
    if (!element.matches(":focus-visible")) return;
    focusTakesPrecedence = true;
    focused = target;
    refreshTip();
  };
  element.onblur = () => {
    if (focused?.element !== element) return;
    focused = undefined;
    if (hovered) refreshTip();
    else hideTip();
  };
}

/** Redraws an attached tip when its content can change without pointer or focus movement. */
export function refreshTip() {
  if (!hovered && !focused) return;
  if (hovered?.element?.isConnected === false) hovered = undefined;
  if (focused?.element.isConnected === false) focused = undefined;
  if (focused && (focusTakesPrecedence || !hovered)) {
    const { left, top, width } = focused.element.getBoundingClientRect();
    renderTip(focused.parts(), { clientX: left + width / 2, clientY: top });
  } else if (hovered) {
    renderTip(hovered.parts(), hovered.cursor);
  } else {
    hideTip();
  }
}
