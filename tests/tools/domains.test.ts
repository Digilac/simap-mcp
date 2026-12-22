/**
 * Tests for the domain table, the `domains` filter and the list_domains tool.
 * Whether each code exists is checked against simap in `tests/live/`.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { Client } from "@prefecthq/fastmcp-ts/client";
import {
  DOMAIN_IDS,
  DOMAINS,
  domainCodes,
  formatDomains,
  type Domain,
} from "../../src/tools/domains.js";
import { listDomainsInputSchema } from "../../src/tools/list-domains.js";
import { searchFilterFields } from "../../src/tools/search-filters.js";
import { buildTenderSearchQuery } from "../../src/tools/search-tenders-params.js";
import {
  callTool,
  connectServer,
  jsonResponse,
  requestedUrls,
  type FetchMock,
} from "../helpers/in-process-server.js";

const entries: [string, Domain][] = Object.entries(DOMAINS);

/** The part of a CPV code that simap matches: `45330000` is `4533`. */
const cpvPrefix = (code: string) => code.replace(/0+$/, "").padEnd(2, "0");

describe("domain table", () => {
  it.each(entries)("%s: has codes in the format of the filters", (id, domain) => {
    expect(id).toMatch(/^[a-z]+(_[a-z]+)*$/);
    // Supplies and services have no BKP code, so every domain needs a CPV code.
    expect(domain.cpvCodes.length).toBeGreaterThan(0);
    const { cpvCodes, bkpCodes } = searchFilterFields;
    expect(cpvCodes.safeParse(domain.cpvCodes).success).toBe(true);
    expect(bkpCodes.safeParse(domain.bkpCodes).success).toBe(true);
  });

  it.each(entries)("%s: has a name in each language that fits a table", (_, domain) => {
    for (const name of Object.values(domain.names)) {
      expect(name).toMatch(/^[^|\n]{4,90}$/);
    }
    expect(Object.keys(domain.names).sort()).toEqual(["de", "en", "fr", "it"]);
  });

  it.each(entries)("%s: is no wider than its trade", (_, domain) => {
    // Each of these covers several trades and would flood the domain.
    const wideCpv =
      /^(35|358|45[1-4]?|4511|45112|45252|4526|45261|45262|4533|4542|45421|50|71|7135|79|90)$/;
    for (const code of domain.cpvCodes) expect(cpvPrefix(code)).not.toMatch(wideCpv);
    // So do a one-digit BKP group (buildings), structural and finishing works, and
    // transport equipment, which also covers cranes and car parks.
    for (const code of domain.bkpCodes) expect(code).not.toMatch(/^(\d|2[126789]|36)$/);
  });

  it.each(entries)("%s: names no code that another of its codes covers", (_, domain) => {
    const prefixes = [domain.cpvCodes.map(cpvPrefix), domain.bkpCodes];
    for (const codes of prefixes) {
      for (const code of codes) {
        expect(codes.filter((other) => code.startsWith(other))).toEqual([code]);
      }
    }
  });

  it("gives no code to two domains", () => {
    const all = entries.flatMap(([, d]) => [...d.cpvCodes, ...d.bkpCodes]);
    expect(all.filter((code, i) => all.indexOf(code) !== i)).toEqual([]);
  });
});

describe("domains filter", () => {
  it("sends the codes of a domain", () => {
    expect(buildTenderSearchQuery({ lang: "en", domains: ["hvac"] })).toEqual({
      cpvCodes: ["45331000"],
      bkpCodes: ["24", "34", "237", "337"],
    });
    // No BKP code: the filter is left out, not sent empty.
    expect(buildTenderSearchQuery({ lang: "en", domains: ["waste"] })).toEqual({
      cpvCodes: ["90500000"],
    });
  });

  it("adds domains to each other and to the codes given, without duplicates", () => {
    const query = buildTenderSearchQuery({
      lang: "en",
      domains: ["hvac", "plumbing", "hvac"],
      cpvCodes: ["72000000", "45331000"],
      bkpCodes: ["23"],
    });
    expect(query.cpvCodes).toEqual(["72000000", "45331000", "45332000"]);
    expect(query.bkpCodes).toEqual(["23", "24", "34", "237", "337", "25", "35"]);
  });

  it("accepts known domains only, 10 at most", () => {
    const { domains } = searchFilterFields;
    expect(domains.safeParse(["it", "cleaning"]).success).toBe(true);
    expect(domains.safeParse(["informatique"]).success).toBe(false);
    expect(domains.safeParse(DOMAIN_IDS.slice(0, 11)).success).toBe(false);
  });

  it("names the codes, once per domain", () => {
    expect(formatDomains(["hvac", "waste", "hvac"])).toBe(
      "*Domains, as grouped by simap-mcp: hvac = CPV 45331000, BKP 24 34 237 337; waste = CPV 90500000.*\n\n"
    );
    expect(formatDomains()).toBe("");
    expect(domainCodes([])).toEqual({ cpvCodes: [], bkpCodes: [] });
  });
});

describe("tools", () => {
  let client: Client;
  let fetchMock: FetchMock;

  beforeEach(async () => {
    ({ client, fetchMock } = await connectServer());
  });

  afterEach(async () => {
    await client.close();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each(["search_tenders", "search_awards"])("%s filters by domain", async (tool) => {
    const id = "3ce500a8-cfda-4417-b2a1-82087862e3f7";
    const project = {
      id,
      title: { de: "Lüftung" },
      projectNumber: "1",
      projectSubType: "construction",
      processType: "open",
      publicationId: id,
      publicationDate: "2026-12-04",
      publicationNumber: "1-01",
      pubType: "tender",
      procOfficeName: {},
    };
    fetchMock.mockImplementation(async (url) =>
      jsonResponse(
        url.includes("/project-search") ? { projects: [project], pagination: {} } : {}
      )
    );

    const { text, isError } = await callTool(client, tool, { domains: ["hvac"] });

    expect(isError).toBe(false);
    const { searchParams } = new URL(requestedUrls(fetchMock)[0]);
    expect(searchParams.getAll("cpvCodes")).toEqual(["45331000"]);
    expect(searchParams.getAll("bkpCodes")).toEqual(["24", "34", "237", "337"]);
    expect(searchParams.has("domains")).toBe(false);
    // A domain is a filter: the search is not limited to today.
    expect(searchParams.has("newestPublicationFrom")).toBe(false);
    expect(text).toContain(
      "**1 result(s)**\n\n*Domains, as grouped by simap-mcp: hvac = CPV 45331000, BKP 24 34 237 337.*\n\n## Lüftung\n"
    );
  });

  it.each([
    ["search_tenders", {}, "No tenders found matching these criteria."],
    ["search_awards", {}, "No awards found matching these criteria."],
    [
      "search_tenders",
      { lastItem: "20261204|1" },
      "No results after this lastItem: the last page was reached.",
    ],
  ])("%s names the codes when nothing is found (%j)", async (tool, args, message) => {
    fetchMock.mockImplementation(async () =>
      jsonResponse({ projects: [], pagination: {} })
    );

    const { text } = await callTool(client, tool, { ...args, domains: ["hvac"] });

    expect(text).toBe(
      `${message}\n\n*Domains, as grouped by simap-mcp: hvac = CPV 45331000, BKP 24 34 237 337.*`
    );
  });

  it("list_domains lists every domain in the language asked for, offline", async () => {
    expect(listDomainsInputSchema.parse({})).toEqual({ lang: "en" });

    const { text, isError } = await callTool(client, "list_domains", { lang: "fr" });

    expect(isError).toBe(false);
    expect(text.match(/^\| `[a-z_]+` \|/gm)).toHaveLength(DOMAIN_IDS.length);
    expect(text).toContain(
      "| `roofing` | Couverture, ferblanterie, toiture plate | 45261200, 45261300, 45261400, 45261900 | 222, 224 |\n"
    );
    expect(text).toContain("not by simap");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
