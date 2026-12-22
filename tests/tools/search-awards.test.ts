/**
 * Tests for search_awards tool
 */

import { readFileSync } from "node:fs";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { Client } from "@prefecthq/fastmcp-ts/client";
import { searchAwardsInputSchema as schema } from "../../src/tools/search-awards.js";
import { OFFICIAL_NOTICE } from "../../src/utils/official-notice.js";
import {
  callTool,
  connectServer,
  jsonResponse,
  requestedUrls,
  type FetchMock,
} from "../helpers/in-process-server.js";

const AWARD = JSON.parse(
  readFileSync(
    new URL("../fixtures/publication-details-award.json", import.meta.url),
    "utf8"
  )
) as Record<string, unknown>;

const uuid = (n: number) => `3ce500a8-cfda-4417-b2a1-${String(n).padStart(12, "0")}`;

/** An awarded project as the project-search endpoint returns it. */
function project(n: number, overrides: Record<string, unknown> = {}) {
  return {
    id: uuid(n),
    title: { de: `Projekt ${n}`, fr: `Projet ${n}` },
    projectNumber: String(24000 + n),
    projectSubType: "construction",
    processType: "open",
    publicationId: uuid(1000 + n),
    publicationDate: "2026-12-04",
    publicationNumber: `${24000 + n}-02`,
    pubType: "award",
    procOfficeName: { de: "Gemeinde Muster" },
    lots: [],
    ...overrides,
  };
}

/** A lot of a project, with its own latest publication. */
function lot(n: number, overrides: Record<string, unknown> = {}) {
  return {
    lotNumber: n,
    lotTitle: { de: `Los ${n}` },
    pubType: "award",
    publicationId: uuid(2000 + n),
    publicationDate: "2026-12-04",
    ...overrides,
  };
}

const range = (count: number) => Array.from({ length: count }, (_, i) => i + 1);

describe("search_awards schema validation", () => {
  it("accepts no argument and returns 10 projects by default", () => {
    expect(schema.parse({})).toEqual({ lang: "en", limit: 10 });
  });

  it("accepts the filters it shares with search_tenders", () => {
    const filters = {
      search: "Schule",
      publicationFrom: "2026-01-01",
      publicationUntil: "2026-12-31",
      projectSubTypes: ["construction"],
      cantons: ["ZH"],
      processTypes: ["direct"],
      cpvCodes: ["45000000"],
      bkpCodes: ["211"],
      issuedByOrganizations: [uuid(1)],
      lastItem: "20261204|24001",
    };
    expect(schema.safeParse(filters).success).toBe(true);
  });

  it("rejects a limit outside 1 to 20", () => {
    for (const limit of [0, 21, 1.5]) {
      expect(schema.safeParse({ limit }).success, String(limit)).toBe(false);
    }
  });
});

describe("search_awards handler", () => {
  let client: Client;
  let fetchMock: FetchMock;

  /** Answers the search with `projects`, and each publication with `details`. */
  function answer(
    projects: unknown[],
    details: (url: string) => Response = () => jsonResponse(AWARD),
    pagination: Record<string, unknown> = { lastItem: "20261204|99999", itemsPerPage: 20 }
  ) {
    fetchMock.mockImplementation(async (url) =>
      url.includes("/project-search")
        ? jsonResponse({ projects, pagination })
        : details(url)
    );
  }

  /** The publications whose details were requested, in order. */
  const readIds = () =>
    requestedUrls(fetchMock)
      .filter((url) => url.includes("/publication-details/"))
      .map((url) => url.split("/publication-details/")[1]);

  beforeEach(async () => {
    ({ client, fetchMock } = await connectServer());
  });

  afterEach(async () => {
    await client.close();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("asks simap for awards only, with the filters given", async () => {
    answer([]);

    await callTool(client, "search_awards", {
      search: "Schule",
      publicationFrom: "2026-12-01",
      cantons: ["BE"],
      cpvCodes: ["45000000"],
    });

    const { searchParams } = new URL(requestedUrls(fetchMock)[0]);
    expect(searchParams.getAll("newestPubTypes")).toEqual([
      "award_tender",
      "award_study_contract",
      "award_competition",
      "direct_award",
    ]);
    expect(searchParams.get("search")).toBe("Schule");
    expect(searchParams.get("newestPublicationFrom")).toBe("2026-12-01");
    expect(searchParams.getAll("orderAddressCantons")).toEqual(["BE"]);
    expect(searchParams.getAll("cpvCodes")).toEqual(["45000000"]);
    // Our own parameter is not a simap one.
    expect(searchParams.has("limit")).toBe(false);
  });

  it("returns the latest awards, whatever their date, without any filter", async () => {
    answer([]);

    await callTool(client, "search_awards");

    const { searchParams } = new URL(requestedUrls(fetchMock)[0]);
    expect(searchParams.has("newestPublicationFrom")).toBe(false);
  });

  it("gives the winner, the price and the number of offers", async () => {
    answer([project(1)]);

    const { text, isError } = await callTool(client, "search_awards", { lang: "fr" });

    expect(isError).toBe(false);
    expect(text.startsWith("# simap Awards\n\n**1 result(s)**\n\n## Projet 1\n")).toBe(
      true
    );
    expect(text).toContain(
      "\n### Award\n" +
        "- **Decision Date:** 2026-04-15\n" +
        "- **Number of Submissions:** 4\n"
    );
    expect(text).toMatch(/^- SOGECA SA — 2724864\.44 CHF/m);
    expect(text).not.toContain("more results");
    expect(text.endsWith(`\n\n> ${OFFICIAL_NOTICE.fr}\n`)).toBe(true);
    expect(readIds()).toEqual([uuid(1001)]);
  });

  it("shows a price range, and an award without any price", async () => {
    answer([project(1), project(2)], (url) =>
      jsonResponse({
        decision: url.endsWith(uuid(1001))
          ? {
              totalPriceSelection: "price_range_of_selected_offers",
              totalPriceRange: {
                currency: "chf",
                vatType: "full",
                range: { from: 1000, to: 2000 },
              },
              vendors: [{ vendorName: "Alpha AG", price: null }],
            }
          : {
              totalPriceSelection: "no_specification_according_to_ppa_law",
              vendors: [{ vendorName: "Beta AG", price: null }],
            },
      })
    );

    const { text } = await callTool(client, "search_awards");

    expect(text).toContain("- **Price range:** 1000 to 2000 CHF (full)\n");
    expect(text).toMatch(/^- Alpha AG$/m);
    expect(text).toContain(
      "- **Total Price Basis:** no_specification_according_to_ppa_law\n"
    );
    expect(text).toMatch(/^- Beta AG$/m);
  });

  it("reads the award of each awarded lot, newest first", async () => {
    answer([
      project(1, {
        lots: [
          lot(1, { publicationDate: "2026-11-02" }),
          lot(2),
          lot(3, { pubType: "tender" }),
          lot(4, { pubType: "abandonment" }),
          lot(5, { pubType: "direct_award" }),
        ],
      }),
    ]);

    const { text } = await callTool(client, "search_awards");

    expect(readIds()).toEqual([uuid(2002), uuid(2005), uuid(2001)]);
    expect(text.match(/^### Award.*$/gm)).toEqual([
      "### Award — Lot 2: Los 2",
      "### Award — Lot 5: Los 5",
      "### Award — Lot 1: Los 1",
    ]);
    expect(text).toContain(
      `### Award — Lot 1: Los 1\n- **Publication ID:** ${uuid(2001)}\n- **Publication Date:** 2026-11-02\n`
    );
    expect(text).not.toContain("not detailed");
  });

  it("reads one publication once when it awards several lots", async () => {
    const shared = { publicationId: uuid(2001) };
    answer([project(1, { lots: [lot(1, shared), lot(2, shared)] })]);

    const { text } = await callTool(client, "search_awards");

    expect(readIds()).toEqual([uuid(2001)]);
    expect(text).toContain("### Award — Lot 1: Los 1; Lot 2: Los 2\n");
  });

  it("leaves out the lots awarded before the start date, and says so", async () => {
    answer([project(1, { lots: [lot(1), lot(2, { publicationDate: "2026-11-02" })] })]);

    const { text } = await callTool(client, "search_awards", {
      publicationFrom: "2026-12-01",
    });

    expect(readIds()).toEqual([uuid(2001)]);
    expect(text).toContain(
      "*Awards not detailed here, by lot: 1 published before 2026-12-01. get_tender_details lists every lot with its Publication ID.*"
    );
  });

  it("reads at most 10 lots of a project, and says so", async () => {
    answer([project(1, { lots: range(12).map((n) => lot(n)) })]);

    const { text } = await callTool(client, "search_awards");

    expect(readIds()).toHaveLength(10);
    expect(text).toContain(
      "*Awards not detailed here, by lot: 2 beyond the 10 shown per project."
    );
  });

  it("counts lots, not publications, when several lots share one", async () => {
    const shared = { publicationId: uuid(2001) };
    answer([project(1, { lots: range(11).map((n) => lot(n, shared)) })]);

    const { text } = await callTool(client, "search_awards");

    expect(readIds()).toEqual([uuid(2001)]);
    expect(text).toContain("; Lot 10: Los 10\n");
    expect(text).toContain(
      "*Awards not detailed here, by lot: 1 beyond the 10 shown per project."
    );
  });

  it("shows an awarded lot that comes without a date or a publication ID", async () => {
    answer([
      project(1, {
        lots: [
          lot(1),
          lot(2, { publicationDate: null }),
          lot(3, { publicationId: null }),
          lot(4, { publicationId: null, publicationDate: "2026-12-02" }),
        ],
      }),
    ]);

    const { text } = await callTool(client, "search_awards", {
      publicationFrom: "2026-12-01",
    });

    expect(readIds()).toEqual([uuid(2001), uuid(2002)]);
    expect(text).toMatch(
      /### Award — Lot 3: Los 3\n- \*\*Publication Date:\*\* 2026-12-04\n\*The details/
    );
    // Two lots without an ID are two awards, not one.
    expect(text).toMatch(
      /### Award — Lot 4: Los 4\n- \*\*Publication Date:\*\* 2026-12-02\n\*The details/
    );
    expect(text).not.toContain("not detailed");
  });

  it("goes on after the last project shown when `limit` cuts a page", async () => {
    answer(range(20).map((n) => project(n)));

    const { text } = await callTool(client, "search_awards", { limit: 3 });

    expect(readIds()).toHaveLength(3);
    expect(text).toContain("**3 result(s)**");
    expect(text).toContain(
      '*3 project(s) shown. There may be more results. Use lastItem: "20261204|24003" to retrieve the next ones.*'
    );
  });

  it("uses simap's token after a full page, and none after the last page", async () => {
    answer(range(20).map((n) => project(n)));
    const full = await callTool(client, "search_awards", { limit: 20 });
    expect(full.text).toContain('Use lastItem: "20261204|99999"');

    answer(range(10).map((n) => project(n)));
    const last = await callTool(client, "search_awards", { limit: 10 });
    expect(last.text).not.toContain("more results");
  });

  it("reads at most 29 awards, and stops between two projects", async () => {
    const lots = range(7).map((n) => lot(n));
    answer(range(6).map((n) => project(n, { lots })));

    const { text } = await callTool(client, "search_awards");

    expect(readIds()).toHaveLength(28);
    expect(text).toContain("**4 result(s)**");
    expect(text).toContain('Use lastItem: "20261204|24004"');
  });

  it("sends at most 5 requests at once", async () => {
    let current = 0;
    let highest = 0;
    fetchMock.mockImplementation(async (url) => {
      if (url.includes("/project-search")) {
        return jsonResponse({
          projects: range(12).map((n) => project(n)),
          pagination: {},
        });
      }
      highest = Math.max(highest, ++current);
      await new Promise((resolve) => setTimeout(resolve, 5));
      current--;
      return jsonResponse(AWARD);
    });

    await callTool(client, "search_awards", { limit: 12 });

    expect(readIds()).toHaveLength(12);
    expect(highest).toBe(5);
  });

  it("keeps the other awards when one cannot be read", async () => {
    answer([project(1), project(2)], (url) =>
      url.endsWith(uuid(1001)) ? jsonResponse({}, 404) : jsonResponse(AWARD)
    );

    const { text, isError } = await callTool(client, "search_awards");

    expect(isError).toBe(false);
    expect(text).toMatch(
      /## Projekt 1\n[^#]*### Award\n\*The details of this award could not be read\. Try get_tender_details\.\*\n/
    );
    expect(text).toMatch(/## Projekt 2\n[^#]*### Award\n- \*\*Decision Date/);
  });

  it("does not request a publication whose ID is not a UUID", async () => {
    answer([project(1), project(2, { publicationId: "../../secret" })]);

    const { text, isError } = await callTool(client, "search_awards");

    expect(isError).toBe(false);
    expect(readIds()).toEqual([uuid(1001)]);
    expect(text).toContain("*The details of this award could not be read.");
  });

  it("says so when a publication holds no decision", async () => {
    answer([project(1)], () => jsonResponse({ type: "award" }));

    const { text } = await callTool(client, "search_awards");

    expect(text).toContain("### Award\n*This publication gives no award decision.*\n");
  });

  it("keeps the results and the next page when no award can be read", async () => {
    answer(
      range(20).map((n) => project(n)),
      () => jsonResponse({}, 404)
    );

    const { text, isError } = await callTool(client, "search_awards", { limit: 1 });

    expect(isError).toBe(false);
    expect(text).toContain("## Projekt 1\n");
    expect(text).toContain("*The details of this award could not be read.");
    expect(text).toContain('Use lastItem: "20261204|24001"');
  });

  it("returns a readable error when simap rejects the search", async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 400));

    const { text, isError } = await callTool(client, "search_awards");

    expect(isError).toBe(true);
    expect(text).toContain("while searching awards (HTTP 400)");
  });

  it("says so when nothing matches, or when the last page was reached", async () => {
    answer([]);

    expect((await callTool(client, "search_awards")).text).toBe(
      "No awards found matching these criteria."
    );
    expect(
      (await callTool(client, "search_awards", { lastItem: "20261204|24001" })).text
    ).toBe("No results after this lastItem: the last page was reached.");
  });

  it("rejects a start date after the end date without calling simap", async () => {
    const { text, isError } = await callTool(client, "search_awards", {
      publicationFrom: "2026-12-21",
      publicationUntil: "2026-12-01",
    });

    expect(isError).toBe(true);
    expect(text).toContain("is after publicationUntil");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
