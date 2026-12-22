/**
 * Live smoke tests: every tool against the real simap API.
 *
 * simap changes its responses without notice (new enum values, new fields).
 * The unit tests run on captured payloads, so they stay green when that
 * happens and users find out first. These run on a schedule
 * (`.github/workflows/live-smoke.yml`) and with `npm run test:live`, and fail
 * as soon as a tool can no longer read what simap returns.
 *
 * They are not part of `npm test`: they need the network and depend on a
 * third party. They assert that each tool returned rows, never which ones.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client } from "@prefecthq/fastmcp-ts/client";
import { createServer } from "../../src/server.js";
import { simap } from "../../src/api/client.js";
import { ENDPOINTS } from "../../src/api/endpoints.js";
import { DOMAIN_IDS, domainCodes } from "../../src/tools/domains.js";
import { CodeTreeResponseSchema } from "../../src/types/schemas.js";

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;

let client: Client;

/** Calls a tool and returns its text; fails the test on an error result. */
async function call(tool: string, args: Record<string, unknown> = {}): Promise<string> {
  const result = await client.callToolRaw(tool, args);
  const [block] = result.content;
  if (block?.type !== "text") throw new Error(`${tool}: expected a text content block`);
  expect(result.isError, `${tool} returned an error:\n${block.text}`).not.toBe(true);
  return block.text;
}

/** `YYYY-MM-DD`, `days` days before today. */
function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

beforeAll(async () => {
  client = await Client.connect(createServer());
});

afterAll(async () => {
  await client.close();
});

describe("reference data", () => {
  it("list_cantons", async () => {
    expect(await call("list_cantons")).toContain("| ZH |");
  });

  it("list_institutions", async () => {
    expect(await call("list_institutions")).toMatch(/\d+ institution\(s\) found/);
  });

  it("search_proc_offices", async () => {
    const text = await call("search_proc_offices", { search: "Zürich" });
    expect(text).toMatch(/\d+ office\(s\) found/);
  });
});

// Every assertion below needs at least one row: an empty answer would skip the
// row schemas, which is where simap's changes break the tools.
describe.each(["cpv", "bkp", "npk", "oag"])("%s codes", (key) => {
  it(`search_${key}_codes`, async () => {
    const text = await call(`search_${key}_codes`, { query: "bau", lang: "de" });
    expect(text).toMatch(/\d+ result\(s\) found/);
  });

  it(`browse_${key}_tree`, async () => {
    const text = await call(`browse_${key}_tree`);
    expect(text).toMatch(/\d+ category\(ies\) found/);
  });
});

describe("domains", () => {
  type Codes = ReturnType<typeof CodeTreeResponseSchema.parse>["codes"];
  const flatten = (codes: Codes): string[] =>
    codes.flatMap(({ code, codes: children }) => [code, ...flatten(children ?? [])]);

  // simap ignores a code that does not exist: a domain would lose it unnoticed.
  it.each([
    ["CPV", ENDPOINTS.CPV_SEARCH, domainCodes(DOMAIN_IDS).cpvCodes],
    ["BKP", ENDPOINTS.BKP_SEARCH, domainCodes(DOMAIN_IDS).bkpCodes],
  ])("every %s code exists", async (_, endpoint, codes) => {
    // A search for a first digit returns every code that starts with it.
    const digits = [...new Set(codes.map((code) => code[0]))];
    const found = await Promise.all(
      digits.map((query) =>
        simap.get(endpoint, {
          params: { query, language: "de" },
          schema: CodeTreeResponseSchema,
        })
      )
    );
    const official = new Set(found.flatMap((answer) => flatten(answer.codes)));
    expect(codes.filter((code) => !official.has(code))).toEqual([]);
  });
});

describe("tenders", () => {
  let projectId: string | undefined;
  let awards: { projectId: string; publicationId: string }[] = [];

  it("search_tenders", async () => {
    const text = await call("search_tenders", {
      publicationFrom: daysAgo(14),
      pubTypes: ["tender"],
    });
    expect(text).toMatch(/\d+ result\(s\)/);
    projectId = /\*\*Project ID:\*\* (\S+)/.exec(text)?.[1];
    expect(projectId, "no call for tenders in the last 14 days").toMatch(UUID);
  });

  it("search_tenders, filtered by publication type", async () => {
    const text = await call("search_tenders", {
      publicationFrom: daysAgo(14),
      pubTypes: ["award_tender"],
    });
    awards = [
      ...text.matchAll(/\*\*Project ID:\*\* (\S+)\n- \*\*Publication ID:\*\* (\S+)/g),
    ]
      .map(([, projectId, publicationId]) => ({ projectId, publicationId }))
      .slice(0, 3);
    expect(awards[0]?.publicationId, "no award in the last 14 days").toMatch(UUID);
  });

  it("search_tenders, open calls of two domains", async () => {
    const domains = ["it", "medical_supplies"];
    const text = await call("search_tenders", { openOnly: true, domains });
    // Left out if simap renames the deadline or changes how it writes dates.
    expect(text).toMatch(/^- \*\*(Submission|Application) Deadline:\*\* \d{4}-/m);
    expect(text).toMatch(/\*\*Time left .*:\*\* (today|\d+ days? left)$/m);
  });

  it("search_awards", async () => {
    const text = await call("search_awards", { limit: 3 });
    expect(text).toMatch(/^- \*\*Decision Date:\*\* \d{4}-/m);
    expect(text).toMatch(/^- \*\*Number of Submissions:\*\* \d+$/m);
    // One award in three with a price is enough: the law lets a buyer keep it back.
    expect(text).toMatch(/^\*\*Awardees:\*\*\n(- .*\n)*?- .+ — [\d.]+ [A-Z]{3}/m);
  });

  it("get_tender_details", async ({ skip }) => {
    if (!projectId) skip();
    // The header alone is not enough: the tool returns it without an error
    // when the publication details cannot be read.
    const text = await call("get_tender_details", { projectId });
    expect(text).toContain("## Publication Details");
    // These fields are not in the response schema, so the tool leaves them out
    // without an error if simap renames them.
    expect(text).toMatch(/^- \*\*Contracting Authority:\*\* \S/m);
    expect(text).toMatch(/^- \*\*Description:\*\* \S/m);
    expect(text).toMatch(/^- \*\*Offer languages:\*\* \S/m);
    // Left out as well if simap changes how it writes dates.
    expect(text).toMatch(/^- \*\*(Submission|Application) Deadline, \d{4}-/m);
  });

  it("get_publication_history", async ({ skip }) => {
    if (awards.length === 0) skip();
    // An award follows a tender, so it has a history. The tool answers a
    // publication without one with a plain sentence, so the count is what
    // proves a history was read. One award in three is enough:
    // a single award can lack a history without the tool being broken.
    const answers: string[] = [];
    for (const { projectId, publicationId } of awards) {
      // For a project with lots, simap refuses the call without a lot ID.
      const details = await call("get_tender_details", { projectId, publicationId });
      const lotId = new RegExp(
        `- Lot ID: (\\S+)\\n- Publication: .*\\n- Publication ID: ${publicationId}`
      ).exec(details)?.[1];
      answers.push(await call("get_publication_history", { publicationId, lotId }));
      if (/\d+ previous publication\(s\)/.test(answers.at(-1) ?? "")) return;
    }
    expect.fail(`no award had a history:\n${answers.join("\n")}`);
  });
});
