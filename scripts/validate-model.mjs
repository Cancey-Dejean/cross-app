/**
 * Validates a target embedding model before it is marked `ready` (ADR 0013):
 * coverage of everything search reads, then the evaluation set on the target
 * and on what search serves now, and the gates. Saves the report in
 * `evaluation/reports/`.
 *
 *   node scripts/validate-model.mjs --model <modelConfigId> [--label <name>] [-- <convex run options>]
 *
 * By default `convex run` uses the dev deployment in `.env.local`. When
 * coverage is complete, each text query is embedded once per model: about 60
 * OpenAI requests per run. It costs money, so it needs the owner's approval.
 */
import {
  convexRun,
  loadQuerySet,
  parseArguments,
  saveReport,
  summaryLine,
  today,
} from "./lib/evaluation.mjs";

const { option, label, passThrough } = parseArguments();
const modelConfigId = option("--model");
if (!modelConfigId) throw new Error("--model takes the target's embeddingModels id");

const { queries, dataset } = loadQuerySet();
const result = convexRun("embeddingMigration:validate", { modelConfigId, dataset, queries }, passThrough);

const date = today();
const path = saveReport([date, "validation", label].filter(Boolean).join("-"), { date, ...result });

console.log(`Saved ${path}`);
console.log(
  `Model ${result.modelConfigId} against ${result.baselineModelConfigId ?? "keyword search"}; dataset v${dataset.version} (${dataset.status})`,
);
for (const gate of result.gates) {
  console.log(`${gate.passed ? "pass" : "FAIL"}  ${gate.gate.padEnd(10)} ${gate.detail}`);
}
if (result.evaluation) {
  console.log(`Now:    ${summaryLine(result.evaluation.baseline.summary)}`);
  console.log(`Target: ${summaryLine(result.evaluation.target.summary)}`);
}
console.log(
  `Tokens: backfill ${result.cost.backfillTokens}; queries`,
  result.cost.queryTokens ?? "not run",
);
console.log(result.passed ? `Passed: the model is ${result.status}.` : `Not passed: the model stays ${result.status}.`);
