/**
 * Skill: simap-buyer-brief
 * Packaged guidance on how to brief a company on one public buyer: what it
 * buys, who wins, at what prices, and what it has open now.
 *
 * Same briefing as the `brief_buyer` prompt, for an agent that loads it on its
 * own when the user asks about a buyer. The steps, sections and rules come from
 * the prompt, so the two cannot drift apart. A Skill takes no arguments: this
 * one says what to do for a name, for a tender, and with a line of business.
 */

import { Skill } from "@prefecthq/fastmcp-ts/server";
import {
  BUYER_BRIEFING_RULES,
  BUYER_BRIEFING_STEPS,
  buildBriefingSections,
} from "../prompts/brief-buyer.js";

/** Skill name: the `skill://simap-buyer-brief/` URI segment and the frontmatter `name`. */
export const SIMAP_BUYER_BRIEF_SKILL_NAME = "simap-buyer-brief";

/**
 * Frontmatter `description`: tells the agent when to load the Skill. Without
 * ": ", which YAML quotes: FastMCP then rejects a value this long, and drops
 * every Skill of the server with it.
 */
export const SIMAP_BUYER_BRIEF_SKILL_DESCRIPTION =
  "Brief a company on one Swiss public buyer (a city, a canton, a hospital, a federal office) from its publications on simap.ch, with the simap MCP tools. " +
  "Covers what it buys, who wins, at what prices, against how many offers, and what is open now. " +
  "Use when the user asks what a public buyer purchases, who its suppliers are, what it pays, or whether its contracts are worth bidding for.";

/**
 * Builds the SKILL.md body (everything after the frontmatter). Exported for tests.
 */
export function buildSimapBuyerBriefInstructions(): string {
  return `# Briefing on a Swiss public buyer

Prepare a briefing on a public buyer from its publications on simap.ch, for a company that may bid for its contracts. The simap tools are read-only and need no account.

Write it in the user's language. Pass that language as \`lang\` (\`de\`, \`fr\`, \`it\` or \`en\`) to every tool except \`search_proc_offices\`, which has none.

## Steps

1. Identify the buyer. When the user starts from a tender, call \`get_tender_details\` with its \`projectId\` (the UUID in its simap.ch link) and \`fullRaw: true\`: the buyer is its "Contracting Authority". Otherwise, the buyer is the one the user names.
2. Find its ID or IDs. If several different buyers match, list them and ask the user which one before going further. If none does, say so and stop.
   - **From a tender.** ${BUYER_BRIEFING_STEPS.findByTender}
   - **From a name.** ${BUYER_BRIEFING_STEPS.findByName}
3. When the user names a line of business, look only at that one. ${BUYER_BRIEFING_STEPS.focus} Otherwise, look at everything this buyer purchases: pass no domain and no code.
4. ${BUYER_BRIEFING_STEPS.openCalls}
5. ${BUYER_BRIEFING_STEPS.awards}
6. **From a tender only.** ${BUYER_BRIEFING_STEPS.closestAwards}
7. Write the briefing below using only the data returned by these tools.

## Briefing

Start with one sentence: how many awards you read, and their oldest and newest publication dates. If the last page of awards still gave a \`lastItem\`, say that there may be older ones you did not read and, when you looked at everything, that a briefing on one line of business goes further back. If simap returns no award, say so, leave out the sections that need them and, when you started from a tender, offer to look at the other offices of the same buyer.

${buildBriefingSections("either")}

## Rules

${BUYER_BRIEFING_RULES}
`;
}

/**
 * Builds the immutable Skill snapshot. Exported for tests.
 */
export function createSimapBuyerBriefSkill(): Promise<Skill> {
  return Skill.create({
    name: SIMAP_BUYER_BRIEF_SKILL_NAME,
    description: SIMAP_BUYER_BRIEF_SKILL_DESCRIPTION,
    instructions: buildSimapBuyerBriefInstructions(),
  });
}
