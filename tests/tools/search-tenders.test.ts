/**
 * Tests for search_tenders tool
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { Client } from "@prefecthq/fastmcp-ts/client";
import { searchTendersInputSchema as schema } from "../../src/tools/search-tenders.js";
import { OFFICIAL_NOTICE } from "../../src/utils/official-notice.js";
import type { SearchTendersInput } from "../../src/tools/search-tenders.js";
import { buildTenderSearchQuery } from "../../src/tools/search-tenders-params.js";
import {
  callTool,
  connectServer,
  jsonResponse,
  requestedUrls,
  type FetchMock,
} from "../helpers/in-process-server.js";

/** Minimal factory for SearchTendersInput — lang is required in the inferred type. */
function input(partial: Partial<SearchTendersInput> = {}): SearchTendersInput {
  return { lang: "en", ...partial };
}

describe("search_tenders schema validation", () => {
  describe("search parameter", () => {
    it("should accept valid search strings", () => {
      const result = schema.safeParse({ search: "informatique" });
      expect(result.success).toBe(true);
    });

    it("should reject strings exceeding max length", () => {
      const result = schema.safeParse({ search: "a".repeat(501) });
      expect(result.success).toBe(false);
    });
  });

  describe("publicationFrom parameter", () => {
    it("should accept valid YYYY-MM-DD dates", () => {
      const result = schema.safeParse({ publicationFrom: "2026-01-15" });
      expect(result.success).toBe(true);
    });

    it("should reject invalid date formats", () => {
      expect(schema.safeParse({ publicationFrom: "2026/01/15" }).success).toBe(false);
      expect(schema.safeParse({ publicationFrom: "not-a-date" }).success).toBe(false);
      expect(schema.safeParse({ publicationFrom: "20260115" }).success).toBe(false);
    });

    it("should reject dates that do not exist, which simap answers with HTTP 400", () => {
      expect(schema.safeParse({ publicationFrom: "2026-02-31" }).success).toBe(false);
      expect(schema.safeParse({ publicationUntil: "2026-02-29" }).success).toBe(false);
      expect(schema.safeParse({ publicationUntil: "2028-02-29" }).success).toBe(true);
    });
  });

  describe("publicationUntil parameter", () => {
    it("should accept valid YYYY-MM-DD dates", () => {
      const result = schema.safeParse({ publicationUntil: "2026-12-31" });
      expect(result.success).toBe(true);
    });

    it("should reject invalid date formats", () => {
      expect(schema.safeParse({ publicationUntil: "31-12-2026" }).success).toBe(false);
    });
  });

  describe("cantons parameter", () => {
    it("should accept valid Swiss canton codes", () => {
      const result = schema.safeParse({ cantons: ["VD", "GE", "ZH"] });
      expect(result.success).toBe(true);
    });

    it("should reject invalid canton codes", () => {
      const result = schema.safeParse({ cantons: ["XX"] });
      expect(result.success).toBe(false);
    });
  });

  describe("array length limits", () => {
    it("should reject cpvCodes exceeding max length", () => {
      const codes = Array.from({ length: 51 }, (_, i) => String(i).padStart(8, "0"));
      const result = schema.safeParse({ cpvCodes: codes });
      expect(result.success).toBe(false);
    });

    it("should reject issuedByOrganizations exceeding max length", () => {
      const uuids = Array.from(
        { length: 51 },
        () => "123e4567-e89b-12d3-a456-426614174000"
      );
      const result = schema.safeParse({ issuedByOrganizations: uuids });
      expect(result.success).toBe(false);
    });

    it("should reject projectSubTypes exceeding max length", () => {
      const types = Array.from({ length: 11 }, () => "construction");
      const result = schema.safeParse({ projectSubTypes: types });
      expect(result.success).toBe(false);
    });

    it("should reject processTypes exceeding max length", () => {
      const types = Array.from({ length: 6 }, () => "open");
      const result = schema.safeParse({ processTypes: types });
      expect(result.success).toBe(false);
    });

    it("should reject pubTypes exceeding max length", () => {
      const types = Array.from({ length: 15 }, () => "tender");
      const result = schema.safeParse({ pubTypes: types });
      expect(result.success).toBe(false);
    });

    it("should reject bkpCodes exceeding max length", () => {
      const codes = Array.from({ length: 51 }, (_, i) => String(i + 1));
      const result = schema.safeParse({ bkpCodes: codes });
      expect(result.success).toBe(false);
    });

    it("should reject cantons exceeding max length", () => {
      const cantons = Array.from({ length: 27 }, () => "ZH");
      const result = schema.safeParse({ cantons: cantons });
      expect(result.success).toBe(false);
    });
  });

  describe("processTypes parameter", () => {
    it("should accept valid process types", () => {
      const result = schema.safeParse({
        processTypes: ["open", "selective"],
      });
      expect(result.success).toBe(true);
    });

    it("should reject invalid process types", () => {
      const result = schema.safeParse({
        processTypes: ["invalid_type"],
      });
      expect(result.success).toBe(false);
    });

    it("should accept all valid process types", () => {
      const result = schema.safeParse({
        processTypes: ["open", "selective", "invitation", "direct", "no_process"],
      });
      expect(result.success).toBe(true);
    });
  });

  describe("pubTypes parameter", () => {
    it("should accept valid publication types", () => {
      const result = schema.safeParse({
        pubTypes: ["tender", "award_tender"],
      });
      expect(result.success).toBe(true);
    });

    it("should reject invalid publication types", () => {
      const result = schema.safeParse({
        pubTypes: ["invalid_pub_type"],
      });
      expect(result.success).toBe(false);
    });

    it("should reject correction, which simap answers with HTTP 400", () => {
      expect(schema.safeParse({ pubTypes: ["correction"] }).success).toBe(false);
    });
  });

  describe("cpvCodes parameter", () => {
    it("should accept valid 8-digit CPV codes", () => {
      const result = schema.safeParse({
        cpvCodes: ["72000000", "45000000"],
      });
      expect(result.success).toBe(true);
    });

    it("should reject CPV codes with wrong length", () => {
      const result = schema.safeParse({
        cpvCodes: ["7200000"], // 7 digits
      });
      expect(result.success).toBe(false);
    });

    it("should reject CPV codes with non-numeric characters", () => {
      const result = schema.safeParse({
        cpvCodes: ["7200000A"],
      });
      expect(result.success).toBe(false);
    });
  });

  describe("bkpCodes parameter", () => {
    it("should accept valid BKP codes", () => {
      const result = schema.safeParse({
        bkpCodes: ["211", "21.1", "1", "123"],
      });
      expect(result.success).toBe(true);
    });

    it("should reject invalid BKP codes", () => {
      const result = schema.safeParse({
        bkpCodes: ["1234"], // 4 digits not allowed
      });
      expect(result.success).toBe(false);
    });
  });

  describe("issuedByOrganizations parameter", () => {
    it("should accept valid UUIDs", () => {
      const result = schema.safeParse({
        issuedByOrganizations: ["123e4567-e89b-12d3-a456-426614174000"],
      });
      expect(result.success).toBe(true);
    });

    it("should reject invalid UUIDs", () => {
      const result = schema.safeParse({
        issuedByOrganizations: ["not-a-uuid"],
      });
      expect(result.success).toBe(false);
    });
  });

  describe("lastItem parameter", () => {
    it("should accept valid pagination token", () => {
      const result = schema.safeParse({
        lastItem: "20260204|24568",
      });
      expect(result.success).toBe(true);
    });

    it("should reject malformed pagination tokens", () => {
      expect(schema.safeParse({ lastItem: "invalid" }).success).toBe(false);
      expect(schema.safeParse({ lastItem: "2026-02-04|24568" }).success).toBe(false);
      expect(schema.safeParse({ lastItem: "12345|" }).success).toBe(false);
    });
  });

  describe("lang parameter", () => {
    it("should default to en", () => {
      const result = schema.parse({});
      expect(result.lang).toBe("en");
    });

    it("should accept valid languages", () => {
      for (const lang of ["de", "fr", "it", "en"]) {
        const result = schema.safeParse({ lang });
        expect(result.success).toBe(true);
      }
    });

    it("should reject invalid languages", () => {
      const result = schema.safeParse({ lang: "es" });
      expect(result.success).toBe(false);
    });
  });

  describe("combined parameters", () => {
    it("should accept multiple valid parameters together", () => {
      const result = schema.safeParse({
        search: "informatique",
        publicationFrom: "2026-01-01",
        publicationUntil: "2026-12-31",
        projectSubTypes: ["service", "supply"],
        cantons: ["VD", "GE"],
        processTypes: ["open"],
        pubTypes: ["tender"],
        cpvCodes: ["72000000"],
        lang: "fr",
      });
      expect(result.success).toBe(true);
    });
  });
});

describe("query parameter building (buildTenderSearchQuery)", () => {
  it("should map processTypes correctly", () => {
    const result = buildTenderSearchQuery(input({ processTypes: ["open", "selective"] }));
    expect(result.processTypes).toEqual(["open", "selective"]);
  });

  it("should map pubTypes to newestPubTypes", () => {
    const result = buildTenderSearchQuery(
      input({ pubTypes: ["tender", "award_tender"] })
    );
    expect(result.newestPubTypes).toEqual(["tender", "award_tender"]);
  });

  it("should map cpvCodes correctly", () => {
    const result = buildTenderSearchQuery(input({ cpvCodes: ["72000000"] }));
    expect(result.cpvCodes).toEqual(["72000000"]);
  });

  it("should map bkpCodes correctly", () => {
    const result = buildTenderSearchQuery(input({ bkpCodes: ["211"] }));
    expect(result.bkpCodes).toEqual(["211"]);
  });

  it("should map issuedByOrganizations correctly", () => {
    const uuid = "123e4567-e89b-12d3-a456-426614174000";
    const result = buildTenderSearchQuery(input({ issuedByOrganizations: [uuid] }));
    expect(result.issuedByOrganizations).toEqual([uuid]);
  });

  it("should map lastItem correctly", () => {
    const result = buildTenderSearchQuery(input({ lastItem: "20260204|24568" }));
    expect(result.lastItem).toBe("20260204|24568");
  });

  it("should uppercase canton codes", () => {
    const result = buildTenderSearchQuery(input({ cantons: ["VD", "GE"] }));
    expect(result.orderAddressCantons).toEqual(["VD", "GE"]);
  });

  it("should map publicationFrom to newestPublicationFrom", () => {
    const result = buildTenderSearchQuery(input({ publicationFrom: "2026-01-15" }));
    expect(result.newestPublicationFrom).toBe("2026-01-15");
  });

  it("should map publicationUntil to newestPublicationUntil", () => {
    const result = buildTenderSearchQuery(input({ publicationUntil: "2026-01-31" }));
    expect(result.newestPublicationUntil).toBe("2026-01-31");
    expect(result.newestPublicationFrom).toBeUndefined();
  });

  it("should map projectSubTypes correctly", () => {
    const result = buildTenderSearchQuery(
      input({ projectSubTypes: ["construction", "service"] })
    );
    expect(result.projectSubTypes).toEqual(["construction", "service"]);
  });

  it("should map the search text as is", () => {
    const result = buildTenderSearchQuery(input({ search: "Informatik" }));
    expect(result.search).toBe("Informatik");
  });

  it("should skip empty arrays", () => {
    const result = buildTenderSearchQuery(input({ cpvCodes: [], cantons: [] }));
    expect(result.cpvCodes).toBeUndefined();
    expect(result.orderAddressCantons).toBeUndefined();
  });

  it("should default to today's Europe/Zurich date when no filters are provided", () => {
    const result = buildTenderSearchQuery(input());
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Zurich",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    expect(result.newestPublicationFrom).toBe(today);
    // Sanity: Zurich date is exactly 10 chars in YYYY-MM-DD form.
    expect(result.newestPublicationFrom).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("should not inject today's default when any filter is set", () => {
    const result = buildTenderSearchQuery(input({ search: "abc" }));
    expect(result.newestPublicationFrom).toBeUndefined();
    expect(result.search).toBe("abc");
  });
});

describe("search_tenders handler", () => {
  let client: Client;
  let fetchMock: FetchMock;

  const PROJECT_ID = "3ce500a8-cfda-4417-b2a1-82087862e3f7";

  /** A project as the project-search endpoint returns it. */
  function project(overrides: Record<string, unknown> = {}) {
    return {
      id: PROJECT_ID,
      title: { de: "Informatikdienste", fr: "Services informatiques", en: "IT services" },
      projectNumber: "24568",
      projectSubType: "service",
      processType: "open",
      publicationId: "14ae742d-ab60-4553-9b1e-9d1320fe18f7",
      publicationDate: "2026-02-04",
      publicationNumber: "24568-01",
      pubType: "tender",
      procOfficeName: { de: "Bundesamt für Bauten und Logistik" },
      orderAddress: { city: { de: "Bern" }, cantonId: "BE" },
      ...overrides,
    };
  }

  beforeEach(async () => {
    ({ client, fetchMock } = await connectServer());
  });

  afterEach(async () => {
    await client.close();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("sends the mapped filters to the project-search endpoint", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ projects: [], pagination: { lastItem: null } })
    );

    await callTool(client, "search_tenders", {
      search: "Informatik",
      publicationUntil: "2026-02-28",
      cantons: ["BE", "VD"],
      cpvCodes: ["72000000"],
      lastItem: "20260204|24568",
    });

    const [url] = requestedUrls(fetchMock);
    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe(
      "https://www.simap.ch/api/publications/v2/project/project-search"
    );
    expect(parsed.searchParams.get("search")).toBe("Informatik");
    expect(parsed.searchParams.get("newestPublicationUntil")).toBe("2026-02-28");
    expect(parsed.searchParams.getAll("orderAddressCantons")).toEqual(["BE", "VD"]);
    expect(parsed.searchParams.getAll("cpvCodes")).toEqual(["72000000"]);
    expect(parsed.searchParams.get("lastItem")).toBe("20260204|24568");
    // A filter is set, so the "today" default is not added.
    expect(parsed.searchParams.has("newestPublicationFrom")).toBe(false);
  });

  it("lists each project, separated by rules, in the requested language", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        projects: [
          project(),
          project({ projectNumber: "24569", title: { de: "Zweites Projekt" } }),
        ],
        pagination: { lastItem: null, itemsPerPage: 20 },
      })
    );

    const { text, isError } = await callTool(client, "search_tenders", {
      search: "Informatik",
      lang: "fr",
    });

    expect(isError).toBe(false);
    expect(text.startsWith("# simap Search Results\n\n**2 result(s)**\n\n")).toBe(true);
    expect(text).toContain("## Services informatiques\n");
    // No French title: falls back to German.
    expect(text).toContain("## Zweites Projekt\n");
    expect(text).toContain(
      `- **simap Link:** https://www.simap.ch/fr/project-detail/${PROJECT_ID}\n`
    );
    expect(text).toContain("- **Office:** Bundesamt für Bauten und Logistik\n");
    expect(text).toContain("- **Location:** Bern, BE\n");
    expect(text.match(/\n---\n/g)).toHaveLength(2);
    // No lastItem: this is the last page.
    expect(text).not.toContain("more results");
    expect(text.endsWith(`\n\n> ${OFFICIAL_NOTICE.fr}\n`)).toBe(true);
  });

  it("gives the token for the next page after a full page, which can be the last", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        projects: [project(), project()],
        pagination: { lastItem: "20260204|24568", itemsPerPage: 2 },
      })
    );

    const { text } = await callTool(client, "search_tenders", { search: "Informatik" });

    expect(text).toContain(
      '\n*Page of 2 results (2 per page). There may be more results. Use lastItem: "20260204|24568" to retrieve the next page.*'
    );
  });

  it("assumes 20 results per page when simap does not say", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        projects: Array.from({ length: 20 }, () => project()),
        pagination: { lastItem: "20260204|24568" },
      })
    );

    const { text } = await callTool(client, "search_tenders", { search: "Informatik" });

    expect(text).toContain("*Page of 20 results (20 per page).");
  });

  it("does not announce a next page after a page that is not full", async () => {
    // simap sends a token with the last page too.
    fetchMock.mockResolvedValue(
      jsonResponse({
        projects: [project()],
        pagination: { lastItem: "20260204|24568", itemsPerPage: 20 },
      })
    );

    const { text } = await callTool(client, "search_tenders", { search: "Informatik" });

    expect(text).toContain("**1 result(s)**");
    expect(text).not.toContain("more results");
  });

  it("says that the last page was reached when the next one is empty", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ projects: [], pagination: { lastItem: "", itemsPerPage: 20 } })
    );

    const { text, isError } = await callTool(client, "search_tenders", {
      search: "Informatik",
      lastItem: "20260204|24568",
    });

    expect(isError).toBe(false);
    expect(text).toBe("No results after this lastItem: the last page was reached.");
  });

  it("rejects a start date after the end date without calling simap", async () => {
    const dates = { publicationFrom: "2026-12-21", publicationUntil: "2026-12-01" };
    const { text, isError } = await callTool(client, "search_tenders", dates);

    expect(isError).toBe(true);
    expect(text).toBe(
      "publicationFrom (2026-12-21) is after publicationUntil (2026-12-01). Swap them or correct one."
    );
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValue(jsonResponse({ projects: [], pagination: {} }));
    const oneDay = { publicationFrom: "2026-12-21", publicationUntil: "2026-12-21" };
    expect((await callTool(client, "search_tenders", oneDay)).isError).toBe(false);
  });

  it("rejects a mistyped filter without calling simap", async () => {
    const { text, isError } = await callTool(client, "search_tenders", {
      search: "Informatik",
      canton: "BE",
    });

    expect(isError).toBe(true);
    expect(text).toContain("- Unknown argument: `canton`");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("says so when no tender matches", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ projects: [], pagination: {} }));

    const { text, isError } = await callTool(client, "search_tenders", {
      search: "Informatik",
    });

    expect(isError).toBe(false);
    expect(text).toBe("No tenders found matching these criteria.");
  });

  it("returns a readable error when simap rejects the request", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ message: "bad filter" }, 400));

    const { text, isError } = await callTool(client, "search_tenders", {
      search: "Informatik",
    });

    expect(isError).toBe(true);
    expect(text).toBe(
      "simap rejected the request while searching tenders (HTTP 400). Please check the input parameters."
    );
  });

  it("rejects a malformed pagination token without calling simap", async () => {
    const { text, isError } = await callTool(client, "search_tenders", {
      lastItem: "page-2",
    });

    expect(isError).toBe(true);
    expect(text).toContain("Invalid pagination token format");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  describe("openOnly", () => {
    const id = (n: number) => `14ae742d-ab60-4553-9b1e-${String(n).padStart(12, "0")}`;

    /** Answers the search with one project per deadline, and each one's details. */
    function answer(
      details: (Record<string, unknown> | number)[],
      pagination: Record<string, unknown> = {}
    ) {
      fetchMock.mockImplementation(async (url) => {
        if (url.includes("/project-search")) {
          const projects = details.map((_, n) =>
            project({ publicationId: id(n), title: { en: `Call ${n}` } })
          );
          return jsonResponse({ projects, pagination });
        }
        const found = details[Number(url.slice(-12))];
        return typeof found === "number"
          ? jsonResponse({}, found)
          : jsonResponse({ dates: found });
      });
    }

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-22T12:00:00+01:00") });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("keeps the calls that are still open, each with its deadline", async () => {
      answer([
        { offerDeadline: "2027-02-08T11:00:00+01:00" },
        { offerDeadline: "2026-12-22T11:59:00+01:00" },
        { offerDeadline: "2026-12-22T16:00:00+01:00" },
        { offerDeadline: "2026-12-01T16:00:00+01:00" },
      ]);

      const { text, isError } = await callTool(client, "search_tenders", {
        openOnly: true,
      });

      expect(isError).toBe(false);
      expect(text).toContain(
        "**2 result(s)**\n\n*Left out of this page: 2 whose deadline has passed.*\n\n"
      );
      expect(text.match(/^## .*$/gm)).toEqual(["## Call 0", "## Call 2"]);
      expect(text).toContain(
        "\n### Deadline\n" +
          "- **Submission Deadline:** 2027-02-08T11:00:00+01:00\n" +
          "- **Time left (calculated by simap-mcp, Swiss time):** 48 days left\n"
      );
      expect(text).toContain("Swiss time):** today\n");
      expect(text.endsWith(`\n\n> ${OFFICIAL_NOTICE.en}\n`)).toBe(true);
    });

    it("names the deadline to apply when offers come later", async () => {
      answer([
        {
          offerDeadline: "2027-01-28T17:00:00+01:00",
          offerSubmission: { dateTime: "2027-06-18T12:00:00+02:00", ignoreTime: false },
        },
      ]);

      const { text } = await callTool(client, "search_tenders", { openOnly: true });

      expect(text).toContain("- **Application Deadline:** 2027-01-28T17:00:00+01:00\n");
    });

    it("keeps a call whose deadline cannot be checked, and says so", async () => {
      answer([{ offerDeadline: null }, 404, { offerDeadline: "soon" }]);

      const { text } = await callTool(client, "search_tenders", { openOnly: true });

      expect(text).toContain("**3 result(s)**");
      expect(
        text.match(/\*Not checked: the publication gives no deadline/g)
      ).toHaveLength(2);
      expect(text.match(/\*Not checked: the details .* could not be read/g)).toHaveLength(
        1
      );
      expect(text).not.toContain("Left out");
    });

    it("gives the next page even when no call of this one is open", async () => {
      answer([{ offerDeadline: "2026-01-01" }], {
        lastItem: "20260204|24568",
        itemsPerPage: 1,
      });

      const { text, isError } = await callTool(client, "search_tenders", {
        openOnly: true,
        domains: ["waste"],
      });

      expect(isError).toBe(false);
      expect(text).toMatch(
        /^No open calls on this page\.\n\n\*Domains, as grouped by simap-mcp: waste = CPV 90500000\.\*\n\n\*Left out/
      );
      expect(text).toContain("*Left out of this page: 1 whose deadline has passed.*");
      expect(text).toContain('Use lastItem: "20260204|24568"');
    });

    it("searches the types that can be answered, or those given among them", async () => {
      answer([]);
      const types = () =>
        new URL(requestedUrls(fetchMock).at(-1)!).searchParams.getAll("newestPubTypes");

      await callTool(client, "search_tenders", { openOnly: true });
      expect(types()).toEqual([
        "tender",
        "competition",
        "study_contract",
        "request_for_information",
      ]);

      await callTool(client, "search_tenders", {
        openOnly: true,
        pubTypes: ["competition"],
      });
      expect(types()).toEqual(["competition"]);
    });

    it("rejects a type that cannot be answered without calling simap", async () => {
      const { text, isError } = await callTool(client, "search_tenders", {
        openOnly: true,
        pubTypes: ["tender", "award_tender"],
      });

      expect(isError).toBe(true);
      expect(text).toContain("and award_tender cannot");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("keeps the page and its token when no deadline can be read", async () => {
      answer([404], { lastItem: "20260204|24568", itemsPerPage: 1 });

      const { text, isError } = await callTool(client, "search_tenders", {
        openOnly: true,
      });

      expect(isError).toBe(false);
      expect(text).toContain("## Call 0\n");
      expect(text).toContain("*Not checked: the details of this publication");
      expect(text).toContain('Use lastItem: "20260204|24568"');
    });

    it("keeps a deadline set at midnight until that day is over", async () => {
      answer([
        { offerDeadline: "2026-12-22T00:00:00+01:00" },
        { offerDeadline: "2026-12-21T00:00:00+01:00" },
      ]);

      const { text } = await callTool(client, "search_tenders", { openOnly: true });

      expect(text.match(/^## .*$/gm)).toEqual(["## Call 0"]);
      expect(text).toContain(
        "Swiss time):** passed at 00:00 today, unless the buyer means the whole day\n"
      );
    });

    it("reads no publication when it is off", async () => {
      answer([{ offerDeadline: "2026-01-01" }]);

      const { text } = await callTool(client, "search_tenders", { openOnly: false });

      expect(text).toContain("**1 result(s)**");
      expect(text).not.toContain("### Deadline");
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
