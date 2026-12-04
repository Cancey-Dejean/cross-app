// @vitest-environment node
// Keys stay on the server (plan section 11): only Convex functions read the
// OpenAI key, from their environment. Nothing the browser loads names it.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { expect, test } from "vitest";

const root = join(import.meta.dirname, "..");

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path);
    return /\.(ts|tsx|js|mjs)$/.test(entry.name) ? [path] : [];
  });
}

test("web app code never reads a provider key", () => {
  const sources = [...files(join(root, "src")), join(root, "next.config.ts")];
  const offenders = sources.filter((path) => /OPENAI/.test(readFileSync(path, "utf8")));
  expect(offenders.map((path) => relative(root, path))).toEqual([]);
});

test("no public environment variable holds a key or secret", () => {
  const sources = [...files(join(root, "src")), ...files(join(root, "convex"))];
  const names = sources.flatMap((path) =>
    [...readFileSync(path, "utf8").matchAll(/NEXT_PUBLIC_\w+/g)].map((match) => match[0]),
  );
  expect(names.filter((name) => /KEY|SECRET|TOKEN/.test(name))).toEqual([]);
});
