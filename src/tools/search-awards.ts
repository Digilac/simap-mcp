/**
 * Tool: search_awards
 * Search contract awards on simap.ch with their winner, price and number of offers
 */

import type { FastMCP } from "@prefecthq/fastmcp-ts/server";
import { z } from "zod";
import { simap } from "../api/client.js";
import { ENDPOINTS } from "../api/endpoints.js";
import type { ProjectSearchEntry, ProjectsSearchResponse } from "../types/api.js";
import type { Language } from "../types/index.js";
import { ProjectsSearchResponseSchema } from "../types/schemas.js";
import { toolErrorResult, toToolErrorResult } from "../utils/errors.js";
import {
  formatAward,
  formatHeader,
  formatProject,
  singleLine,
} from "../utils/formatting.js";
import { withOfficialNotice } from "../utils/official-notice.js";
import { registerTool } from "../utils/register-tool.js";
import { getTranslation } from "../utils/translation.js";
import { readPublications } from "./publication-reads.js";
import { searchFilterFields, swappedDatesMessage } from "./search-filters.js";
import { buildTenderSearchQuery } from "./search-tenders-params.js";

/** The award types of simap's search filter. */
const AWARD_FILTER = [
  "award_tender",
  "award_study_contract",
  "award_competition",
  "direct_award",
] as const;

/** What simap calls these publications in its answers. */
const AWARD_TYPES = ["award", "direct_award"];

/**
 * Each award takes one request, and the server sends at most 60 per minute. A
 * project with lots has one award per lot, sometimes dozens.
 */
const MAX_LOT_AWARDS = 10;
const MAX_AWARDS = 30;

/**
 * Schema for search_awards parameters.
 * Exported so tests can import the source of truth.
 */
export const searchAwardsInputSchema = z.object({
  ...searchFilterFields,
  limit: z
    .number()
    .int()
    .min(1)
    .max(20)
    .default(10)
    .describe(
      "Maximum number of projects to return (1-20). Each award is read one by one"
    ),
});
export type SearchAwardsInput = z.infer<typeof searchAwardsInputSchema>;

type Lot = NonNullable<ProjectSearchEntry["lots"]>[number];

interface Award {
  publicationId: string;
  /** Empty for a project without lots. */
  lots: Lot[];
}

interface ProjectAwards {
  project: ProjectSearchEntry;
  awards: Award[];
  /** Awarded lots left out: published before the start date, or one too many. */
  olderLots: number;
  extraLots: number;
}

/** The awards of a project: one, or one per awarded lot, newest first. */
function selectAwards(
  project: ProjectSearchEntry,
  publicationFrom: string | undefined
): ProjectAwards {
  const awarded = (project.lots ?? []).filter(
    (lot) => lot.publicationId && AWARD_TYPES.includes(lot.pubType ?? "")
  );
  const inPeriod = awarded
    .filter((lot) => !publicationFrom || (lot.publicationDate ?? "") >= publicationFrom)
    .sort((a, b) => (b.publicationDate ?? "").localeCompare(a.publicationDate ?? ""));

  const lotsById = new Map<string, Lot[]>();
  for (const lot of inPeriod) {
    const id = lot.publicationId as string;
    lotsById.set(id, [...(lotsById.get(id) ?? []), lot]);
  }
  const all = [...lotsById].map(([publicationId, lots]) => ({ publicationId, lots }));
  if (all.length === 0) {
    all.push({ publicationId: project.publicationId, lots: [] });
  }
  return {
    project,
    awards: all.slice(0, MAX_LOT_AWARDS),
    olderLots: awarded.length - inPeriod.length,
    extraLots: all.slice(MAX_LOT_AWARDS).flatMap(({ lots }) => lots).length,
  };
}

/** The first projects of the page, up to `limit` and to the number of requests. */
function selectProjects(
  projects: ProjectSearchEntry[],
  { limit, publicationFrom }: SearchAwardsInput
): ProjectAwards[] {
  const selected: ProjectAwards[] = [];
  let count = 0;
  for (const project of projects.slice(0, limit)) {
    const entry = selectAwards(project, publicationFrom);
    count += entry.awards.length;
    if (count > MAX_AWARDS) break;
    selected.push(entry);
  }
  return selected;
}

function formatAwardHeading(lots: Lot[], lang: Language): string {
  const names = lots.map(({ lotNumber, lotTitle }) =>
    [`Lot ${lotNumber}`, singleLine(getTranslation(lotTitle, lang))]
      .filter(Boolean)
      .join(": ")
  );
  return `\n### ${["Award", names.join("; ")].filter(Boolean).join(" — ")}\n`;
}

/** What was left out of a project's lots, and how to get it. */
function formatLeftOut({ olderLots, extraLots }: ProjectAwards, from?: string): string {
  const parts = [
    olderLots > 0 && `${olderLots} published before ${from}`,
    extraLots > 0 && `${extraLots} beyond the ${MAX_LOT_AWARDS} shown per project`,
  ].filter(Boolean);
  if (parts.length === 0) return "";
  return `\n*Awarded lots not shown: ${parts.join(", ")}. get_tender_details lists them with their Publication ID.*\n`;
}

/**
 * Handler for search_awards.
 */
async function handler(params: SearchAwardsInput) {
  const { lang, publicationFrom } = params;

  const swappedDates = swappedDatesMessage(params);
  if (swappedDates) return toolErrorResult(swappedDates);

  try {
    const { projects, pagination } = await simap.get<ProjectsSearchResponse>(
      ENDPOINTS.PROJECT_SEARCH,
      {
        params: buildTenderSearchQuery({ ...params, pubTypes: [...AWARD_FILTER] }),
        schema: ProjectsSearchResponseSchema,
      }
    );

    if (projects.length === 0) {
      return params.lastItem
        ? "No results after this lastItem: the last page was reached."
        : "No awards found matching these criteria.";
    }

    const selected = selectProjects(projects, params);
    const details = await readPublications(
      selected.flatMap(({ project, awards }) =>
        awards.map(({ publicationId }) => ({ projectId: project.id, publicationId }))
      ),
      "search_awards"
    );

    let result = formatHeader("simap Awards", selected.length);
    let index = 0;
    for (const entry of selected) {
      result += formatProject(entry.project, lang);
      for (const { publicationId, lots } of entry.awards) {
        const award = details[index++];
        result += formatAwardHeading(lots, lang);
        if (lots.length > 0) {
          result += `- **Publication ID:** ${publicationId}\n`;
          if (lots[0].publicationDate) {
            result += `- **Publication Date:** ${lots[0].publicationDate}\n`;
          }
        }
        result += award
          ? formatAward(award, lang) || "*This publication gives no award decision.*\n"
          : "*The details of this award could not be read. Try get_tender_details.*\n";
      }
      result += formatLeftOut(entry, publicationFrom);
      result += "\n---\n\n";
    }

    // simap reads a token as "after this date and project number", so a page cut
    // short goes on after the last project shown.
    const last = selected[selected.length - 1].project;
    const lastItem =
      selected.length < projects.length
        ? `${last.publicationDate.replaceAll("-", "")}|${last.projectNumber}`
        : projects.length >= (pagination.itemsPerPage ?? 20) && pagination.lastItem;
    if (lastItem) {
      result += `\n*${selected.length} project(s) shown. There may be more results. Use lastItem: "${lastItem}" to retrieve the next ones.*`;
    }

    return withOfficialNotice(result, lang);
  } catch (error) {
    return toToolErrorResult(error, {
      toolName: "search_awards",
      action: "searching awards",
    });
  }
}

/**
 * Registers the search_awards tool.
 */
export function registerSearchAwards(server: FastMCP): void {
  registerTool(
    server,
    {
      name: "search_awards",
      title: "Search Awards",
      description:
        "Search contract awards on simap.ch, newest first, with the winner, the price and the number of offers of each one. Filters by date, canton, buyer, CPV codes, and other criteria. The search text covers the tender, not the winner's name",
      input: searchAwardsInputSchema,
    },
    handler
  );
}
