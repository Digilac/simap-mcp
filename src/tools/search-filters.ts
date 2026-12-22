/**
 * Filters shared by the tools that search publications, so that one filter
 * means the same thing and is checked the same way in each of them.
 */

import { z } from "zod";
import { DOMAIN_IDS } from "./domains.js";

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

/** Input fields of every publication search. */
export const searchFilterFields = {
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
  domains: z
    .array(z.enum(DOMAIN_IDS))
    .max(10)
    .optional()
    .describe(
      "Lines of business, such as hvac, it or cleaning: a shortcut for the CPV and BKP codes that buyers use for them. Several domains add up, and cpvCodes and bkpCodes add to them. list_domains says what each one covers, in four languages"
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
};

/**
 * What to answer when the start date is after the end date, or undefined. simap
 * itself answers with an empty list, as if nothing matched.
 */
export function swappedDatesMessage(params: {
  publicationFrom?: string;
  publicationUntil?: string;
}): string | undefined {
  const { publicationFrom, publicationUntil } = params;
  return publicationFrom && publicationUntil && publicationFrom > publicationUntil
    ? `publicationFrom (${publicationFrom}) is after publicationUntil (${publicationUntil}). Swap them or correct one.`
    : undefined;
}
