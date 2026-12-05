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
import {
  convexRun,
  loadQuerySet,
  parseArguments,
  saveReport,
  summaryLine,
  today,
} from "./lib/evaluation.mjs";

const { label, passThrough } = parseArguments();
const { queries, dataset } = loadQuerySet();
const report = convexRun("searchEvaluation:run", { queries }, passThrough);

const date = today();
const mode = Object.keys(report.modes).filter((name) => name !== "reference" && name !== "null");
const name = [date, mode.join("+") || "reference", label].filter(Boolean).join("-");
const path = saveReport(name, { date, dataset, ...report });

console.log(`Saved ${path}`);
console.log(`Ranking ${report.rankingVersion}; model ${report.model?.model ?? "none"}; modes`, report.modes);
console.log(summaryLine(report.summary));
