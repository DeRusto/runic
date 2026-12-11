import { expect, test } from "vitest";
import { bankSlotFor } from "./bank.ts";
import { CURIOS, type CurioId } from "./curios.ts";
import { ENEMIES, type EnemyKind } from "./enemies.ts";
import { storePaysFor, valueOf } from "./generalStore.ts";
import { ITEMS, STACK_SIZE } from "./items.ts";

const curioIds = Object.keys(CURIOS) as CurioId[];
const curioRows = (kind: EnemyKind) =>
  ENEMIES[kind].loot.filter(({ category }) => category === "curio");

test("a curio stacks like a material and keeps one bank slot", () => {
  for (const curio of curioIds) {
    expect(ITEMS[curio].stack).toBe(STACK_SIZE);
    expect(bankSlotFor(curio, [curio, ""])).toBe(0);
  }
});

test("a curio sells at the general store for 1 to 5 coins, so it is never trash", () => {
  for (const curio of curioIds) {
    const pays = storePaysFor(valueOf(curio));
    expect(pays).toBeGreaterThanOrEqual(1);
    expect(pays).toBeLessThanOrEqual(5);
  }
});

test("every curio has a description", () => {
  for (const curio of curioIds)
    expect(CURIOS[curio].description).toMatch(/^[A-Z].*\.$/);
});

test("every enemy has one curio row of two or three curios of its own, near 1 in 10", () => {
  const seen = new Set<string>();
  for (const kind of Object.keys(ENEMIES) as EnemyKind[]) {
    const rows = curioRows(kind);
    expect(rows, kind).toHaveLength(1);
    const [{ chance, items }] = rows as [(typeof rows)[number]];
    expect(chance, kind).toBeGreaterThanOrEqual(0.05);
    expect(chance, kind).toBeLessThanOrEqual(0.2);
    expect(items.length, kind).toBeGreaterThanOrEqual(2);
    expect(items.length, kind).toBeLessThanOrEqual(3);
    for (const { item } of items) {
      expect(curioIds, kind).toContain(item);
      expect(seen.has(item), `${item} is another enemy's`).toBe(false);
      seen.add(item);
    }
  }
  expect([...seen].sort()).toEqual([...curioIds].sort());
});

test("each enemy's last curio is its rarest and best paid, the funniest of its row", () => {
  for (const kind of Object.keys(ENEMIES) as EnemyKind[]) {
    const { items } = curioRows(kind)[0]!;
    const rarest = items.at(-1)!;
    for (const { item, weight = 1 } of items.slice(0, -1)) {
      expect(weight, kind).toBeGreaterThan(rarest.weight ?? 1);
      expect(valueOf(item), kind).toBeLessThan(valueOf(rarest.item));
    }
  }
});
