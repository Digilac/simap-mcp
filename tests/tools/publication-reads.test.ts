/**
 * Tests for the time budget of readPublications. What the tools do with a
 * publication that could not be read is covered by their own tests.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const ref = (n: number) => ({
  projectId: "3ce500a8-cfda-4417-b2a1-82087862e3f7",
  publicationId: `14ae742d-ab60-4553-9b1e-${String(n).padStart(12, "0")}`,
});
const refs = (count: number) => Array.from({ length: count }, (_, n) => ref(n));
const answered = () => new Response(JSON.stringify({ type: "award" }), { status: 200 });

describe("readPublications time budget", () => {
  const fetchMock = vi.fn<(url: string) => Promise<Response>>();
  let readPublications: typeof import("../../src/tools/publication-reads.js").readPublications;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    // A fresh module graph per test: the rate limiter is shared by all calls.
    vi.resetModules();
    ({ readPublications } = await import("../../src/tools/publication-reads.js"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns what was read when a request never answers", async () => {
    fetchMock.mockImplementation((url) =>
      url.endsWith(ref(1).publicationId)
        ? new Promise(() => {})
        : Promise.resolve(answered())
    );

    const reads = readPublications(refs(8), "test");
    await vi.advanceTimersByTimeAsync(30_000);

    const results = await reads;
    expect(results).toHaveLength(8);
    expect(results.map(Boolean)).toEqual([true, false, ...Array(6).fill(true)]);
  });

  it("starts no other read once the time is up", async () => {
    const pending: ((response: Response) => void)[] = [];
    fetchMock.mockImplementation(() => new Promise((resolve) => pending.push(resolve)));

    const reads = readPublications(refs(12), "test");
    await vi.advanceTimersByTimeAsync(30_000);
    const results = await reads;
    expect(results.some(Boolean)).toBe(false);

    pending.forEach((resolve) => resolve(answered()));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(fetchMock).toHaveBeenCalledTimes(5);
    // An answer that comes too late does not change the result.
    expect(results.some(Boolean)).toBe(false);
  });

  it("does not wait past the budget for the rate limiter", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(answered()));

    const reads = readPublications(refs(63), "test");
    await vi.advanceTimersByTimeAsync(30_000);

    expect((await reads).filter(Boolean)).toHaveLength(60);
  });

  it("leaves no timer behind when everything was read", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(answered()));

    expect((await readPublications(refs(3), "test")).every(Boolean)).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});
