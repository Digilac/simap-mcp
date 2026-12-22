/**
 * Tool: list_domains
 * List the lines of business that the searches accept, with their codes.
 */

import type { FastMCP } from "@prefecthq/fastmcp-ts/server";
import { z } from "zod";
import { registerTool } from "../utils/register-tool.js";
import { DOMAIN_IDS, DOMAINS, type Domain } from "./domains.js";

/**
 * Schema for list_domains parameters.
 * Exported so tests can import the source of truth.
 */
export const listDomainsInputSchema = z.object({
  lang: z.enum(["de", "fr", "it", "en"]).default("en").describe("Display language"),
});
export type ListDomainsInput = z.infer<typeof listDomainsInputSchema>;

/**
 * Handler for list_domains. The table is part of the server: no request.
 */
function handler({ lang }: ListDomainsInput): string {
  const rows = DOMAIN_IDS.map((id) => {
    const { names, cpvCodes, bkpCodes }: Domain = DOMAINS[id];
    return `| \`${id}\` | ${names[lang]} | ${cpvCodes.join(", ")} | ${bkpCodes.join(", ")} |`;
  });
  return [
    `# Domains (${rows.length})`,
    "",
    "| Domain | Covers | CPV codes | BKP codes |",
    "| ------ | ------ | --------- | --------- |",
    ...rows,
    "",
    "*This grouping is made by simap-mcp, not by simap. A code also matches every code below it, and a tender needs only one of the codes.*",
    "*Use these with the domains parameter of search_tenders and search_awards.*",
  ].join("\n");
}

/**
 * Registers the list_domains tool.
 */
export function registerListDomains(server: FastMCP): void {
  registerTool(
    server,
    {
      name: "list_domains",
      title: "List Domains",
      description:
        "List the lines of business (construction trades, planning, IT, cleaning, supplies and others) that the domains parameter of search_tenders and search_awards accepts, with what each one covers and its CPV and BKP codes",
      input: listDomainsInputSchema,
    },
    handler
  );
}
