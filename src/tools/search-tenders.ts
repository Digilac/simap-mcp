/**
 * Tool: search_tenders
 * Search public procurement tenders on simap.ch
 */

import type { FastMCP } from "@prefecthq/fastmcp-ts/server";
import { z } from "zod";
import { simap } from "../api/client.js";
import { ENDPOINTS } from "../api/endpoints.js";
import type { ProjectsSearchResponse } from "../types/api.js";
import { ProjectsSearchResponseSchema } from "../types/schemas.js";
import { formatProject, formatHeader } from "../utils/formatting.js";
import { toolErrorResult, toToolErrorResult } from "../utils/errors.js";
import { withOfficialNotice } from "../utils/official-notice.js";
import { registerTool } from "../utils/register-tool.js";
import { buildTenderSearchQuery } from "./search-tenders-params.js";

/**
 * Valid Swiss canton codes.
 */
const SWISS_CANTONS = [
  "AG",
  "AI",
  "AR",
  "BE",
  "BL",
  "BS",
  "FR",
  "GE",
  "GL",
  "GR",
  "JU",
  "LU",
  "NE",
  "NW",
  "OW",
  "SG",
  "SH",
  "SO",
  "SZ",
  "TG",
  "TI",
  "UR",
  "VD",
  "VS",
  "ZG",
  "ZH",
] as const;

/**
 * Schema for search_tenders parameters.
 * Exported so tests can import the source of truth instead of redefining it.
 */
export const searchTendersInputSchema = z.object({
  search: z
    .string()
    .min(3)
    .max(500)
    .optional()
    .describe(
      'Search text (min 3 characters). Matches tenders with ANY of the words, newest first. Put + before each word to require them all (+school +roof), or double quotes around an exact phrase ("school roof")'
    ),
  publicationFrom: z.iso
    .date("Must be an existing date, YYYY-MM-DD")
    .optional()
    .describe("Publication start date (format YYYY-MM-DD)"),
  publicationUntil: z.iso
    .date("Must be an existing date, YYYY-MM-DD")
    .optional()
    .describe("Publication end date (format YYYY-MM-DD)"),
  projectSubTypes: z
    .array(
      z.enum([
        "construction",
        "service",
        "supply",
        "project_competition",
        "idea_competition",
        "overall_performance_competition",
        "project_study",
        "idea_study",
        "overall_performance_study",
        "request_for_information",
      ])
    )
    .max(10)
    .optional()
    .describe("Project types to filter"),
  cantons: z
    .array(z.enum(SWISS_CANTONS))
    .max(26)
    .optional()
    .describe("Swiss cantons (e.g., BE, VD, GE, ZH)"),
  processTypes: z
    .array(z.enum(["open", "selective", "invitation", "direct", "no_process"]))
    .max(5)
    .optional()
    .describe("Process types (open, selective, invitation, direct, no_process)"),
  pubTypes: z
    .array(
      z.enum([
        "advance_notice",
        "request_for_information",
        "tender",
        "competition",
        "study_contract",
        "award_tender",
        "award_study_contract",
        "award_competition",
        "direct_award",
        "participant_selection",
        "selective_offering_phase",
        "revocation",
        "abandonment",
      ])
    )
    .max(14)
    .optional()
    .describe(
      "Publication types (tender, award_tender, revocation, etc.). A corrected call keeps its type: there is no correction type"
    ),
  cpvCodes: z
    .array(z.string().regex(/^[0-9]{8}$/))
    .max(50)
    .optional()
    .describe("CPV codes (8 digits, e.g., 72000000 for IT services)"),
  bkpCodes: z
    .array(z.string().regex(/^[0-9]{1,3}(\.[0-9])?$/))
    .max(50)
    .optional()
    .describe("BKP codes for construction (e.g., 211 for masonry)"),
  issuedByOrganizations: z
    .array(z.string().uuid())
    .max(50)
    .optional()
    .describe("UUIDs of issuing organizations"),
  lastItem: z
    .string()
    .regex(/^\d{8}\|.+$/, "Invalid pagination token format")
    .optional()
    .describe("Pagination token (format: date|projectNumber) to retrieve the next page"),
  lang: z
    .enum(["de", "fr", "it", "en"])
    .default("en")
    .describe("Preferred language for results"),
});
export type SearchTendersInput = z.infer<typeof searchTendersInputSchema>;

/**
 * Handler for search_tenders.
 */
async function handler(params: SearchTendersInput) {
  const { lang, publicationFrom, publicationUntil } = params;

  // simap answers this with an empty list, as if no tender matched.
  if (publicationFrom && publicationUntil && publicationFrom > publicationUntil) {
    return toolErrorResult(
      `publicationFrom (${publicationFrom}) is after publicationUntil (${publicationUntil}). Swap them or correct one.`
    );
  }

  const queryParams = buildTenderSearchQuery(params);

  try {
    const data = await simap.get<ProjectsSearchResponse>(ENDPOINTS.PROJECT_SEARCH, {
      params: queryParams,
      schema: ProjectsSearchResponseSchema,
    });

    if (data.projects.length === 0) {
      return params.lastItem
        ? "No results after this lastItem: the last page was reached."
        : "No tenders found matching these criteria.";
    }

    let result = formatHeader("simap Search Results", data.projects.length);

    for (const project of data.projects) {
      result += formatProject(project, lang);
      result += "\n---\n\n";
    }

    // simap sends a token with every page that has results, the last one too: a
    // page that is not full is the last, a full one can be.
    const itemsPerPage = data.pagination.itemsPerPage ?? 20;
    if (data.pagination.lastItem && data.projects.length >= itemsPerPage) {
      result += `\n*Page of ${data.projects.length} results (${itemsPerPage} per page). `;
      result += `There may be more results. Use lastItem: "${data.pagination.lastItem}" to retrieve the next page.*`;
    }

    return withOfficialNotice(result, lang);
  } catch (error) {
    return toToolErrorResult(error, {
      toolName: "search_tenders",
      action: "searching tenders",
    });
  }
}

/**
 * Registers the search_tenders tool.
 */
export function registerSearchTenders(server: FastMCP): void {
  registerTool(
    server,
    {
      name: "search_tenders",
      title: "Search Tenders",
      description:
        "Search public tenders on simap.ch with filters by date, canton, CPV codes, and other criteria",
      input: searchTendersInputSchema,
    },
    handler
  );
}
