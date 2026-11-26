import { describe, expect, it } from "vitest";

import { mapSettled } from "../../src/server/lib/concurrency";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("mapSettled", () => {
  it("returns results in the original order", async () => {
    const results = await mapSettled([30, 10, 20], 3, async (ms) => {
      await sleep(ms);
      return ms;
    });
    expect(results.map((r) => r.status === "fulfilled" && r.value)).toEqual([30, 10, 20]);
  });

  it("never runs more than `limit` calls at once", async () => {
    let running = 0;
    let maxRunning = 0;
    await mapSettled([1, 2, 3, 4, 5, 6, 7], 3, async () => {
      running++;
      maxRunning = Math.max(maxRunning, running);
      await sleep(5);
      running--;
    });
    expect(maxRunning).toBe(3);
  });

  it("keeps going when an item fails", async () => {
    const results = await mapSettled([1, 2, 3], 2, async (n) => {
      if (n === 2) throw new Error("boom");
      return n;
    });
    expect(results.map((r) => r.status)).toEqual(["fulfilled", "rejected", "fulfilled"]);
  });

  it("handles an empty list", async () => {
    expect(await mapSettled([], 5, async () => 1)).toEqual([]);
  });
});
