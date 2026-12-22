/**
 * Zod schemas for runtime validation of simap API responses.
 */

import { z } from "zod";

// --- Common schemas ---

export const TranslationSchema = z.object({
  de: z.string().nullish(),
  fr: z.string().nullish(),
  it: z.string().nullish(),
  en: z.string().nullish(),
});

export const PaginationSchema = z.object({
  lastItem: z.string().nullish(),
  itemsPerPage: z.number().nullish(),
});

// --- Code schemas ---

const CodeNodeBaseSchema = z.object({
  code: z.string(),
  label: TranslationSchema,
  /** Set by the list endpoints, which return one level and no `codes`. */
  hasChildren: z.boolean().nullish(),
});

type CodeNode = z.infer<typeof CodeNodeBaseSchema> & {
  codes?: CodeNode[] | null;
};

/** A nomenclature code with its children, at any depth. */
const CodeNodeSchema: z.ZodType<CodeNode> = CodeNodeBaseSchema.extend({
  codes: z.lazy(() => z.array(CodeNodeSchema)).nullish(),
});

/**
 * Response of every code endpoint, search and list, for CPV, BKP, NPK and OAG.
 *
 * simap answers a search with the matching codes nested under their parent
 * categories, so the children must be kept: a flat schema would silently
 * reduce every search to its top-level categories. A list answers with one
 * level only and flags the codes that have children with `hasChildren`.
 */
export const CodeTreeResponseSchema = z.object({
  codes: z.array(CodeNodeSchema),
});

// --- Canton schemas ---

export const CantonSchema = z.object({
  id: z.string(),
});

export const CantonsResponseSchema = z.object({
  cantons: z.array(CantonSchema),
});

// --- Institution schemas ---

export const InstitutionSchema = z.object({
  id: z.string(),
  name: TranslationSchema,
  parentInstitutionId: z.string().nullish(),
});

export const InstitutionsResponseSchema = z.object({
  institutions: z.array(InstitutionSchema),
});

// --- Project search schemas ---

// A required field that no tool shows would only turn a change on simap's side
// into a failing search, so such fields are not listed.

export const OrderAddressSchema = z
  .object({
    city: z.union([z.string(), TranslationSchema]).nullish(),
    cantonId: z.string().nullish(),
    countryId: z.string().nullish(),
    postalCode: z.string().nullish(),
    // Keep old field names for backward compatibility
    canton: z.string().nullish(),
    country: z.string().nullish(),
  })
  .passthrough();

export const LotEntrySchema = z.object({
  lotNumber: z.number(),
  lotTitle: TranslationSchema.nullish(),
  pubType: z.string().nullish(),
  publicationId: z.string().nullish(),
  publicationDate: z.string().nullish(),
});

export const ProjectSearchEntrySchema = z.object({
  id: z.string(),
  title: TranslationSchema,
  projectNumber: z.string(),
  projectSubType: z.string(),
  processType: z.string(),
  publicationId: z.string(),
  publicationDate: z.string(),
  publicationNumber: z.string(),
  pubType: z.string(),
  procOfficeName: TranslationSchema,
  orderAddress: OrderAddressSchema.nullish(),
  lots: z.array(LotEntrySchema).nullish(),
});

export const ProjectsSearchResponseSchema = z.object({
  projects: z.array(ProjectSearchEntrySchema),
  pagination: PaginationSchema,
});

// --- Project header schemas ---

// The project header has no project-level title or flat publication date:
// titles live on each publication (`latestPublication.title`) and on each lot
// (`lots[].title`), and dates are nested under `dates.publicationDate`.
const HeaderPublicationSchema = z.object({
  id: z.string().nullish(),
  title: TranslationSchema.nullish(),
  publicationNumber: z.string().nullish(),
  pubType: z.string().nullish(),
  dates: z.object({ publicationDate: z.string().nullish() }).nullish(),
});

export const ProjectHeaderSchema = z.object({
  projectNumber: z.string().nullish(),
  projectSubType: z.string().nullish(),
  processType: z.string().nullish(),
  latestPublication: HeaderPublicationSchema.nullish(),
  lots: z
    .array(
      z.object({
        id: z.string().nullish(),
        lotNumber: z.number(),
        title: TranslationSchema.nullish(),
        latestPublication: HeaderPublicationSchema.nullish(),
      })
    )
    .nullish(),
});

// --- Publication details schemas ---

const PublicationCpvCodeSchema = z.object({
  code: z.string(),
  label: TranslationSchema.nullish(),
});

export const PublicationDetailsSchema = z
  .object({
    id: z.string().nullish(),
    type: z.string().nullish(),
    projectType: z.string().nullish(),
    hasProjectDocuments: z.boolean().nullish(),
    base: z
      .object({
        id: z.string().nullish(),
        type: z.string().nullish(),
        projectType: z.string().nullish(),
        projectId: z.string().nullish(),
        projectNumber: z.string().nullish(),
        publicationNumber: z.string().nullish(),
        publicationDate: z.string().nullish(),
        title: TranslationSchema.nullish(),
        processType: z.string().nullish(),
        orderType: z.string().nullish(),
        lotsType: z.string().nullish(),
        cpvCode: PublicationCpvCodeSchema.nullish(),
        procOfficeId: z.string().nullish(),
        creationLanguage: z.string().nullish(),
      })
      .passthrough()
      .nullish(),
    "project-info": z
      .object({
        title: TranslationSchema.nullish(),
        processType: z.string().nullish(),
        orderType: z.string().nullish(),
      })
      .passthrough()
      .nullish(),
    procurement: z
      .object({
        orderDescription: TranslationSchema.nullish(),
        cpvCode: PublicationCpvCodeSchema.nullish(),
        processType: z.string().nullish(),
        orderType: z.string().nullish(),
      })
      .passthrough()
      .nullish(),
    dates: z
      .object({
        publicationDate: z.string().nullish(),
        offerDeadline: z.string().nullish(),
        offerOpening: z
          .object({
            dateTime: z.string().nullish(),
            ignoreTime: z.boolean().nullish(),
          })
          .passthrough()
          .nullish(),
        offerValidityDeadlineDays: z.number().nullish(),
        offerValidityDeadlineDate: z.string().nullish(),
        qnas: z
          .array(
            z
              .object({
                id: z.string().nullish(),
                date: z.string().nullish(),
                note: TranslationSchema.nullish(),
                externalLink: z.string().nullish(),
              })
              .passthrough()
          )
          .nullish(),
      })
      .passthrough()
      .nullish(),
    terms: z
      .object({
        consortiumAllowed: z.string().nullish(),
        subContractorAllowed: z.string().nullish(),
        termsType: z.string().nullish(),
        termsNote: TranslationSchema.nullish(),
        termsOfBusiness: TranslationSchema.nullish(),
        termsOfPayment: TranslationSchema.nullish(),
        remediesNotice: TranslationSchema.nullish(),
      })
      .passthrough()
      .nullish(),
    criteria: z
      .object({
        qualificationCriteriaInDocuments: z.string().nullish(),
        qualificationCriteria: z.array(z.unknown()).nullish(),
        qualificationCriteriaNote: TranslationSchema.nullish(),
        awardCriteriaSelection: z.string().nullish(),
        awardCriteria: z.array(z.unknown()).nullish(),
        awardCriteriaNote: TranslationSchema.nullish(),
      })
      .passthrough()
      .nullish(),
    publishers: z
      .array(
        z
          .object({
            id: z.string().nullish(),
            name: z.string().nullish(),
          })
          .passthrough()
      )
      .nullish(),
    lots: z.array(z.unknown()).nullish(),
    decision: z
      .object({
        awardDecisionDate: z.string().nullish(),
        numberOfSubmissions: z.number().nullish(),
        totalPriceSelection: z.string().nullish(),
        vendors: z
          .array(
            z
              .object({
                vendorId: z.string().nullish(),
                vendorName: z.string().nullish(),
                price: z
                  .object({
                    currency: z.string().nullish(),
                    price: z.number().nullish(),
                    vatType: z.string().nullish(),
                  })
                  .passthrough()
                  .nullish(),
                note: TranslationSchema.nullish(),
                rank: z.number().nullish(),
              })
              .passthrough()
          )
          .nullish(),
      })
      .passthrough()
      .nullish(),
  })
  .passthrough();

// --- Past publications schemas ---

export const PastPublicationEntrySchema = z.object({
  id: z.string(),
  publicationDate: z.string(),
  lotNumber: z.number().nullish(),
  projectSubType: z.string(),
  processType: z.string(),
  publicationNumber: z.string(),
  pubType: z.string(),
  corrected: z.boolean(),
});

export const PastPublicationsResponseSchema = z.object({
  pastPublications: z.array(PastPublicationEntrySchema),
});

// --- Procurement office schemas ---

/**
 * Accepts any office type: simap adds new values without notice (#144), and
 * one unknown value must not reject the whole response.
 */
export const ProcOfficeTypeSchema = z.string();

export const ProcOfficePublicDataSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: ProcOfficeTypeSchema,
  institutionId: z.string(),
  compCentreId: z.string(),
});

export const ProcOfficesPublicResponseSchema = z.object({
  procOffices: z.array(ProcOfficePublicDataSchema),
});
