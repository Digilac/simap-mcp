/**
 * Tests for the time budget of readPublications. What the tools do with a
 * publication that could not be read is covered by their own tests.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { callTool, connectServer, jsonResponse } from "../helpers/in-process-server.js";

const ref = (n: number) => ({
  projectId: "3ce500a8-cfda-4417-b2a1-82087862e3f7",
  publicationId: `14ae742d-ab60-4553-9b1e-${String(n).padStart(12, "0")}`,
});
const refs = (count: number) => Array.from({ length: count }, (_, n) => ref(n));
const answered = () => new Response(JSON.stringify({ type: "award" }), { status: 200 });

describe("a search that waits for the rate limiter", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([
    ["search_awards", {}, "*The details of this award could not be read."],
    ["search_tenders", { openOnly: true }, "*Not checked: the details"],
  ])("%s still answers before 60 seconds", async (tool, args, unread) => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    const { client, fetchMock } = await connectServer();
    const { simap } = await import("../../src/api/client.js");
    fetchMock.mockImplementation(async (url) => {
      if (!url.includes("/project-search")) {
        return url.includes("/publication-details/")
          ? new Promise<Response>(() => {})
          : jsonResponse({});
      }
      const project = {
        id: ref(1).projectId,
        title: { en: "Result" },
        projectNumber: "1",
        projectSubType: "service",
        processType: "open",
        publicationId: ref(1).publicationId,
        publicationDate: "2026-12-01",
        publicationNumber: "1-01",
        pubType: "tender",
        procOfficeName: {},
      };
      const pagination = { lastItem: "20261201|1", itemsPerPage: 1 };
      return jsonResponse({ projects: [project], pagination });
    });

    // Other calls used the 60 requests of this minute, 20 seconds ago.
    await Promise.all(Array.from({ length: 60 }, () => simap.get("/cantons/v1")));
    await vi.advanceTimersByTimeAsync(20_000);
    const answer = callTool(client, tool, args);
    await vi.advanceTimersByTimeAsync(50_000);

    const { text, isError } = await answer;
    expect(isError).toBe(false);
    expect(text).toContain(unread);
    expect(text).toContain('Use lastItem: "20261201|1"');
    await client.close();
  });
});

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

    const reads = readPublications(refs(8), "test", Date.now());
    await vi.advanceTimersByTimeAsync(30_000);

    const results = await reads;
    expect(results).toHaveLength(8);
    expect(results.map(Boolean)).toEqual([true, false, ...Array(6).fill(true)]);
  });

  it("starts no other read once the time is up", async () => {
    const pending: ((response: Response) => void)[] = [];
    fetchMock.mockImplementation(() => new Promise((resolve) => pending.push(resolve)));

    const reads = readPublications(refs(12), "test", Date.now());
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

    const reads = readPublications(refs(63), "test", Date.now());
    await vi.advanceTimersByTimeAsync(30_000);

    expect((await reads).filter(Boolean)).toHaveLength(60);
  });

  it("counts the time the search took", async () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    const settled = vi.fn();

    void readPublications(refs(3), "test", Date.now() - 45_000).then(settled);
    await vi.advanceTimersByTimeAsync(4_999);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toHaveBeenCalledWith([undefined, undefined, undefined]);
  });

  it("reads nothing when the search used up the time", async () => {
    const results = await readPublications(refs(3), "test", Date.now() - 55_000);

    expect(results).toEqual([undefined, undefined, undefined]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("leaves no timer behind when everything was read", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(answered()));

    expect((await readPublications(refs(3), "test", Date.now())).every(Boolean)).toBe(
      true
    );
    expect(vi.getTimerCount()).toBe(0);
  });
});
