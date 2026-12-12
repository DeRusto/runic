import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const html = readFileSync("client/index.html", "utf8");

/** The ids of the dialog sections inside `#panels`: the draggable panels, not the dialogue box. */
const panelsHtml = html.slice(html.indexOf('<div id="panels">'));
const panelIds = [
  ...panelsHtml
    .slice(0, panelsHtml.indexOf("</div>\n    <section"))
    .matchAll(/<section\s+id="([\w-]+)"\s+role="dialog"/g),
].map(([, id]) => id!);

test("every panel is capped above the bottom bar by the one shared rule", () => {
  const rule = html.match(
    /:is\(([^)]*)\)\s*\{\s*max-height: calc\(100vh - var\(--bottom-bar-height\) - 16px\);/,
  );
  expect(rule).not.toBeNull();
  const capped = rule![1]!.split(",").map((id) => id.trim().slice(1));
  expect(panelIds.length).toBeGreaterThan(5);
  expect(capped.sort()).toEqual(panelIds.sort());
});

test("the bank's slot grid scrolls inside the capped panel, and no later rule undoes it", () => {
  const rules = [...html.matchAll(/#bank-slots\s*\{([^}]*)\}/g)].map(
    ([, body]) => body!,
  );
  expect(rules.join(";")).toMatch(/min-height: 0/);
  const overflows = rules.flatMap((body) =>
    [...body.matchAll(/overflow(?:-y)?:\s*([\w-]+)/g)].map(([, v]) => v),
  );
  expect(overflows.length).toBeGreaterThan(0);
  expect(overflows.at(-1)).toBe("auto");
});
