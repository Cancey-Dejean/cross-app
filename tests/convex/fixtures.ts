/** The committed source fixtures: real, unchanged API responses. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(process.cwd(), "tests/fixtures/scripture");
export const RETRIEVED_AT = Date.UTC(2026, 10, 29);

export function fixture(code: string, name: string) {
  return {
    translationCode: code,
    payload: readFileSync(join(root, code, `${name}.json`), "utf8"),
    sourceUrl: `https://bible.helloao.org/api/${code}/${name.replace("-", "/")}.json`,
    retrievedAt: RETRIEVED_AT,
  };
}

export function allFixtures() {
  return ["BSB", "ENGWEBP"].flatMap((code) =>
    readdirSync(join(root, code))
      .filter((file) => file.endsWith(".json"))
      .sort()
      .map((file) => fixture(code, file.replace(".json", ""))),
  );
}
