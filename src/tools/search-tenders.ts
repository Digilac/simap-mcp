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
import { formatProject, formatHeader, formatOpenDeadline } from "../utils/formatting.js";
import { toolErrorResult, toToolErrorResult } from "../utils/errors.js";
import { withOfficialNotice } from "../utils/official-notice.js";
import { registerTool } from "../utils/register-tool.js";
import { formatDomains } from "./domains.js";
import { readPublications } from "./publication-reads.js";
import { searchFilterFields, swappedDatesMessage } from "./search-filters.js";
import { buildTenderSearchQuery } from "./search-tenders-params.js";

/** Publications that can be answered: an offer, an application or information. */
const OPEN_CALL_TYPES = [
  "tender",
  "competition",
  "study_contract",
  "request_for_information",
] as const;

/**
 * Schema for search_tenders parameters.
 * Exported so tests can import the source of truth instead of redefining it.
 */
export const searchTendersInputSchema = z.object({
  ...searchFilterFields,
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
  openOnly: z
    .boolean()
    .optional()
    .describe(
      "Only calls whose deadline to submit or apply has not passed, each with its deadline. simap cannot filter on deadlines, so each page of results is read and checked: a page can keep few results, or none. Limits pubTypes to tender, competition, study_contract and request_for_information"
    ),
});
export type SearchTendersInput = z.infer<typeof searchTendersInputSchema>;

/**
 * Handler for search_tenders.
 */
async function handler(params: SearchTendersInput) {
  const startedAt = Date.now();
  const { lang, openOnly } = params;
  let { pubTypes } = params;

  const swappedDates = swappedDatesMessage(params);
  if (swappedDates) return toolErrorResult(swappedDates);

  if (openOnly) {
    const openTypes: readonly string[] = OPEN_CALL_TYPES;
    const others = (pubTypes ?? []).filter((type) => !openTypes.includes(type));
    if (others.length > 0) {
      return toolErrorResult(
        `openOnly keeps calls that can still be answered, and ${others.join(", ")} cannot. Use it with ${OPEN_CALL_TYPES.join(", ")}, or without pubTypes.`
      );
    }
    if (!pubTypes?.length) pubTypes = [...OPEN_CALL_TYPES];
  }

  const queryParams = buildTenderSearchQuery({ ...params, pubTypes });

  try {
    const data = await simap.get<ProjectsSearchResponse>(ENDPOINTS.PROJECT_SEARCH, {
      params: queryParams,
      schema: ProjectsSearchResponseSchema,
    });

    if (data.projects.length === 0) {
      const message = params.lastItem
        ? "No results after this lastItem: the last page was reached."
        : "No tenders found matching these criteria.";
      return `${message}\n\n${formatDomains(params.domains)}`.trimEnd();
    }

    // simap sends a token with every page that has results, the last one too: a
    // page that is not full is the last, a full one can be.
    const itemsPerPage = data.pagination.itemsPerPage ?? 20;
    const nextPage =
      data.pagination.lastItem && data.projects.length >= itemsPerPage
        ? `\n*Page of ${data.projects.length} results (${itemsPerPage} per page). There may be more results. Use lastItem: "${data.pagination.lastItem}" to retrieve the next page.*`
        : "";

    let entries = data.projects.map((project) => formatProject(project, lang));
    if (openOnly) {
      const details = await readPublications(
        data.projects.map(({ id, publicationId }) => ({ projectId: id, publicationId })),
        "search_tenders",
        startedAt
      );
      const now = new Date();
      entries = entries.flatMap((entry, index) => {
        const deadline = formatOpenDeadline(details[index], lang, now);
        return deadline === null ? [] : [entry + deadline];
      });
    }
    const passed = data.projects.length - entries.length;
    const leftOut =
      passed > 0
        ? `*Left out of this page: ${passed} whose deadline has passed.*\n\n`
        : "";

    if (entries.length === 0) {
      return `No open calls on this page.\n\n${formatDomains(params.domains)}${leftOut}${nextPage}`.trimEnd();
    }

    const result =
      formatHeader("simap Search Results", entries.length) +
      formatDomains(params.domains) +
      leftOut +
      entries.map((entry) => `${entry}\n---\n\n`).join("") +
      nextPage;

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
        "Search public tenders on simap.ch with filters by date, canton, line of business, CPV codes, and other criteria",
      input: searchTendersInputSchema,
    },
    handler
  );
}
