/**
 * Skill: simap-workflow
 * Packaged guidance on how to chain the simap tools: pick the filters, search,
 * open the results, check their history and analyze a tender.
 *
 * Published through the MCP Skills extension. The analysis part reuses the
 * sections and rules of the `analyze_tender` prompt, so the Skill and the
 * prompt cannot drift apart. The Skill only documents the existing tools; it
 * adds no behavior.
 */

import { Skill } from "@prefecthq/fastmcp-ts/server";
import {
  TENDER_ANALYSIS_RULES,
  TENDER_ANALYSIS_SECTIONS,
} from "../prompts/analyze-tender.js";

/** Skill name: the `skill://simap-workflow/` URI segment and the frontmatter `name`. */
export const SIMAP_WORKFLOW_SKILL_NAME = "simap-workflow";

/** Frontmatter `description`: tells the agent when to load the Skill. */
export const SIMAP_WORKFLOW_SKILL_DESCRIPTION =
  "Find, filter and analyze Swiss public tenders on simap.ch with the simap MCP tools. " +
  "Use when the user asks about Swiss public procurement, simap tenders or awards, " +
  "CPV or BKP codes, a canton's or a buyer's tenders, or whether to bid on a tender.";

/**
 * Builds the SKILL.md body (everything after the frontmatter). Exported for tests.
 */
export function buildSimapWorkflowInstructions(): string {
  return `# simap.ch tender workflow

The simap tools read Switzerland's public procurement platform, simap.ch. They are read-only and need no account. Chain them in the order below. For a briefing on one buyer (what it buys, who wins, at what prices), follow the \`simap-buyer-brief\` Skill instead.

## 1. Choose the filters

- **Line of business.** \`domains\` is the quickest way to a subject: \`hvac\`, \`it\`, \`cleaning\`, \`architecture\` and others, for construction trades, planning, services and supplies. Each one stands for the CPV and BKP codes that buyers use. Call \`list_domains\` in the user's language when a trade word is unclear or no domain is an obvious match. Domains add up, and so do codes given with them: a second one widens the search, it does not narrow it.
- **Precise subject.** When no domain fits, or a domain is too broad, use codes instead. \`search_tenders\` filters on CPV codes (\`cpvCodes\`, 8 digits) and, for construction, BKP codes (\`bkpCodes\`). Find them with \`search_cpv_codes\` or \`browse_cpv_tree\`, and \`search_bkp_codes\` or \`browse_bkp_tree\`. When several codes fit, pass them all. A code also finds every code below it. Buyers choose the codes, sometimes badly: when completeness matters, make a second search with the trade as \`search\` text, without domains or codes (in one call, text and codes must both match).
- **NPK and OAG codes.** \`search_npk_codes\`, \`browse_npk_tree\`, \`search_oag_codes\` and \`browse_oag_tree\` explain construction positions and object types. \`search_tenders\` has no filter for them: use them to read a tender, or to pick words for a \`search\` text.
- **Region.** \`cantons\` takes two-letter codes such as \`BE\`, \`VD\`, \`GE\` or \`ZH\`. Call \`list_cantons\` when unsure.
- **Buyer.** \`issuedByOrganizations\` takes an institution ID from \`list_institutions\` (every office of that institution) or a procurement office ID from \`search_proc_offices\` (that office only).
- **Kind of contract.** \`projectSubTypes\` (construction, service, supply, competitions, studies and requests for information), \`processTypes\` (open, selective, invitation, direct, no_process) and \`pubTypes\` (tender, award_tender, revocation and others).

## 2. Search

Call \`search_tenders\` with these filters.

- **Dates.** \`publicationFrom\` and \`publicationUntil\` (\`YYYY-MM-DD\`) filter on the date of the latest publication. With no filter at all, the tool only returns what was published today (Europe/Zurich). Any other filter turns that default off, so a search on a canton or a code alone covers every date. Set \`publicationFrom\` when the user wants recent publications. A recent publication can be an award, and an older call for tenders can still be open: for the calls that can still be answered, set \`openOnly: true\`. It drops the calls whose deadline has passed and shows the deadline of the others. Used alone, it counts as a filter and covers every date. A page can hold few results or none: go on with the \`lastItem\` it gives. A project with one lot awarded and others still open is not found this way.
- **Awards.** For who won, at what price and against how many offers, call \`search_awards\` instead: it takes the same filters, except \`pubTypes\` and \`openOnly\`, and gives all of that in one call. With no filter, it returns the latest awards of any date. \`search\` does not look at winners' names: to find a company's awards, search a buyer, a code or a region and read the winners. Do not add up prices without reading their notes: some are unit prices, ranges or in another currency. In a competition or a study contract, the list can hold every ranked participant, and the amounts can be prizes or compensation, not contract values.
- **Text.** \`search\` needs at least 3 characters. simap returns the tenders that contain any of the words, newest first. Put \`+\` before each word to require them all (\`+school +roof\`), or double quotes around an exact phrase such as a title.
- **Language.** \`lang\` (\`de\`, \`fr\`, \`it\`, \`en\`; default \`en\`) picks the language of titles. Use the user's language.
- **Pages.** When the output says "There may be more results", call again with the same filters and the \`lastItem\` it gives, until it says that the last page was reached or gives no \`lastItem\`. If the first call was \`search_tenders\` with no filter, pass the date it covered (today in Europe/Zurich, \`YYYY-MM-DD\`) as \`publicationFrom\` on every next page, and keep that same date even if midnight passes while paging: \`lastItem\` counts as a filter and would turn the today-only default off.

## 3. Open the results

Call \`get_tender_details\` with the "Project ID" of each result worth a closer look. The "Publication Type" in the results tells a call for tenders from an award or an abandonment; for a project with lots, each lot shows its own. Leave \`publicationId\` out to get the latest publication. For a project with lots, that is the most recently published lot: to read another lot, call again with the "Publication ID" listed under it. Set \`fullRaw\` only when the structured fields are not enough.

## 4. Check the history

Call \`get_publication_history\` with the "Publication ID" from the details (under "Latest Publication"). For a project with lots, each lot has its own history: call it for each lot you look at, with the "Publication ID" and the "Lot ID" (as \`lotId\`) listed under that lot. It shows corrections, cancellations and awards that change the tender.

## 5. Analyze a tender

When the user asks what a tender involves or whether to bid, write this analysis from the tool output. The \`analyze_tender\` prompt asks for the same analysis from a single simap.ch link.

${TENDER_ANALYSIS_SECTIONS}

## Rules

${TENDER_ANALYSIS_RULES}
`;
}

/**
 * Builds the immutable Skill snapshot. Exported for tests.
 */
export function createSimapWorkflowSkill(): Promise<Skill> {
  return Skill.create({
    name: SIMAP_WORKFLOW_SKILL_NAME,
    description: SIMAP_WORKFLOW_SKILL_DESCRIPTION,
    instructions: buildSimapWorkflowInstructions(),
  });
}
