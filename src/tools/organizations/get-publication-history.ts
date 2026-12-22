/**
 * Tool: get_publication_history
 * Get the publication history for a project.
 */

import type { FastMCP } from "@prefecthq/fastmcp-ts/server";
import { z } from "zod";
import { simap } from "../../api/client.js";
import { ENDPOINTS } from "../../api/endpoints.js";
import { SimapApiError, type PastPublicationsResponse } from "../../types/api.js";
import { PastPublicationsResponseSchema } from "../../types/schemas.js";
import { toToolErrorResult, toolErrorResult } from "../../utils/errors.js";
import { withOfficialNotice } from "../../utils/official-notice.js";
import { registerTool } from "../../utils/register-tool.js";

/**
 * Schema for get_publication_history parameters.
 */
export const getPublicationHistoryInputSchema = z.object({
  publicationId: z.string().uuid().describe("Current publication ID (UUID)"),
  lotId: z
    .string()
    .uuid()
    .optional()
    .describe("Lot ID (UUID). Required for a project with lots; leave out otherwise"),
});
export type GetPublicationHistoryInput = z.infer<typeof getPublicationHistoryInputSchema>;

/**
 * Maps pubType to a human-readable English label.
 */
function getPubTypeLabel(pubType: string): string {
  const labels: Record<string, string> = {
    advance_notice: "Advance Notice",
    request_for_information: "Request for Information",
    tender: "Tender",
    competition: "Competition",
    study_contract: "Study Contract",
    award_tender: "Award",
    award_study_contract: "Award (Study)",
    award_competition: "Award (Competition)",
    direct_award: "Direct Award",
    participant_selection: "Participant Selection",
    selective_offering_phase: "Selective Offering Phase",
    correction: "Correction",
    revocation: "Revocation",
    abandonment: "Abandonment",
  };
  return labels[pubType] || pubType;
}

/**
 * Handler for get_publication_history.
 */
async function handler(params: GetPublicationHistoryInput) {
  const { publicationId, lotId } = params;

  try {
    const queryParams: Record<string, string | undefined> = {};
    if (lotId) {
      queryParams.lotId = lotId;
    }

    const data = await simap.get<PastPublicationsResponse>(
      ENDPOINTS.PAST_PUBLICATIONS(publicationId),
      { params: queryParams, schema: PastPublicationsResponseSchema }
    );

    if (!data.pastPublications || data.pastPublications.length === 0) {
      return `No previous publications found for this ${lotId ? "lot" : "project"}.`;
    }

    let result = `# Publication History\n\n`;
    result += `${data.pastPublications.length} previous publication(s).\n\n`;

    for (const pub of data.pastPublications) {
      const typeLabel = getPubTypeLabel(pub.pubType);
      result += `## ${pub.publicationNumber} - ${typeLabel}\n\n`;
      result += `- **Date:** ${pub.publicationDate}\n`;
      result += `- **Project Type:** ${pub.projectSubType}\n`;
      result += `- **Process:** ${pub.processType}\n`;
      if (pub.lotNumber !== undefined && pub.lotNumber !== null) {
        result += `- **Lot:** ${pub.lotNumber}\n`;
      }
      if (pub.corrected) {
        result += `- **Corrected:** Yes\n`;
      }
      result += `- **ID:** \`${pub.id}\`\n\n`;
    }

    result += `*To see full details, use get_tender_details with the projectId of this project and one of these IDs as publicationId.*`;

    // The tool has no `lang`: its whole output is in English.
    return withOfficialNotice(result, "en");
  } catch (error) {
    // simap answers 400 when the project has lots and no lot is given. A
    // publication without history is a 200 with an empty list.
    if (error instanceof SimapApiError && error.statusCode === 400 && !lotId) {
      console.error("get_publication_history error:", error);
      return toolErrorResult(
        'simap needs a lotId to return this history, as it does for every project with lots. Call get_publication_history again with the "Lot ID" that get_tender_details shows under the lot.'
      );
    }

    return toToolErrorResult(error, {
      toolName: "get_publication_history",
      action: "retrieving publication history",
    });
  }
}

/**
 * Registers the get_publication_history tool.
 */
export function registerGetPublicationHistory(server: FastMCP): void {
  registerTool(
    server,
    {
      name: "get_publication_history",
      title: "Get Publication History",
      description:
        "Get the publication history for a project (corrections, awards, etc.)",
      input: getPublicationHistoryInputSchema,
    },
    handler
  );
}
