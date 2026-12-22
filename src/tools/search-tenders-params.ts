/**
 * Parameter mapping and query builder for `search_tenders`.
 *
 * The simap API uses different parameter names than our tool surface
 * (e.g. `cantons` → `orderAddressCantons`). Keeping the mapping and the
 * default-filter logic here — rather than hardcoded in the handler — makes
 * it easy to inspect, test, and extend.
 */

import type { SearchTendersInput } from "./search-tenders.js";
import { zurichDate } from "../utils/dates.js";
import { domainCodes } from "./domains.js";

/**
 * User-facing parameter name → simap API query parameter name.
 *
 * Every key of SearchTendersInput that simap filters on should appear here so that the mapping is complete.
 */
export const SEARCH_TENDERS_PARAM_MAP = {
  search: "search",
  publicationFrom: "newestPublicationFrom",
  publicationUntil: "newestPublicationUntil",
  projectSubTypes: "projectSubTypes",
  cantons: "orderAddressCantons",
  processTypes: "processTypes",
  pubTypes: "newestPubTypes",
  cpvCodes: "cpvCodes",
  bkpCodes: "bkpCodes",
  issuedByOrganizations: "issuedByOrganizations",
  lastItem: "lastItem",
} as const;

type QueryValue = string | string[] | undefined;

/**
 * Builds the simap API query params for `search_tenders`, applying:
 * - user→API name mapping (see SEARCH_TENDERS_PARAM_MAP)
 * - `domains` are replaced by their CPV and BKP codes
 * - empty arrays are skipped
 * - if no filter is provided, defaults to today's publications so the API
 *   call does not return the full dataset
 */
export function buildTenderSearchQuery(
  input: SearchTendersInput
): Record<string, QueryValue> {
  const {
    search,
    publicationFrom,
    publicationUntil,
    projectSubTypes,
    cantons,
    processTypes,
    pubTypes,
    domains = [],
    issuedByOrganizations,
    lastItem,
  } = input;

  // simap has no such filter: a domain is sent as its codes.
  const fromDomains = domainCodes(domains);
  const cpvCodes = [...new Set([...(input.cpvCodes ?? []), ...fromDomains.cpvCodes])];
  const bkpCodes = [...new Set([...(input.bkpCodes ?? []), ...fromDomains.bkpCodes])];

  const q: Record<string, QueryValue> = {};
  const M = SEARCH_TENDERS_PARAM_MAP;

  if (search) q[M.search] = search;
  if (publicationFrom) q[M.publicationFrom] = publicationFrom;
  if (publicationUntil) q[M.publicationUntil] = publicationUntil;
  if (projectSubTypes && projectSubTypes.length > 0) {
    q[M.projectSubTypes] = projectSubTypes;
  }
  if (cantons && cantons.length > 0) {
    q[M.cantons] = cantons;
  }
  if (processTypes && processTypes.length > 0) q[M.processTypes] = processTypes;
  if (pubTypes && pubTypes.length > 0) q[M.pubTypes] = pubTypes;
  if (cpvCodes.length > 0) q[M.cpvCodes] = cpvCodes;
  if (bkpCodes.length > 0) q[M.bkpCodes] = bkpCodes;
  if (issuedByOrganizations && issuedByOrganizations.length > 0) {
    q[M.issuedByOrganizations] = issuedByOrganizations;
  }
  if (lastItem) q[M.lastItem] = lastItem;

  // At least one filter is required — default to today's publications.
  // Use Europe/Zurich calendar date: simap is a Swiss platform and a UTC
  // slice would flip a day near midnight for Swiss users.
  if (Object.keys(q).length === 0) {
    q[M.publicationFrom] = zurichDate(new Date());
  }

  return q;
}
