/**
 * Starts a throwaway local Convex backend, loads the scripture fixtures and
 * then the cross-reference fixtures twice, checks that the second load changes
 * nothing, then runs a command against it.
 *
 *   node scripts/with-local-backend.mjs [--sync-generated] [--recovery] -- <command...>
 *
 * `--recovery` also tests a restore (ADR 0015): it exports the backend, loses
 * two tables, imports the export and checks every row came back as it was.
 *
 * It must never touch a cloud deployment. It works in a temporary copy of the
 * Convex code with no `.env.local`, uses an empty home folder (so no Convex
 * sign-in is visible), and stops unless the deployment is anonymous and local.
 * Set CONVEX_TEST_HOME to keep the downloaded backend between runs.
 */
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const project = resolve(import.meta.dirname, "..");
const split = process.argv.indexOf("--");
const options = process.argv.slice(2, split === -1 ? undefined : split);
const command = split === -1 ? [] : process.argv.slice(split + 1);

const work = mkdtempSync(join(tmpdir(), "cross-app-convex-"));
const home = process.env.CONVEX_TEST_HOME ?? join(work, "home");
mkdirSync(home, { recursive: true });
for (const name of ["convex", "convex.json", "package.json", "evaluation/search-queries.json"]) {
  cpSync(join(project, name), join(work, name), { recursive: true });
}
symlinkSync(join(project, "node_modules"), join(work, "node_modules"), "dir");

const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) => !/^(NEXT_PUBLIC_)?CONVEX_/.test(key),
  ),
);
const convexEnv = { ...env, HOME: home, CONVEX_AGENT_MODE: "anonymous" };
const cli = join(project, "node_modules/convex/bin/main.js");

let backend;
let output = "";
function stop() {
  if (backend && backend.exitCode === null) {
    try {
      process.kill(-backend.pid, "SIGINT");
    } catch {}
  }
}
process.on("SIGINT", () => process.exit(130));
process.on("SIGTERM", () => process.exit(143));
process.on("exit", () => {
  stop();
  rmSync(work, { recursive: true, force: true });
});

async function startBackend() {
  backend = spawn(
    process.execPath,
    [cli, "dev", "--typecheck", "disable", "--tail-logs", "disable"],
    { cwd: work, env: convexEnv, detached: true, stdio: ["ignore", "pipe", "pipe"] },
  );
  const collect = (chunk) => (output += chunk);
  backend.stdout.on("data", collect);
  backend.stderr.on("data", collect);
  const deadline = Date.now() + 240_000;
  while (!output.includes("Convex functions ready")) {
    if (backend.exitCode !== null || Date.now() > deadline) {
      throw new Error(`The local backend did not start:\n${output}`);
    }
    await new Promise((done) => setTimeout(done, 250));
  }
}

function localUrl() {
  const settings = readFileSync(join(work, ".env.local"), "utf8");
  const value = (name) =>
    new RegExp(`^${name}=([^\\s#]+)`, "m").exec(settings)?.[1] ?? "";
  const url = value("NEXT_PUBLIC_CONVEX_URL");
  if (
    !value("CONVEX_DEPLOYMENT").startsWith("anonymous:") ||
    new URL(url).hostname !== "127.0.0.1"
  ) {
    throw new Error("Refusing to continue: this is not an anonymous local backend");
  }
  return url;
}

function convex(...args) {
  return execFileSync(process.execPath, [cli, ...args], {
    cwd: work,
    env: convexEnv,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
  });
}

const TABLES = [
  "books",
  "chapters",
  "verses",
  "translations",
  "verseTexts",
  "verseMappings",
  "chapterContents",
  "translationBooks",
  "crossReferences",
  "crossReferenceChapters",
  "crossReferenceQuarantine",
];
const snapshot = () =>
  Object.fromEntries(
    TABLES.map((table) => [
      table,
      convex("data", table, "--limit", "8000", "--format", "jsonLines")
        .split("\n")
        .filter((line) => line.startsWith("{"))
        .sort(),
    ]),
  );

function loadFixtures() {
  const root = join(project, "tests/fixtures/scripture");
  const statuses = {};
  for (const code of ["BSB", "ENGWEBP"]) {
    for (const file of readdirSync(join(root, code)).sort()) {
      if (!file.endsWith(".json")) continue;
      const result = convex(
        "run",
        "ingestion:chapter",
        JSON.stringify({
          translationCode: code,
          payload: readFileSync(join(root, code, file), "utf8"),
          sourceUrl: `https://bible.helloao.org/api/${code}/${file.replace("-", "/")}`,
          retrievedAt: Date.UTC(2026, 10, 29),
        }),
      );
      const { status } = JSON.parse(result);
      statuses[status] = (statuses[status] ?? 0) + 1;
    }
  }
  // After scripture: references resolve only to verses that already exist.
  const datasetId = "open-cross-ref";
  const xrefRoot = join(project, "tests/fixtures/cross-references", datasetId);
  for (const file of readdirSync(xrefRoot).sort()) {
    if (!file.endsWith(".json")) continue;
    const result = convex(
      "run",
      "crossReferences:chapter",
      JSON.stringify({
        datasetId,
        payload: readFileSync(join(xrefRoot, file), "utf8"),
        sourceUrl: `https://bible.helloao.org/api/d/${datasetId}/${file.replace("-", "/")}`,
        retrievedAt: Date.UTC(2026, 10, 29),
      }),
    );
    const { status } = JSON.parse(result);
    statuses[status] = (statuses[status] ?? 0) + 1;
  }
  return statuses;
}

await startBackend();
const url = localUrl();
console.log(`Local backend ready at ${url} (anonymous, throwaway)`);

if (options.includes("--sync-generated")) {
  cpSync(join(work, "convex/_generated"), join(project, "convex/_generated"), {
    recursive: true,
  });
  console.log("Copied generated Convex files into the project");
}

// Search answers only the web app's server, which must know this (ADR 0015).
const gatewaySecret = randomBytes(32).toString("hex");
convex("env", "set", "SEARCH_GATEWAY_SECRET", gatewaySecret);

for (const code of ["BSB", "ENGWEBP"]) {
  convex("run", "rights:approve", JSON.stringify({ code, reviewedBy: "local test backend" }));
}
const first = loadFixtures();
const afterFirst = snapshot();
const second = loadFixtures();
const afterSecond = snapshot();

console.log("First load:", first, "Second load:", second);
const report = TABLES.map((table) => ({
  table,
  records: afterFirst[table].length,
  afterRerun: afterSecond[table].length,
  identical: afterFirst[table].join("\n") === afterSecond[table].join("\n"),
  jsonBytes: Buffer.byteLength(afterFirst[table].join("\n")),
}));
console.table(report);
if (report.some((row) => !row.identical || !row.records) || Object.keys(second).join() !== "unchanged") {
  throw new Error("The second load changed the data, or nothing was loaded");
}

if (options.includes("--recovery")) testRecovery(afterSecond);

/**
 * Restores the backend from its own export after losing data, as the runbook
 * says to after a bad import or a deleted table, then compares every row,
 * with its `_id` and `_creationTime`, against the snapshot taken before.
 */
function testRecovery(before) {
  const backup = join(work, "backup.zip");
  convex("export", "--path", backup);
  console.log(`Exported ${statSync(backup).size} bytes`);

  const empty = join(work, "empty.jsonl");
  writeFileSync(empty, "");
  const lost = ["books", "verseTexts"];
  for (const table of lost) convex("import", "--table", table, "--replace", "-y", empty);
  const damaged = snapshot();
  if (lost.some((table) => damaged[table].length)) {
    throw new Error("Recovery test: emptying the tables did not work");
  }

  convex("import", "--replace-all", "-y", backup);
  const restored = snapshot();
  const differing = TABLES.filter(
    (table) => restored[table].join("\n") !== before[table].join("\n"),
  );
  if (differing.length) {
    throw new Error(`Recovery test: not restored as they were: ${differing.join(", ")}`);
  }
  console.log(
    `Recovery test passed: ${lost.join(" and ")} emptied, then every row of ${TABLES.length} tables restored with the same ids`,
  );
}

if (command.length) {
  const child = spawn(command[0], command.slice(1), {
    cwd: project,
    env: {
      ...env,
      E2E_CONVEX_URL: url,
      NEXT_PUBLIC_CONVEX_URL: url,
      SEARCH_GATEWAY_SECRET: gatewaySecret,
    },
    stdio: "inherit",
  });
  process.exitCode = await new Promise((done) => child.on("exit", (code) => done(code ?? 1)));
}
process.exit();
