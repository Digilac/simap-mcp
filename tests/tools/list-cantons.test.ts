/**
 * Tests for list_cantons tool
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { Client } from "@prefecthq/fastmcp-ts/client";
import { listCantonsInputSchema as schema } from "../../src/tools/codes/list-cantons.js";
import {
  API,
  callTool,
  connectServer,
  jsonResponse,
  requestedUrls,
  type FetchMock,
} from "../helpers/in-process-server.js";

/** The 26 cantons in the order simap lists them, with their NUTS-3 codes. */
const CANTONS = [
  ["ZH", "CH040"],
  ["BE", "CH021"],
  ["LU", "CH061"],
  ["UR", "CH062"],
  ["SZ", "CH063"],
  ["OW", "CH064"],
  ["NW", "CH065"],
  ["GL", "CH051"],
  ["ZG", "CH066"],
  ["FR", "CH022"],
  ["SO", "CH024"],
  ["BS", "CH031"],
  ["BL", "CH032"],
  ["SH", "CH052"],
  ["AR", "CH053"],
  ["AI", "CH054"],
  ["SG", "CH055"],
  ["GR", "CH056"],
  ["AG", "CH033"],
  ["TG", "CH057"],
  ["TI", "CH070"],
  ["VD", "CH011"],
  ["VS", "CH012"],
  ["NE", "CH013"],
  ["GE", "CH014"],
  ["JU", "CH025"],
].map(([id, nuts3]) => ({ id, nuts3 }));

describe("list_cantons schema validation", () => {
  it("should accept empty parameters", () => {
    const result = schema.safeParse({});
    expect(result.success).toBe(true);
  });

  it("should ignore extra parameters", () => {
    const result = schema.safeParse({ unknown: "value" });
    expect(result.success).toBe(true);
  });
});

describe("list_cantons handler", () => {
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

  it("lists every canton with its name as a Markdown table", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ cantons: CANTONS }));

    const { text, isError } = await callTool(client, "list_cantons");

    expect(isError).toBe(false);
    expect(requestedUrls(fetchMock)).toEqual([`${API}/cantons/v1`]);
    expect(text.startsWith("# Swiss Cantons\n\n| Code | Name |\n|------|------|\n")).toBe(
      true
    );
    expect(text.match(/^\| [A-Z]{2} \| .+ \|$/gm)).toHaveLength(26);
    // Every canton has a name: none falls back to its code.
    expect(text).not.toMatch(/^\| ([A-Z]{2}) \| \1 \|$/m);
    expect(text).toContain("| ZH | Zürich |\n");
    expect(text).toContain("| AR | Appenzell Ausserrhoden |\n");
    expect(text).toContain("| NE | Neuchâtel |\n");
    expect(text).toContain("| GE | Genève |\n");
    expect(
      text.endsWith("\n*Use these codes with the cantons parameter of search_tenders.*")
    ).toBe(true);
  });

  it("shows the code of a canton it has no name for", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        cantons: [
          { id: "VD", nuts3: "CH011" },
          { id: "XX", nuts3: "CH099" },
        ],
      })
    );

    const { text } = await callTool(client, "list_cantons");

    expect(text).toBe(
      "# Swiss Cantons\n\n| Code | Name |\n|------|------|\n" +
        "| VD | Vaud |\n| XX | XX |\n" +
        "\n*Use these codes with the cantons parameter of search_tenders.*"
    );
  });

  it("says so when simap returns no canton", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ cantons: [] }));

    const { text, isError } = await callTool(client, "list_cantons");

    expect(isError).toBe(false);
    expect(text).toBe("No cantons found.");
  });

  it("serves a second call from the reference-data cache", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ cantons: CANTONS }));

    const first = await callTool(client, "list_cantons");
    const second = await callTool(client, "list_cantons");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(second.text).toBe(first.text);
  });

  it("returns a readable error when simap answers 404", async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 404));

    const { text, isError } = await callTool(client, "list_cantons");

    expect(isError).toBe(true);
    expect(text).toBe(
      "The requested resource was not found on simap (while retrieving cantons)."
    );
  });

  it("returns a readable error when simap answers with an unexpected shape", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ cantons: [{ id: 1 }] }));

    const { text, isError } = await callTool(client, "list_cantons");

    expect(isError).toBe(true);
    expect(text).toBe("An error occurred while retrieving cantons. Please try again.");
  });
});
