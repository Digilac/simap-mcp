/**
 * Tests for get_publication_history tool
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { Client } from "@prefecthq/fastmcp-ts/client";
import { getPublicationHistoryInputSchema as schema } from "../../src/tools/organizations/get-publication-history.js";
import { OFFICIAL_NOTICE } from "../../src/utils/official-notice.js";
import {
  API,
  callTool,
  connectServer,
  jsonResponse,
  requestedUrls,
  type FetchMock,
} from "../helpers/in-process-server.js";

const PUBLICATION_ID = "550e8400-e29b-41d4-a716-446655440000";
const LOT_ID = "660e8400-e29b-41d4-a716-446655440001";
const PAST_ID = "14ae742d-ab60-4553-9b1e-9d1320fe18f7";

describe("get_publication_history schema validation", () => {
  describe("publicationId parameter", () => {
    it("should accept valid UUID", () => {
      const result = schema.safeParse({ publicationId: PUBLICATION_ID });
      expect(result.success).toBe(true);
    });

    it("should reject invalid UUID", () => {
      const result = schema.safeParse({ publicationId: "not-a-uuid" });
      expect(result.success).toBe(false);
    });

    it("should reject empty string", () => {
      const result = schema.safeParse({ publicationId: "" });
      expect(result.success).toBe(false);
    });

    it("should require publicationId", () => {
      const result = schema.safeParse({});
      expect(result.success).toBe(false);
    });
  });

  describe("lotId parameter", () => {
    it("should accept valid UUID for lotId", () => {
      const result = schema.safeParse({ publicationId: PUBLICATION_ID, lotId: LOT_ID });
      expect(result.success).toBe(true);
    });

    it("should accept missing lotId", () => {
      const result = schema.safeParse({ publicationId: PUBLICATION_ID });
      expect(result.success).toBe(true);
    });

    it("should reject invalid UUID for lotId", () => {
      const result = schema.safeParse({
        publicationId: PUBLICATION_ID,
        lotId: "invalid-uuid",
      });
      expect(result.success).toBe(false);
    });
  });
});

describe("get_publication_history handler", () => {
  let client: Client;
  let fetchMock: FetchMock;

  /** A past publication as simap returns it; override the fields a test needs. */
  function past(overrides: Record<string, unknown> = {}) {
    return {
      id: PAST_ID,
      publicationDate: "2024-01-15",
      lotNumber: null,
      projectSubType: "service",
      processType: "open",
      publicationNumber: "15744-01",
      pubType: "tender",
      corrected: false,
      ...overrides,
    };
  }

  function answer(...pastPublications: unknown[]): void {
    fetchMock.mockResolvedValue(jsonResponse({ pastPublications }));
  }

  beforeEach(async () => {
    ({ client, fetchMock } = await connectServer());
  });

  afterEach(async () => {
    await client.close();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("formats a past publication", async () => {
    answer(past());

    const { text, isError } = await callTool(client, "get_publication_history", {
      publicationId: PUBLICATION_ID,
    });

    expect(isError).toBe(false);
    expect(requestedUrls(fetchMock)).toEqual([
      `${API}/publications/v1/publication/${PUBLICATION_ID}/past-publications`,
    ]);
    expect(text).toBe(
      "# Publication History\n\n1 previous publication(s).\n\n" +
        "## 15744-01 - Tender\n\n" +
        "- **Date:** 2024-01-15\n" +
        "- **Project Type:** service\n" +
        "- **Process:** open\n" +
        `- **ID:** \`${PAST_ID}\`\n\n` +
        "*To see full details, use get_tender_details with the projectId of this project and one of these IDs as publicationId.*\n\n" +
        `> ${OFFICIAL_NOTICE.en}\n`
    );
  });

  it("filters by lot when a lotId is given", async () => {
    answer();

    const { text } = await callTool(client, "get_publication_history", {
      publicationId: PUBLICATION_ID,
      lotId: LOT_ID,
    });

    expect(requestedUrls(fetchMock)).toEqual([
      `${API}/publications/v1/publication/${PUBLICATION_ID}/past-publications?lotId=${LOT_ID}`,
    ]);
    // The other lots may have a history: this answer is about one lot only.
    expect(text).toBe("No previous publications found for this lot.");
  });

  it.each([
    ["advance_notice", "Advance Notice"],
    ["request_for_information", "Request for Information"],
    ["tender", "Tender"],
    ["competition", "Competition"],
    ["study_contract", "Study Contract"],
    ["award_tender", "Award"],
    ["award_study_contract", "Award (Study)"],
    ["award_competition", "Award (Competition)"],
    ["direct_award", "Direct Award"],
    ["participant_selection", "Participant Selection"],
    ["selective_offering_phase", "Selective Offering Phase"],
    ["correction", "Correction"],
    ["revocation", "Revocation"],
    ["abandonment", "Abandonment"],
  ])("labels a %s publication as %s", async (pubType, label) => {
    answer(past({ pubType }));

    const { text } = await callTool(client, "get_publication_history", {
      publicationId: PUBLICATION_ID,
    });

    expect(text).toContain(`## 15744-01 - ${label}\n`);
  });

  it("shows a publication type it has no label for as simap sent it", async () => {
    answer(past({ pubType: "future_pub_type" }));

    const { text } = await callTool(client, "get_publication_history", {
      publicationId: PUBLICATION_ID,
    });

    expect(text).toContain("## 15744-01 - future_pub_type\n");
  });

  it("shows the lot number, including lot 0, and the correction flag", async () => {
    answer(
      past({ publicationNumber: "1-01", lotNumber: 0 }),
      past({
        publicationNumber: "1-02",
        lotNumber: 3,
        pubType: "correction",
        corrected: true,
      })
    );

    const { text } = await callTool(client, "get_publication_history", {
      publicationId: PUBLICATION_ID,
    });

    expect(text).toContain("2 previous publication(s).");
    const [first, second] = text.split("## ").slice(1);
    expect(first).toContain("- **Lot:** 0\n");
    expect(first).not.toContain("Corrected");
    expect(second).toContain("- **Lot:** 3\n");
    expect(second).toContain("- **Corrected:** Yes\n");
  });

  it("omits the lot line when simap gives no lot number", async () => {
    const withoutLot: Record<string, unknown> = past();
    delete withoutLot.lotNumber;
    answer(withoutLot);

    const { text, isError } = await callTool(client, "get_publication_history", {
      publicationId: PUBLICATION_ID,
    });

    expect(isError).toBe(false);
    expect(text).toContain("## 15744-01 - Tender\n");
    expect(text).not.toContain("**Lot:**");
  });

  it("says so when there is no previous publication", async () => {
    answer();

    const { text, isError } = await callTool(client, "get_publication_history", {
      publicationId: PUBLICATION_ID,
    });

    expect(isError).toBe(false);
    expect(text).toBe("No previous publications found for this project.");
  });

  // What simap answers for a project with lots when no lot is given.
  const badRequest = { errorCode: "E0003", message: "Bad request!" };

  it("asks for the lotId when simap refuses a call without one", async () => {
    fetchMock.mockResolvedValue(jsonResponse(badRequest, 400));

    const { text, isError } = await callTool(client, "get_publication_history", {
      publicationId: PUBLICATION_ID,
    });

    expect(isError).toBe(true);
    expect(text).toContain("simap needs a lotId");
    expect(text).toContain('"Lot ID" that get_tender_details shows');
  });

  it("does not ask for a lotId that was given", async () => {
    fetchMock.mockResolvedValue(jsonResponse(badRequest, 400));

    const { text, isError } = await callTool(client, "get_publication_history", {
      publicationId: PUBLICATION_ID,
      lotId: LOT_ID,
    });

    expect(isError).toBe(true);
    expect(text).toContain("simap rejected the request");
  });

  it("returns a readable error when the publication does not exist", async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 404));

    const { text, isError } = await callTool(client, "get_publication_history", {
      publicationId: PUBLICATION_ID,
    });

    expect(isError).toBe(true);
    expect(text).toBe(
      "The requested resource was not found on simap (while retrieving publication history)."
    );
  });

  it("rejects a publicationId that is not a UUID without calling simap", async () => {
    const { text, isError } = await callTool(client, "get_publication_history", {
      publicationId: "../../auth",
    });

    expect(isError).toBe(true);
    expect(text).toContain("Invalid arguments for tool get_publication_history");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
