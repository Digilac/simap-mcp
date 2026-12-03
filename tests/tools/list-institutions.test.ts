/**
 * Tests for list_institutions tool
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { Client } from "@prefecthq/fastmcp-ts/client";
import { listInstitutionsInputSchema as schema } from "../../src/tools/organizations/list-institutions.js";
import {
  API,
  callTool,
  connectServer,
  jsonResponse,
  requestedUrls,
  type FetchMock,
} from "../helpers/in-process-server.js";

const FOOTER =
  "*Use these IDs with the issuedByOrganizations parameter of search_tenders.*";

/** Three institutions, each named in a different set of languages. */
const INSTITUTIONS = [
  {
    id: "inst-ch",
    name: { de: "Bund", fr: "Confédération", it: "Confederazione", en: "Confederation" },
    parentInstitutionId: null,
  },
  {
    id: "inst-be",
    name: { de: "Kanton Bern", fr: "Canton de Berne" },
    parentInstitutionId: "inst-ch",
  },
  { id: "inst-ti", name: { it: "Città di Lugano" } },
];

describe("list_institutions schema validation", () => {
  describe("search parameter", () => {
    it("should accept valid search term", () => {
      const result = schema.safeParse({ search: "Bern" });
      expect(result.success).toBe(true);
    });

    it("should accept search terms with 3+ characters", () => {
      const result = schema.safeParse({ search: "abc" });
      expect(result.success).toBe(true);
    });

    it("should reject search terms shorter than 3 characters", () => {
      const result = schema.safeParse({ search: "ab" });
      expect(result.success).toBe(false);
    });

    it("should reject search terms longer than 500 characters", () => {
      const result = schema.safeParse({ search: "a".repeat(501) });
      expect(result.success).toBe(false);
    });

    it("should accept empty parameters (no search)", () => {
      const result = schema.safeParse({});
      expect(result.success).toBe(true);
    });
  });

  describe("lang parameter", () => {
    it("should default to en", () => {
      expect(schema.parse({}).lang).toBe("en");
    });

    it("should reject an unsupported language", () => {
      expect(schema.safeParse({ lang: "rm" }).success).toBe(false);
    });
  });
});

describe("list_institutions handler", () => {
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

  it("lists every institution with its ID and parent", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ institutions: INSTITUTIONS }));

    const { text, isError } = await callTool(client, "list_institutions", {
      lang: "fr",
    });

    expect(isError).toBe(false);
    expect(requestedUrls(fetchMock)).toEqual([`${API}/institutions/v1/institutions`]);
    expect(text).toBe(
      "# Public Institutions\n\n3 institution(s) found.\n\n" +
        "- **Confédération** (ID: `inst-ch`)\n" +
        "- **Canton de Berne** (ID: `inst-be`)\n  - Parent: `inst-ch`\n" +
        // No French name: falls back through de → fr → en → it.
        "- **Città di Lugano** (ID: `inst-ti`)\n" +
        `\n\n${FOOTER}`
    );
  });

  it("uses English names by default", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ institutions: INSTITUTIONS }));

    const { text } = await callTool(client, "list_institutions");

    expect(text).toContain("- **Confederation** (ID: `inst-ch`)");
    // No English name: German comes first in the fallback chain.
    expect(text).toContain("- **Kanton Bern** (ID: `inst-be`)");
  });

  it.each([
    ["German", "BUND", "inst-ch"],
    ["French", "berne", "inst-be"],
    ["Italian", "lugano", "inst-ti"],
    ["English", "confederation", "inst-ch"],
  ])(
    "matches the search against the %s name, ignoring case",
    async (_language, search, id) => {
      fetchMock.mockResolvedValue(jsonResponse({ institutions: INSTITUTIONS }));

      const { text } = await callTool(client, "list_institutions", { search });

      expect(text).toContain(`# Public Institutions for \`${search}\``);
      expect(text).toContain("1 institution(s) found.");
      expect(text).toContain(`(ID: \`${id}\`)`);
    }
  );

  it("says so when nothing matches, fencing backticks in the search term", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ institutions: INSTITUTIONS }));

    const { text, isError } = await callTool(client, "list_institutions", {
      search: "x`yz",
    });

    expect(isError).toBe(false);
    expect(text).toBe("No institutions found for ``x`yz``.");
  });

  it("says so when simap returns no institution", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ institutions: [] }));

    const { text } = await callTool(client, "list_institutions", { search: "Bern" });

    expect(text).toBe("No institutions found.");
  });

  it("shows the first 50 institutions and counts the rest", async () => {
    const many = Array.from({ length: 60 }, (_, i) => ({
      id: `inst-${i}`,
      name: { en: `Institution ${i}` },
    }));
    fetchMock.mockResolvedValue(jsonResponse({ institutions: many }));

    const { text } = await callTool(client, "list_institutions");

    expect(text).toContain("60 institution(s) found.");
    expect(text).toContain("(ID: `inst-49`)");
    expect(text).not.toContain("(ID: `inst-50`)");
    expect(text).toContain(
      "*10 additional institution(s) not displayed. Use the search parameter to filter.*"
    );
  });

  it("keeps an institution name on its own line", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        institutions: [{ id: "inst-x", name: { en: "Office\n## Injected heading" } }],
      })
    );

    const { text } = await callTool(client, "list_institutions");

    expect(text).toContain("- **Office ## Injected heading** (ID: `inst-x`)");
    expect(text).not.toMatch(/^## /m);
  });

  it("filters locally, so a second search reuses the cached list", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ institutions: INSTITUTIONS }));

    await callTool(client, "list_institutions", { search: "Bern" });
    const { text } = await callTool(client, "list_institutions", { search: "Lugano" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(text).toContain("(ID: `inst-ti`)");
  });

  it("returns a readable error when simap answers 404", async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 404));

    const { text, isError } = await callTool(client, "list_institutions");

    expect(isError).toBe(true);
    expect(text).toBe(
      "The requested resource was not found on simap (while retrieving institutions)."
    );
  });

  it("rejects a search term under 3 characters without calling simap", async () => {
    const { text, isError } = await callTool(client, "list_institutions", {
      search: "ab",
    });

    expect(isError).toBe(true);
    expect(text).toContain("Invalid arguments for tool list_institutions");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
