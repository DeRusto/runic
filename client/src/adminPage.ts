import { storedToken } from "./login.ts";

/** The game token the admin page reuses, or null if this browser never logged in. */
export const token = storedToken();

/** One account as `/api/admin/accounts` lists it. */
export type AccountRow = {
  username: string;
  online: boolean;
  cutOff: boolean;
  admin: boolean;
};

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  Object.assign(element, props);
  element.append(...children);
  return element;
}

/** A GET under `/api/admin/`, or null if the server can't be reached. */
export const adminGet = (path: string) =>
  fetch(`/api/admin/${path}`, {
    headers: { authorization: `Bearer ${token}` },
  }).catch(() => null);

/** Runs one admin command; the sentence to show is the server's refusal on failure. */
export async function runCommand(name: string, body: object) {
  const res = await fetch(`/api/admin/${name}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  }).catch(() => null);
  const reply = await res?.json().catch(() => null);
  return {
    ok: res?.ok ?? false,
    refusal: reply?.message ?? "Can't reach the server; try again.",
  };
}
