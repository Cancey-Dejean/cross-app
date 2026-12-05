/**
 * Shared by the evaluation scripts: the committed query set, `convex run`,
 * and saving a report in `evaluation/reports/`.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

export const project = resolve(import.meta.dirname, "../..");

/** Options before `--`, `--label` from them, and what goes to `convex run`. */
export function parseArguments(argv = process.argv.slice(2)) {
  const split = argv.indexOf("--");
  const options = split === -1 ? argv : argv.slice(0, split);
  const passThrough = split === -1 ? [] : argv.slice(split + 1);
  const option = (name) => {
    const at = options.indexOf(name);
    return at === -1 ? undefined : options[at + 1];
  };
  const label = option("--label") ?? "";
  if (label !== "" && !/^[a-z0-9-]+$/.test(label)) {
    throw new Error("--label takes lowercase letters, digits and dashes");
  }
  return { option, label, passThrough };
}

/** The query set as the actions accept it (notes stay in the file), and its own record. */
export function loadQuerySet() {
  const dataset = JSON.parse(readFileSync(join(project, "evaluation/search-queries.json"), "utf8"));
  const queries = dataset.queries.map(({ id, category, query, filters, judgments }) => ({
    id,
    category,
    query,
    ...(filters && { filters }),
    judgments: judgments.map(({ reference, grade }) => ({ reference, grade })),
  }));
  return {
    queries,
    dataset: {
      version: dataset.version,
      status: dataset.status,
      reviewedBy: dataset.reviewedBy ?? null,
      reviewedOn: dataset.reviewedOn ?? null,
    },
  };
}

/** Runs a Convex function and returns its JSON result. */
export function convexRun(name, args, passThrough) {
  const output = execFileSync(
    process.execPath,
    [join(project, "node_modules/convex/bin/main.js"), "run", name, JSON.stringify(args), ...passThrough],
    { cwd: project, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  return JSON.parse(output.slice(output.indexOf("{")));
}

export const today = () => new Date().toISOString().slice(0, 10);

/** Saves a report as `evaluation/reports/<name>.json` and returns its path. */
export function saveReport(name, report) {
  mkdirSync(join(project, "evaluation/reports"), { recursive: true });
  const path = join(project, "evaluation/reports", `${name}.json`);
  writeFileSync(path, `${JSON.stringify(report, null, 2)}\n`);
  return path;
}

export const round = (value) => (value === null ? "n/a" : value.toFixed(3));

export function summaryLine(summary) {
  return [
    `Recall@10 ${round(summary.recallAt10)}`,
    `MRR ${round(summary.mrr)}`,
    `nDCG@10 ${round(summary.ndcgAt10)}`,
    `duplicates ${round(summary.duplicateRate)}`,
    `p50 ${summary.latencyMs.p50} ms`,
    `p95 ${summary.latencyMs.p95} ms`,
  ].join(" | ");
}
