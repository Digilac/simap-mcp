/**
 * Prompt: brief_buyer
 * Guides the model through a briefing on one public buyer: what it buys, who
 * wins, at what prices, and what it has open now.
 *
 * Like every prompt here, it only produces instructions: the model reads the
 * data itself through the organization and search tools.
 */

import type { FastMCP } from "@prefecthq/fastmcp-ts/server";
import { z } from "zod";
import type { Language } from "../types/index.js";
import { formatInlineCode } from "../utils/formatting.js";
import { parseTenderReference } from "./analyze-tender.js";
import { parsePromptArgs } from "./parse-args.js";

/**
 * Schema for brief_buyer arguments. MCP prompt arguments are always strings.
 * Exported so tests can import the source of truth.
 */
export const briefBuyerArgsSchema = z.object({
  buyer: z
    .string()
    .trim()
    .min(1)
    .describe("Name of the buyer, or the simap.ch link of one of its tenders"),
  focus: z
    .string()
    .trim()
    .optional()
    .describe("Line of business to look at, in plain words. Everything by default"),
});
export type BriefBuyerArgs = z.infer<typeof briefBuyerArgsSchema>;

/**
 * Pages of awards to read. Each award takes one request, of the 60 per minute
 * that the server allows itself: three pages take a minute or two.
 */
const MAX_PAGES = 3;

const LANGUAGE_NAMES: Record<Language, string> = {
  de: "German",
  fr: "French",
  it: "Italian",
  en: "English",
};

/**
 * The steps that do not depend on how the prompt was called. They are written
 * for a list where step 1 identifies the buyer, steps 4 and 5 search.
 *
 * Shared with the `simap-buyer-brief` Skill (`src/skills/simap-buyer-brief.ts`),
 * like {@link buildBriefingSections} and {@link BUYER_BRIEFING_RULES}, so the
 * prompt and the Skill always ask for the same briefing.
 */
export const BUYER_BRIEFING_STEPS = {
  findByName: `For a whole city, canton or organization, call \`list_institutions\` with a distinctive word of the name as \`search\`: an institution covers all its offices. For one department, or when no institution matches, as for most municipalities, call \`search_proc_offices\` and take the ID of every office of that buyer. Never take their "Institution ID": it can be a catch-all shared by all the municipalities of a canton. A shorter or translated name can help.`,
  // A link leads to the office that published the tender. Its canton or city
  // can have hundreds of others, whose purchases would drown those of the office.
  // Its name is not enough to find it: several offices can share almost the same.
  findByTender: `Its ID is \`base.procOfficeId\` in the full raw response. It stands for that office only, which is what the briefing covers. Only if it is missing, call \`search_proc_offices\` with a distinctive word of the name as \`search\`.`,
  focus: `Call \`list_domains\` and pass the domains that match as \`domains\` in the searches of steps 4 and 5. If none matches, find CPV codes with \`search_cpv_codes\` and pass them as \`cpvCodes\`. Say in the briefing which ones you used.`,
  openCalls: `Call \`search_tenders\` with \`issuedByOrganizations: [<IDs>]\` and \`openOnly: true\` for the calls open now. If it gives a \`lastItem\`, read one more page.`,
  awards: `Call \`search_awards\` with \`issuedByOrganizations: [<IDs>]\`, \`limit: 20\` and \`publicationFrom\` set to two years before today. While it gives a \`lastItem\`, call again with the same filters and that \`lastItem\`, up to ${MAX_PAGES} pages. Stop there even if there are more.`,
  closestAwards: `Pick up to three of these awards that look closest to the tender of step 1, and call \`get_tender_details\` with their "Project ID" and the "Publication ID" of that award, to compare what was bought. Without the "Publication ID", a project with lots gives its newest lot.`,
};

/** What the briefing starts from. The Skill cannot know, so it covers `either`. */
export type BriefingStart = "name" | "tender" | "either";

/** Builds the sections of the briefing, as Markdown `###` headings. */
export function buildBriefingSections(start: BriefingStart): string {
  const offices: Record<BriefingStart, string> = {
    name: " Name the offices that publish the most (one office can appear under several spellings).",
    tender: "",
    either:
      " When it covers several offices, name those that publish the most (one office can appear under several spellings).",
  };

  return [
    `In short
Three to five findings that matter to a company thinking of bidding.`,
    `What it buys
Table of the main kinds of purchases (trade or subject), with the number of awards and the lowest and highest price. Say that you grouped them from their titles. Give the split between open, selective, invitation and direct awards.${offices[start]}`,
    `Who wins
Table of the companies that won more than one award, with the number, the subjects and the amounts. Say so when nobody stands out.`,
    `Prices and competition
Lowest, median and highest price, and the number of offers per award. Name the kinds of contracts that draw few offers and those that draw many.`,
    `Open now
Table of the open calls with their subject, deadline, days left and simap link. List requests for information apart: they award nothing, but a call for tenders may follow. When an award you read helps to size a call up, say so.`,
    ...(start !== "name"
      ? [
          `The tender you started from
${start === "either" ? "Leave this section out, and renumber the next one, when the briefing did not start from a tender. " : ""}What is bought, its deadlines and the days left. Then the closest awards, with the winner, the price, the number of offers and how each one differs. Say so when none is comparable, and do not guess a budget.`,
        ]
      : []),
    `What to check
What the data does not tell, and what to look at before bidding.`,
  ]
    .map((section, index) => `### ${index + 1}. ${section}`)
    .join("\n\n");
}

/** Rules the model follows while it writes the briefing, as a Markdown list. */
export const BUYER_BRIEFING_RULES = `- Never invent information, and count before you write a number: every figure must come from the awards you read.
- Keep facts apart from your own reading of them. Write "may" for an interpretation.
- Count an award once: a buyer sometimes publishes the same contract twice, with the same winner, price and decision date. The lots of one project are separate awards.
- Leave out of the price figures what is not the total price of one contract: unit or hourly prices, ranges, prizes, other currencies. Read the price note and the note of each company, which can say what an amount covers; an amount far too small for the contract may be a unit price too. Say how many you left out.
- In a competition or a study (the "Type" of the project), the list can hold every ranked participant. When it ranks several companies, only rank 1 won, unless a note says otherwise; a company listed alone won, whatever its rank. The amounts are usually prizes or compensation: leave them out of the price figures. With a Type that starts with \`overall_performance\`, the amount of the winner can be the price of the contract: judge from its size, the subject and the notes, and say when you are not sure.
- Any other award can also name several companies. With the same amount, they may be partners in one contract: count the price once. With an amount each, it may be a framework contract, and the amounts ceilings: leave them out of the price figures and show them apart. When the notes give each company its own lot or part, these are separate awards at real prices.
- Never add up prices into a budget. For any other Type, "rank" does not mean that a company lost.
- Direct awards usually give no number of offers. A direct award is a legal procedure with several possible reasons: report it, do not judge it.
- An award whose details could not be read still counts as an award. Say how many there were.
- simap does not hold every purchase: small contracts are often not published there. Say so.
- If the last page of open calls still gave a \`lastItem\`, say that an older one can be missing.
- End with the notice that closes the tool outputs, word for word: simap requires it.
- If a tool returns an error, follow what it says to fix the call. Otherwise report it and stop instead of guessing.`;

/**
 * Builds the prompt text for brief_buyer. Exported for tests.
 */
export function buildBriefBuyerPrompt({ buyer, focus }: BriefBuyerArgs): string {
  const { projectId, lang } = parseTenderReference(buyer);

  // The prompt is in English, so it cannot tell which language to answer in.
  const firstMessageLanguage = projectId
    ? LANGUAGE_NAMES[lang]
    : "the language of the buyer's name";

  const findBuyer = projectId
    ? `1. Call \`get_tender_details\` with \`projectId: "${projectId}"\` and \`fullRaw: true\`. The buyer is its "Contracting Authority".
2. ${BUYER_BRIEFING_STEPS.findByTender}`
    : `1. The buyer is ${formatInlineCode(buyer)}.
2. Find its ID or IDs. ${BUYER_BRIEFING_STEPS.findByName}`;

  const filter = focus
    ? `Look only at this line of business: ${formatInlineCode(focus)}. ${BUYER_BRIEFING_STEPS.focus}`
    : "Look at everything this buyer purchases: pass no domain and no code.";

  const steps = [
    BUYER_BRIEFING_STEPS.openCalls,
    BUYER_BRIEFING_STEPS.awards,
    ...(projectId ? [BUYER_BRIEFING_STEPS.closestAwards] : []),
    `Write the briefing below using only the data returned by these tools.`,
  ].map((step, index) => `${index + 4}. ${step}`);

  return `Prepare a briefing on a Swiss public buyer from its publications on simap.ch, for a company that may bid for its contracts.

Write it in the language of our conversation or, if this is its first message, in ${firstMessageLanguage}. Pass that language as \`lang\` to every tool except \`search_proc_offices\`, which has none.

## Steps

${findBuyer} If several different buyers match, list them and ask me which one before going further. If none does, say so and stop.
3. ${filter}
${steps.join("\n")}

## Briefing

Start with one sentence: how many awards you read, and their oldest and newest publication dates. If the last page of awards still gave a \`lastItem\`, say that there may be older ones you did not read${focus ? "" : ", and that this prompt goes further back with a line of business as `focus`"}. If simap returns no award, say so${projectId ? ", offer to look at the other offices of the same buyer," : ""} and leave out the sections that need them.

${buildBriefingSections(projectId ? "tender" : "name")}

## Rules

${BUYER_BRIEFING_RULES}`;
}

/**
 * Handler for brief_buyer. Exported for tests.
 */
export function handler(rawArgs: Record<string, string> = {}): string {
  return buildBriefBuyerPrompt(
    parsePromptArgs("brief_buyer", briefBuyerArgsSchema, rawArgs)
  );
}

export function registerBriefBuyer(server: FastMCP): void {
  server.prompt(
    {
      name: "brief_buyer",
      title: "Brief me on a buyer",
      description:
        "Briefing on a public buyer from its simap publications: what it buys, who wins, at what prices, how many offers it gets and what is open now",
      arguments: [
        {
          name: "buyer",
          description:
            "Name of the buyer, e.g. Ville de Lausanne, or the simap.ch link of one of its tenders",
          required: true,
        },
        {
          name: "focus",
          description:
            "Line of business to look at, e.g. IT or heating (optional: everything by default)",
          required: false,
        },
      ],
    },
    handler
  );
}
