// Run the full pipeline against the real APIs and database:
// search -> save -> analyze in batches -> print what was found.
// Usage: npm run try:pipeline -- "got the keys to our first home" "our baby is here"

import { analyzeNextBatch } from "../src/server/services/analysis";
import { runSearch } from "../src/server/services/search";

async function main() {
  const keywords = process.argv.slice(2);
  if (keywords.length === 0) keywords.push("we just got the keys to our first home");

  console.log(`Searching Bluesky for: ${keywords.join(" | ")}`);
  const summary = await runSearch({ keywords, platforms: ["bluesky"] });
  console.log(`Search ${summary.searchId}: ${summary.postCount} unique posts saved`);
  if (summary.failedQueries.length) console.log("Failed:", summary.failedQueries);

  for (;;) {
    const started = Date.now();
    const batch = await analyzeNextBatch(summary.searchId);
    console.log(
      `Batch: ${batch.analyzed} analyzed, ${batch.failed} failed, ` +
        `${batch.remaining}/${batch.total} left (${((Date.now() - started) / 1000).toFixed(1)}s)`,
    );
    if (batch.remaining === 0 || batch.analyzed + batch.failed === 0) break;
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  // The database pool keeps the process alive; exit explicitly when done.
  .finally(() => process.exit());
