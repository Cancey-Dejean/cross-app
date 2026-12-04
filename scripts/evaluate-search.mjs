/**
 * Runs the search evaluation set against a Convex deployment and saves the
 * report in `evaluation/reports/`.
 *
 *   node scripts/evaluate-search.mjs [--label <name>] [-- <convex run options>]
 *
 * By default `convex run` uses the dev deployment in `.env.local`. Options
 * after `--` go to `convex run`, such as `--prod`. Searches only read data,
 * but when a model is active each text query is embedded once: about 30
 * OpenAI requests per run.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const project = resolve(import.meta.dirname, "..");
const split = process.argv.indexOf("--");
const options = process.argv.slice(2, split === -1 ? undefined : split);
const passThrough = split === -1 ? [] : process.argv.slice(split + 1);
const labelAt = options.indexOf("--label");
const label = labelAt === -1 ? "" : options[labelAt + 1];
if (label !== "" && !/^[a-z0-9-]+$/.test(label ?? "")) {
  throw new Error("--label takes lowercase letters, digits and dashes");
}

const dataset = JSON.parse(
  readFileSync(join(project, "evaluation/search-queries.json"), "utf8"),
);
// Only what the action accepts: notes stay in the file.
const queries = dataset.queries.map(({ id, category, query, filters, judgments }) => ({
  id,
  category,
  query,
  ...(filters && { filters }),
  judgments: judgments.map(({ reference, grade }) => ({ reference, grade })),
}));

const output = execFileSync(
  process.execPath,
  [
    join(project, "node_modules/convex/bin/main.js"),
    "run",
    "searchEvaluation:run",
    JSON.stringify({ queries }),
    ...passThrough,
  ],
  { cwd: project, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
);
const report = JSON.parse(output.slice(output.indexOf("{")));

const date = new Date().toISOString().slice(0, 10);
const mode = Object.keys(report.modes).filter((name) => name !== "reference" && name !== "null");
const name = [date, mode.join("+") || "reference", label].filter(Boolean).join("-");
const saved = {
  date,
  dataset: {
    version: dataset.version,
    status: dataset.status,
    reviewedBy: dataset.reviewedBy,
    reviewedOn: dataset.reviewedOn,
  },
  ...report,
};
mkdirSync(join(project, "evaluation/reports"), { recursive: true });
const path = join(project, "evaluation/reports", `${name}.json`);
writeFileSync(path, `${JSON.stringify(saved, null, 2)}\n`);

const round = (value) => (value === null ? "n/a" : value.toFixed(3));
const { summary } = report;
console.log(`Saved ${path}`);
console.log(`Ranking ${report.rankingVersion}; model ${report.model?.model ?? "none"}; modes`, report.modes);
console.log(
  [
    `Recall@10 ${round(summary.recallAt10)}`,
    `MRR ${round(summary.mrr)}`,
    `nDCG@10 ${round(summary.ndcgAt10)}`,
    `duplicates ${round(summary.duplicateRate)}`,
    `p50 ${summary.latencyMs.p50} ms`,
    `p95 ${summary.latencyMs.p95} ms`,
  ].join(" | "),
);
