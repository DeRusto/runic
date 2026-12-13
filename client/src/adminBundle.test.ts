import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

/** Every client module the entry reaches through its static imports, type-only ones skipped. */
function modulesReachedFrom(entry: string) {
  const seen = new Set<string>();
  const packages = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    for (const [, typeOnly, from] of source.matchAll(
      /^import (type )?[^;]*?from "([^"]+)";/gms,
    )) {
      if (typeOnly) continue;
      if (from!.startsWith("./")) visit(from!);
      else packages.add(from!);
    }
  };
  visit(entry);
  return { modules: seen, packages };
}

// The admin page once pulled three.js and the character sheet in through two one-line helpers.
test("the admin page loads none of the game's rendering or windows", () => {
  const { modules, packages } = modulesReachedFrom("./admin.ts");
  expect([...packages].filter((name) => name.startsWith("three"))).toEqual([]);
  expect([...modules]).not.toContain("./characterSheet.ts");
  expect([...modules]).not.toContain("./inventorySlots.ts");
});
