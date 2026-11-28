// Manually test a source adapter against the real API.
// Usage: npm run try:source -- bluesky "new baby" 5

import { getSource, type Platform } from "../src/server/sources";

async function main() {
  const [platform = "bluesky", keyword = "#newbaby", limit = "5"] = process.argv.slice(2);

  const posts = await getSource(platform as Platform).search(keyword, {
    limit: Number(limit),
  });

  console.log(`${posts.length} posts from ${platform} for "${keyword}"\n`);
  for (const post of posts) {
    console.log(`@${post.author.handle} · ${post.postedAt?.toISOString() ?? "no date"}`);
    console.log(post.text.replace(/\s+/g, " ").slice(0, 200));
    console.log(`${post.url}\n`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
