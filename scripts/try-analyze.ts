// Search a platform and run the AI analysis on each post, against the real APIs.
// Usage: npm run try:analyze -- "closed on our first house" 5

import { analyzePost } from "../src/server/ai/analyze";
import { getSource } from "../src/server/sources";

async function main() {
  const [keyword = "#newbaby", limit = "5"] = process.argv.slice(2);
  const posts = await getSource("bluesky").search(keyword, { limit: Number(limit) });
  console.log(`${posts.length} posts for "${keyword}"\n`);

  for (const post of posts) {
    const started = Date.now();
    const analysis = await analyzePost(post);
    const seconds = ((Date.now() - started) / 1000).toFixed(1);

    console.log(
      `@${post.author.handle}: ${post.text.replace(/\s+/g, " ").slice(0, 160)}`,
    );
    console.log(
      `  -> ${analysis.lifeEvent} | relevance ${analysis.relevance} | ${analysis.sensitivity} | contact: ${analysis.shouldContact} | ${seconds}s`,
    );
    console.log(`  why: ${analysis.reasoning}`);
    if (analysis.draftReply) console.log(`  draft: ${analysis.draftReply}`);
    console.log();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
