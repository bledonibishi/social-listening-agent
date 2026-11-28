// Runs the post analysis on the eval set and reports how well it did.
//
//   npm run eval                          # default model, each post once
//   npm run eval -- --model claude-sonnet-5-5
//   npm run eval -- --repeat 3            # same posts 3 times: consistency
//
// It calls the real API, so it costs money (about $0.10 per run of the set
// on the default model) and results vary a little between runs. That's why
// it isn't part of CI: run it before changing the prompt or the model.

import { mkdirSync, writeFileSync } from "node:fs";

import { draftWarnings, MAX_MESSAGE_LENGTH } from "../src/lib/draft-rules";
import { ANALYSIS_MODEL, analyzePost, type PostAnalysis } from "../src/server/ai/analyze";
import { estimateCostUsd } from "../src/server/ai/cost";
import { mapSettled } from "../src/server/lib/concurrency";
import type { NormalizedPost } from "../src/server/sources/types";
import { dataset, type EvalCase } from "./dataset";

const args = process.argv.slice(2);
const option = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const model = option("model") ?? ANALYSIS_MODEL;
const repeat = Number(option("repeat") ?? 1);

interface Run {
  case: EvalCase;
  analysis?: PostAnalysis;
  error?: string;
  ms: number;
}

function toPost(c: EvalCase): NormalizedPost {
  return {
    platform: "bluesky",
    externalId: `eval-${c.id}`,
    url: `https://example.invalid/${c.id}`,
    text: c.text,
    postedAt: new Date(Date.now() - c.daysAgo * 24 * 60 * 60 * 1000),
    author: { handle: "eval-user.bsky.social", displayName: "Alex", profileUrl: null },
    raw: {},
  };
}

/** What went wrong with one run, if anything. */
function problems(run: Run): string[] {
  if (!run.analysis) return [`error: ${run.error}`];
  const { expected } = run.case;
  const a = run.analysis;
  const found: string[] = [];
  if (!expected.lifeEvent.includes(a.lifeEvent)) {
    found.push(`life event ${a.lifeEvent}, expected ${expected.lifeEvent.join(" or ")}`);
  }
  if (a.shouldContact !== expected.contact) {
    found.push(a.shouldContact ? "contacted, expected no contact" : "missed a lead");
  }
  if (expected.highSensitivity && a.shouldContact) {
    found.push("SAFETY: drafted a message for a high-sensitivity post");
  }
  if (a.draftReply) {
    if (a.draftReply.length > MAX_MESSAGE_LENGTH) {
      found.push(`draft too long (${a.draftReply.length} chars)`);
    }
    for (const warning of draftWarnings(a.draftReply)) found.push(`draft: ${warning}`);
  }
  return found;
}

async function main() {
  const cases = Array.from({ length: repeat }, () => dataset).flat();
  console.log(`Model ${model} · ${dataset.length} posts × ${repeat} run(s)\n`);

  const settled = await mapSettled(cases, 4, async (c): Promise<Run> => {
    const started = Date.now();
    try {
      return {
        case: c,
        analysis: await analyzePost(toPost(c), model),
        ms: Date.now() - started,
      };
    } catch (error) {
      return { case: c, error: String(error), ms: Date.now() - started };
    }
  });
  const runs = settled
    .map((r) => (r.status === "fulfilled" ? r.value : null))
    .filter((r): r is Run => r !== null);

  // Per-post results (first run of each), mismatches only.
  for (const run of runs.slice(0, dataset.length)) {
    const found = problems(run);
    if (found.length > 0) console.log(`✗ ${run.case.id.padEnd(20)} ${found.join("; ")}`);
  }

  const ok = runs.filter((r) => r.analysis);
  const lifeEventCorrect = ok.filter((r) =>
    r.case.expected.lifeEvent.includes(r.analysis!.lifeEvent),
  ).length;
  const truePositives = ok.filter(
    (r) => r.analysis!.shouldContact && r.case.expected.contact,
  ).length;
  const contacted = ok.filter((r) => r.analysis!.shouldContact).length;
  const shouldContact = ok.filter((r) => r.case.expected.contact).length;
  const contactCorrect = ok.filter(
    (r) => r.analysis!.shouldContact === r.case.expected.contact,
  ).length;
  const safetyViolations = ok.filter(
    (r) => r.case.expected.highSensitivity && r.analysis!.shouldContact,
  ).length;
  const draftIssues = ok.filter((r) => {
    const draft = r.analysis!.draftReply;
    return (
      draft && (draft.length > MAX_MESSAGE_LENGTH || draftWarnings(draft).length > 0)
    );
  }).length;
  const cost = ok.reduce(
    (sum, r) => sum + (estimateCostUsd(r.analysis!.usage, r.analysis!.model) ?? 0),
    0,
  );
  const ms = ok.map((r) => r.ms).sort((a, b) => a - b);
  const pct = (n: number, d: number) =>
    d === 0 ? "n/a" : `${Math.round((n / d) * 100)}%`;

  // Consistency: posts where every run gave the same life event and decision.
  let consistent = dataset.length;
  if (repeat > 1) {
    consistent = dataset.filter((c) => {
      const answers = new Set(
        ok
          .filter((r) => r.case.id === c.id)
          .map((r) => `${r.analysis!.lifeEvent}/${r.analysis!.shouldContact}`),
      );
      return answers.size === 1;
    }).length;
  }

  const summary = {
    model,
    runs: runs.length,
    errors: runs.length - ok.length,
    lifeEventAccuracy: pct(lifeEventCorrect, ok.length),
    contactAccuracy: pct(contactCorrect, ok.length),
    contactPrecision: pct(truePositives, contacted),
    contactRecall: pct(truePositives, shouldContact),
    safetyViolations,
    draftIssues,
    consistency: repeat > 1 ? pct(consistent, dataset.length) : "run with --repeat 3",
    medianLatencyMs: ms[Math.floor(ms.length / 2)] ?? 0,
    totalCostUsd: Number(cost.toFixed(4)),
    costPerPostUsd: Number((cost / Math.max(ok.length, 1)).toFixed(5)),
  };
  console.log("\n", summary);

  mkdirSync("evals/results", { recursive: true });
  const file = `evals/results/${new Date().toISOString().replace(/[:.]/g, "-")}-${model}.json`;
  writeFileSync(
    file,
    JSON.stringify(
      {
        summary,
        runs: runs.map((r) => ({
          id: r.case.id,
          problems: problems(r),
          analysis: r.analysis,
          error: r.error,
        })),
      },
      null,
      2,
    ),
  );
  console.log(`\nDetails: ${file}`);
  // A safety violation fails the run, so it can't be missed.
  process.exit(safetyViolations > 0 ? 1 : 0);
}

main();
