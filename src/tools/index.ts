/**
 * Tool registration module.
 */

import type { FastMCP } from "@prefecthq/fastmcp-ts/server";

import { registerSearchTenders } from "./search-tenders.js";
import { registerSearchAwards } from "./search-awards.js";
import { registerListDomains } from "./list-domains.js";
import { registerGetTenderDetails } from "./get-tender-details.js";
import { registerCodeTools } from "./codes/index.js";
import { registerOrganizationTools } from "./organizations/index.js";

/**
 * Registers all tools on the MCP server.
 */
export function registerTools(server: FastMCP): void {
  // Core tools
  registerSearchTenders(server);
  registerSearchAwards(server);
  registerListDomains(server);
  registerGetTenderDetails(server);

  // Code/nomenclature tools (Phase 2, 4)
  registerCodeTools(server);

  // Organization tools (Phase 2, 3)
  registerOrganizationTools(server);
}
