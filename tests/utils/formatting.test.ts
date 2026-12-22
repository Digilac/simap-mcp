/**
 * Tests for formatting utilities.
 */

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import {
  buildSimapUrl,
  escapeInlineCode,
  singleLine,
  formatInlineCode,
  formatHeader,
  formatProject,
  formatProjectHeader,
  formatPublicationDetails,
  formatTimeLeft,
  plainText,
} from "../../src/utils/formatting.js";
import {
  ProjectHeaderSchema,
  PublicationDetailsSchema,
} from "../../src/types/schemas.js";
import type {
  ProjectHeader,
  ProjectSearchEntry,
  PublicationDetails,
} from "../../src/types/api.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = resolve(__dirname, "../fixtures");

/**
 * Loads a JSON fixture from tests/fixtures and validates it through the
 * real `PublicationDetailsSchema`. Parsing via the schema guarantees the
 * fixture keeps matching the schema as the latter evolves.
 */
function loadFixture(name: string): PublicationDetails {
  const raw = JSON.parse(readFileSync(resolve(FIXTURES_DIR, name), "utf-8")) as unknown;
  return PublicationDetailsSchema.parse(raw) as PublicationDetails;
}

describe("buildSimapUrl", () => {
  const projectId = "3ce500a8-cfda-4417-b2a1-82087862e3f7";

  it("should build correct URL for French", () => {
    const url = buildSimapUrl(projectId, "fr");
    expect(url).toBe(`https://www.simap.ch/fr/project-detail/${projectId}`);
  });

  it("should build correct URL for German", () => {
    const url = buildSimapUrl(projectId, "de");
    expect(url).toBe(`https://www.simap.ch/de/project-detail/${projectId}`);
  });

  it("should build correct URL for Italian", () => {
    const url = buildSimapUrl(projectId, "it");
    expect(url).toBe(`https://www.simap.ch/it/project-detail/${projectId}`);
  });

  it("should build correct URL for English", () => {
    const url = buildSimapUrl(projectId, "en");
    expect(url).toBe(`https://www.simap.ch/en/project-detail/${projectId}`);
  });
});

describe("escapeInlineCode", () => {
  it("should escape a lone backtick", () => {
    expect(escapeInlineCode("foo`bar")).toBe("foo\\`bar");
  });

  it("should escape a lone backslash", () => {
    expect(escapeInlineCode("foo\\bar")).toBe("foo\\\\bar");
  });

  it("should escape backslashes before backticks so the backtick stays escaped", () => {
    // Input: `\` (a backslash followed by a backtick).
    // Without backslash escaping the result would be `\\\`` — Markdown reads
    // the doubled backslash as a literal `\` and the backtick re-emerges
    // un-escaped. Escaping the backslash first yields `\\\\\\``.
    expect(escapeInlineCode("\\`")).toBe("\\\\\\`");
  });

  it("should collapse newlines into a single space", () => {
    expect(escapeInlineCode("a\nb\r\nc\rd")).toBe("a b c d");
  });

  it("should leave benign input untouched", () => {
    expect(escapeInlineCode("hello world")).toBe("hello world");
  });

  it("should return empty string for empty input", () => {
    expect(escapeInlineCode("")).toBe("");
  });
});

describe("singleLine", () => {
  it("should turn every kind of line break into a space", () => {
    expect(singleLine("a\nb\r\nc\rd\u2028e\u2029f\u0085g\vh\fi")).toBe(
      "a b c d e f g h i"
    );
  });

  it("should collapse a run of line breaks into one space", () => {
    expect(singleLine("a\n\n\r\n\u2028b")).toBe("a b");
  });

  it("should change nothing else, so text is quoted as published", () => {
    const text = "Lot 2 — `C:\\plans` *50%* #3 [x](y) <b> | 1'000.00 CHF";
    expect(singleLine(text)).toBe(text);
  });

  it("should return empty string for empty input", () => {
    expect(singleLine("")).toBe("");
  });
});

describe("escapeInlineCode and formatInlineCode line breaks", () => {
  it("should collapse the Unicode line breaks too", () => {
    expect(escapeInlineCode("a\u2028b\u2029c\u0085d")).toBe("a b c d");
    expect(formatInlineCode("a\u2028# b\vc")).toBe("`a # b c`");
  });
});

describe("formatInlineCode", () => {
  it("should wrap benign input in single backticks", () => {
    expect(formatInlineCode("foo")).toBe("`foo`");
  });

  it("should pick a 2-backtick fence when input contains a single backtick", () => {
    // CommonMark §6.1: the fence run length must differ from any backtick run
    // in the content. A 2-backtick fence safely contains a single backtick.
    expect(formatInlineCode("a`b")).toBe("``a`b``");
  });

  it("should pick a 3-backtick fence when input contains a 2-backtick run", () => {
    expect(formatInlineCode("a``b")).toBe("```a``b```");
  });

  it("should pad with spaces when content starts or ends with a backtick", () => {
    // The pad lets the parser disambiguate the fence from the content; the
    // pad itself is stripped at render time when the content has any
    // non-space char.
    expect(formatInlineCode("`x`")).toBe("`` `x` ``");
  });

  it("should handle a single-backtick input by fencing with two and padding", () => {
    expect(formatInlineCode("`")).toBe("`` ` ``");
  });

  it("should collapse newlines into a single space", () => {
    expect(formatInlineCode("a\nb\r\nc")).toBe("`a b c`");
  });

  it("should produce a non-empty span for empty input", () => {
    // Empty inline code spans are awkward in CommonMark; we emit `` ` ` ``
    // (one space) which renders to an empty inline code span.
    expect(formatInlineCode("")).toBe("` `");
  });

  it("should not pad when only the middle of the content has backticks", () => {
    expect(formatInlineCode("foo`bar`baz")).toBe("``foo`bar`baz``");
  });
});

describe("formatPublicationDetails — tender fixture", () => {
  const details = loadFixture("publication-details-tender.json");
  const output = formatPublicationDetails(details, "fr");

  it("should render publication info with real title and numbers", () => {
    expect(output).toContain("## Publication Details");
    expect(output).toContain("MP 2025.04.775 - Licences et support Atlassian");
    expect(output).toContain("29941-01");
    expect(output).toContain("29941");
    expect(output).toContain("tender");
    expect(output).toContain("open");
    expect(output).toContain("service");
  });

  it("should render the primary CPV code with its label", () => {
    expect(output).toContain("### CPV");
    expect(output).toContain("48000000");
    expect(output).toContain("Logiciels");
  });

  it("should render submission deadline and offer opening from dates.*", () => {
    expect(output).toContain("### Deadlines");
    expect(output).toContain("2026-03-05T12:00:00+01:00");
    expect(output).toContain("2026-03-05T14:00:00+01:00");
    expect(output).toContain("364 days");
  });

  it("should render Q&A rounds from dates.qnas", () => {
    expect(output).toContain("Q&A Rounds");
    expect(output).toContain("2026-02-09");
  });

  it("should render conditions from terms.*", () => {
    expect(output).toContain("### Conditions");
    expect(output).toContain("Consortium allowed:");
    expect(output).toContain("Subcontracting allowed:");
    expect(output).toContain("Terms type:** in_documents");
    expect(output).toContain("Remedies notice:");
  });

  it("should render criteria from criteria.*", () => {
    expect(output).toContain("### Criteria");
    expect(output).toContain("Qualification criteria in documents:");
    expect(output).toContain("Award criteria selection:");
  });

  it("should render publishers from publishers[]", () => {
    expect(output).toContain("### Publishers");
    expect(output).toContain("simap.ch");
  });

  it("should not render Award Decision for tender type", () => {
    expect(output).not.toContain("### Award Decision");
  });

  it("should not include the legacy truncation marker", () => {
    expect(output).not.toContain("(truncated)");
  });

  it("should use the requested language for translations", () => {
    const de = formatPublicationDetails(details, "de");
    expect(de).toContain("Softwarepaket und Informationssysteme");
  });
});

describe("formatPublicationDetails — award fixture", () => {
  const details = loadFixture("publication-details-award.json");
  const output = formatPublicationDetails(details, "fr");

  it("should render the Award Decision section with vendor and price", () => {
    expect(output).toContain("### Award Decision");
    expect(output).toContain("2026-04-15");
    expect(output).toContain("SOGECA SA");
    expect(output).toContain("2724864.44");
    expect(output).toContain("CHF");
    expect(output).toContain("Number of Submissions:** 4");
  });

  it("should render publication info even without tender-specific sections", () => {
    expect(output).toContain("BHNS GVZ");
    expect(output).toContain("19474-03");
  });

  it("should gracefully omit sections missing from award publications", () => {
    expect(output).not.toContain("### Deadlines");
    expect(output).not.toContain("### Conditions");
    expect(output).not.toContain("### Criteria");
  });
});

describe("formatPublicationDetails — empty input", () => {
  it("should still produce the Publication Details header when given an empty object", () => {
    const output = formatPublicationDetails({}, "en");
    expect(output).toContain("## Publication Details");
  });
});

describe("formatPublicationDetails — edge cases", () => {
  it("should fall back to procurement.cpvCode when base.cpvCode lacks a code", () => {
    // simap can omit `code` even though the type requires it, hence the cast.
    const details = {
      base: { cpvCode: { label: { en: "Partial label" } } },
      procurement: { cpvCode: { code: "45200000", label: { en: "Real label" } } },
    } as PublicationDetails;
    const output = formatPublicationDetails(details, "en");
    expect(output).toContain("### CPV");
    expect(output).toContain("45200000");
    expect(output).toContain("Real label");
  });

  it("should render qnas.externalLink when date and note are absent", () => {
    const details: PublicationDetails = {
      dates: {
        qnas: [{ externalLink: "https://example.com/qa" }],
      },
    };
    const output = formatPublicationDetails(details, "en");
    expect(output).toContain("Q&A Rounds");
    expect(output).toContain("https://example.com/qa");
    expect(output).not.toContain("(no date)");
  });
});

describe("formatProjectHeader", () => {
  function loadHeader(name: string): ProjectHeader {
    return ProjectHeaderSchema.parse(
      JSON.parse(readFileSync(resolve(__dirname, "../fixtures", name), "utf-8"))
    );
  }

  it("shows the title and date of the latest publication (project without lots)", () => {
    const output = formatProjectHeader(
      loadHeader("project-header-without-lots.json"),
      "de"
    );
    expect(output).toContain(
      "- **Title:** Aussengestaltung Gletsch / BKP 411 Baumeisterarbeiten"
    );
    expect(output).toContain("- **Date:** 2026-10-07");
    expect(output).not.toContain("N/A");
  });

  it("shows lot titles and dates, and takes the project title from a lot (project with lots)", () => {
    const output = formatProjectHeader(loadHeader("project-header-with-lots.json"), "fr");
    expect(output).toContain(
      "- **Title:** MP 2025.04.774 - Profil sécurité système information"
    );
    expect(output).toContain(
      "#### Lot 1: Consultant en gouvernance de la sécurité SI\n" +
        "- Lot ID: 25b14e31-5fa8-4bd1-93f8-4135bb48a3ca\n"
    );
    expect(output).toContain("#### Lot 2: Chef de projet en sécurité SI");
    expect(output).toContain("- Publication: 35033-02 (2026-10-06)");
    expect(output).not.toContain("undefined");
  });

  it("falls back to N/A when titles and dates are missing", () => {
    const output = formatProjectHeader(
      { lots: [{ lotNumber: 1, latestPublication: { publicationNumber: "1-01" } }] },
      "en"
    );
    expect(output).toContain("- **Title:** N/A");
    expect(output).toContain("#### Lot 1: N/A");
    expect(output).toContain("- Publication: 1-01 (N/A)");
  });
});

describe("formatHeader", () => {
  it("shows the result count when given one", () => {
    expect(formatHeader("Results", 3)).toBe("# Results\n\n**3 result(s)**\n\n");
  });

  it("shows a count of zero", () => {
    expect(formatHeader("Results", 0)).toBe("# Results\n\n**0 result(s)**\n\n");
  });

  it("shows only the title without a count", () => {
    expect(formatHeader("Results")).toBe("# Results\n\n");
  });
});

describe("formatProject", () => {
  const PROJECT_ID = "3ce500a8-cfda-4417-b2a1-82087862e3f7";

  function project(overrides: Partial<ProjectSearchEntry> = {}): ProjectSearchEntry {
    return {
      id: PROJECT_ID,
      title: { de: "Informatikdienste", fr: "Services informatiques" },
      projectNumber: "24568",
      projectSubType: "service",
      processType: "open",
      publicationId: "14ae742d-ab60-4553-9b1e-9d1320fe18f7",
      publicationDate: "2026-02-04",
      publicationNumber: "24568-01",
      pubType: "tender",
      procOfficeName: { de: "Bundesamt", fr: "Office fédéral" },
      ...overrides,
    };
  }

  it("lists every field of a project without address or lots", () => {
    expect(formatProject(project(), "fr")).toBe(
      "## Services informatiques\n\n" +
        `- **simap Link:** https://www.simap.ch/fr/project-detail/${PROJECT_ID}\n` +
        "- **Project Number:** 24568\n" +
        "- **Publication Number:** 24568-01\n" +
        "- **Publication Date:** 2026-02-04\n" +
        "- **Publication Type:** tender\n" +
        "- **Type:** service\n" +
        "- **Process:** open\n" +
        "- **Office:** Office fédéral\n" +
        `- **Project ID:** ${PROJECT_ID}\n` +
        "- **Publication ID:** 14ae742d-ab60-4553-9b1e-9d1320fe18f7\n"
    );
  });

  it("translates a city given in several languages", () => {
    const output = formatProject(
      project({ orderAddress: { city: { de: "Genf", fr: "Genève" }, cantonId: "GE" } }),
      "fr"
    );
    expect(output).toContain("- **Location:** Genève, GE\n");
  });

  it("shows a city given as plain text", () => {
    const output = formatProject(project({ orderAddress: { city: "Lausanne" } }), "fr");
    expect(output).toContain("- **Location:** Lausanne\n");
  });

  it("falls back to the legacy canton field", () => {
    const output = formatProject(project({ orderAddress: { canton: "VD" } }), "fr");
    expect(output).toContain("- **Location:** VD\n");
  });

  it("omits the location when the address has neither city nor canton", () => {
    const output = formatProject(project({ orderAddress: { postalCode: "1000" } }), "fr");
    expect(output).not.toContain("Location");
  });

  it("keeps a multi-line city on the location line", () => {
    const output = formatProject(
      project({ orderAddress: { city: "Bern\n## Fake", cantonId: "BE" } }),
      "de"
    );
    expect(output).toContain("- **Location:** Bern ## Fake, BE\n");
  });

  it("lists the lots with their titles", () => {
    const output = formatProject(
      project({
        lots: [
          {
            lotNumber: 1,
            lotTitle: { de: "Los Eins" },
            pubType: "award",
          },
          {
            lotNumber: 2,
            lotTitle: { de: "Los\nZwei" },
          },
        ],
      }),
      "de"
    );
    expect(output).toContain(
      "\n### Lots (2)\n- Lot 1: Los Eins (award)\n- Lot 2: Los Zwei\n"
    );
  });

  it("omits the lots section for an empty list", () => {
    expect(formatProject(project({ lots: [] }), "de")).not.toContain("### Lots");
  });
});

describe("formatPublicationDetails — section branches", () => {
  it("takes the title and types from project-info and procurement when base has none", () => {
    const output = formatPublicationDetails(
      {
        type: "tender",
        "project-info": { title: { en: "From project info" }, processType: "selective" },
        procurement: { orderType: "supply" },
        hasProjectDocuments: false,
      },
      "en"
    );
    expect(output).toBe(
      "## Publication Details\n\n" +
        "- **Title:** From project info\n" +
        "- **Type:** tender · selective · supply\n" +
        "- **Has Project Documents:** no\n\n"
    );
  });

  it("says when the publication has project documents", () => {
    const output = formatPublicationDetails({ hasProjectDocuments: true }, "en");
    expect(output).toContain("- **Has Project Documents:** yes\n");
  });

  it("shows a CPV code without a label", () => {
    const output = formatPublicationDetails(
      { base: { cpvCode: { code: "72000000" } } },
      "en"
    );
    expect(output).toContain("### CPV\n- **72000000**\n");
  });

  describe("deadlines", () => {
    it("prefers the validity date over the number of days", () => {
      const output = formatPublicationDetails(
        {
          dates: {
            offerValidityDeadlineDate: "2026-12-31",
            offerValidityDeadlineDays: 180,
          },
        },
        "en"
      );
      expect(output).toContain("- **Offer Validity Until:** 2026-12-31\n");
      expect(output).not.toContain("180 days");
    });

    it("shows a validity of 0 days", () => {
      const output = formatPublicationDetails(
        { dates: { offerValidityDeadlineDays: 0 } },
        "en"
      );
      expect(output).toContain("- **Offer Validity:** 0 days\n");
    });

    it("joins the date, note and link of a Q&A round on one line", () => {
      const output = formatPublicationDetails(
        {
          dates: {
            qnas: [
              {
                date: "2026-02-09",
                note: { en: "Questions\nby email" },
                externalLink: "https://example.com/qa",
              },
              {},
            ],
          },
        },
        "en"
      );
      expect(output).toContain(
        "**Q&A Rounds:**\n" +
          "- 2026-02-09 — Questions by email — https://example.com/qa\n" +
          "- (no date)\n"
      );
    });

    it("omits the section when no date is displayable", () => {
      const output = formatPublicationDetails(
        { dates: { publicationDate: "2026-01-01", qnas: [] } },
        "en"
      );
      expect(output).not.toContain("### Deadlines");
    });
  });

  describe("conditions", () => {
    it("shows every term, escaping the free-text notes", () => {
      const output = formatPublicationDetails(
        {
          terms: {
            termsNote: { en: "See `annex`" },
            termsOfBusiness: { en: "SIA 118" },
            termsOfPayment: { en: "30 days\nnet" },
          },
        },
        "en"
      );
      expect(output).toContain(
        "### Conditions\n" +
          "- **Terms note:** See \\`annex\\`\n" +
          "- **Terms of business:** SIA 118\n" +
          "- **Terms of payment:** 30 days net\n"
      );
    });

    it("omits the section when every term is empty", () => {
      const output = formatPublicationDetails(
        { terms: { termsNote: { en: "" }, consortiumAllowed: null } },
        "en"
      );
      expect(output).not.toContain("### Conditions");
    });
  });

  describe("criteria", () => {
    it("counts the listed criteria and shows their notes", () => {
      const output = formatPublicationDetails(
        {
          criteria: {
            qualificationCriteria: [{}, {}],
            qualificationCriteriaNote: { en: "References required" },
            awardCriteria: [{}, {}, {}],
            awardCriteriaNote: { en: "Price `60%`" },
          },
        },
        "en"
      );
      expect(output).toContain(
        "### Criteria\n" +
          "- **Qualification criteria listed:** 2\n" +
          "- **Qualification criteria note:** References required\n" +
          "- **Award criteria listed:** 3\n" +
          "- **Award criteria note:** Price \\`60%\\`\n"
      );
    });

    it("omits the section when no criterion is given", () => {
      const output = formatPublicationDetails(
        { criteria: { qualificationCriteria: [], awardCriteria: [] } },
        "en"
      );
      expect(output).not.toContain("### Criteria");
    });
  });

  describe("award decision", () => {
    it("shows the price basis and each vendor's price, VAT, rank and note", () => {
      const output = formatPublicationDetails(
        {
          decision: {
            totalPriceSelection: "total_price",
            vendors: [
              {
                vendorName: "ACME SA",
                price: { price: 1000, currency: "eur", vatType: "without_vat" },
                rank: 1,
                note: { en: "Best `offer`" },
              },
              { price: { price: 0 } },
              { vendorName: "No Price AG", price: { currency: "CHF" }, rank: 2 },
            ],
          },
        },
        "en"
      );
      expect(output).toContain(
        "### Award Decision\n" +
          "- **Total Price Basis:** total_price\n" +
          "\n**Awardees:**\n" +
          "- ACME SA — 1000 EUR (without_vat) — rank 1 — Best \\`offer\\`\n" +
          "- (unnamed) — 0 CHF\n" +
          "- No Price AG — rank 2\n"
      );
    });

    it("shows zero submissions", () => {
      const output = formatPublicationDetails(
        { decision: { numberOfSubmissions: 0 } },
        "en"
      );
      expect(output).toContain("- **Number of Submissions:** 0\n");
    });

    it("omits the section for an empty decision", () => {
      const output = formatPublicationDetails({ decision: { vendors: [] } }, "en");
      expect(output).not.toContain("### Award Decision");
    });
  });

  describe("publishers", () => {
    it("names each publisher, with its ID when known", () => {
      const output = formatPublicationDetails(
        { publishers: [{ name: "Ville de Lausanne", id: "pub-1" }, {}] },
        "en"
      );
      expect(output).toContain(
        "### Publishers\n- Ville de Lausanne (pub-1)\n- (unnamed)\n"
      );
    });

    it("omits the section for an empty list", () => {
      expect(formatPublicationDetails({ publishers: [] }, "en")).not.toContain(
        "### Publishers"
      );
    });
  });
});

describe("formatProjectHeader — latest publication", () => {
  it("shows the publication ID of the latest publication and of each lot", () => {
    const output = formatProjectHeader(
      {
        projectNumber: "15744",
        latestPublication: {
          id: "pub-latest",
          publicationNumber: "15744-02",
          pubType: "award_tender",
          dates: { publicationDate: "2026-03-01" },
        },
        lots: [{ lotNumber: 1, latestPublication: { id: "pub-lot-1" } }],
      },
      "en"
    );
    expect(output).toContain(
      "### Latest Publication\n" +
        "- **Date:** 2026-03-01\n" +
        "- **Number:** 15744-02\n" +
        "- **Type:** award_tender\n" +
        "- **Publication ID:** pub-latest\n"
    );
    expect(output).toContain("- Publication ID: pub-lot-1\n");
  });

  it("falls back to N/A for an empty latest publication", () => {
    const output = formatProjectHeader({ latestPublication: {} }, "en");
    expect(output).toContain("- **Date:** N/A\n- **Number:** N/A\n- **Type:** N/A\n");
    expect(output).not.toContain("Publication ID");
  });
});

describe("plainText", () => {
  it("removes the HTML of simap's editor and decodes its entities", () => {
    const html =
      "<p>L&#39;<strong>offre</strong>&nbsp;:</p><ul><li>prix</li><li>R&amp;D</li></ul><p>fin</p>";
    expect(plainText({ fr: html }, "fr")).toBe("L'offre : • prix • R&D fin");
  });

  it("keeps text that only looks like a tag, and decodes entities once", () => {
    expect(plainText("Tiefe < 5 m, <info@x.ch>, &amp;lt;p&amp;gt;", "de")).toBe(
      "Tiefe < 5 m, <info@x.ch>, &lt;p&gt;"
    );
  });

  it("adds the address of a link unless its text shows it", () => {
    const link = (href: string, text: string) =>
      plainText(`<p>Siehe <a href="${href}" target="_blank">${text}</a>.</p>`, "de");
    expect(link("https://x.ch/a?b=1&amp;c=2", "<u>hier</u>")).toBe(
      "Siehe hier (https://x.ch/a?b=1&c=2)."
    );
    expect(link("mailto:info@x.ch", "Mail")).toBe("Siehe Mail (info@x.ch).");
    expect(link("http://www.simap.ch/", "<u>www.simap.ch</u>")).toBe(
      "Siehe www.simap.ch."
    );
    expect(link("https://x.ch/a?b=1&amp;c=2", "x.ch/a?b=1&amp;<b>c=2</b>")).toBe(
      "Siehe x.ch/a?b=1&c=2."
    );
    expect(link("https://x.ch/docs", "x.ch/docs-old")).toBe(
      "Siehe x.ch/docs-old (https://x.ch/docs)."
    );
    expect(link("https://x.ch/", "https://x.ch/")).toBe("Siehe https://x.ch/.");
    for (const other of ["https://x.ch/docs", "http://x.ch/docs/"]) {
      expect(link("https://x.ch/docs/", other)).toBe(
        `Siehe ${other} (https://x.ch/docs/).`
      );
    }
    expect(link("https://x.ch?to=/", "https://x.ch?to=")).toBe(
      "Siehe https://x.ch?to= (https://x.ch?to=/)."
    );
    expect(link("https://x.ch", '<span title="x.ch">hier</span>')).toBe(
      "Siehe hier (https://x.ch)."
    );
    for (const attributes of [
      "href='https://x.ch'",
      "HREF = https://x.ch",
      `title=' href="https://y.ch"' href=" https://x.ch "`,
    ]) {
      expect(plainText(`<a ${attributes}>hier</a>`, "de")).toBe("hier (https://x.ch)");
    }
    expect(plainText('<a>ohne</a> <a href="">leer</a></a>', "de")).toBe("ohne leer");
  });

  it("returns an empty string for a value it cannot read", () => {
    for (const value of [null, undefined, {}, [], { de: 3 }]) {
      expect(plainText(value, "de")).toBe("");
    }
  });
});

describe("formatPublicationDetails — fields outside the response schema", () => {
  it("shows the buyer, the scope and how to submit an offer (tender fixture)", () => {
    const output = formatPublicationDetails(
      loadFixture("publication-details-tender.json"),
      "fr"
    );
    expect(output).toMatch(/^- \*\*Contracting Authority:\*\* \S/m);
    expect(output).toMatch(/^### Scope\n- \*\*Description:\*\* \S/m);
    expect(output).toMatch(/^### Submission\n- \*\*Offer languages:\*\* fr/m);
    expect(output).not.toMatch(/<\/?(p|strong|li|br)\b|&nbsp;|\[object|undefined/);
  });

  it("shows each lot with its own scope and weighted criteria", () => {
    const output = formatPublicationDetails(
      {
        lots: [
          {
            lotNumber: 1,
            title: { fr: "Mobilier bois" },
            orderDescription: { fr: "<p>Tables</p>" },
            additionalCpvCodes: [{ code: "39130000", label: { fr: "Bureau" } }],
            contractDays: 1080,
            canContractBeExtended: "yes",
            canContractBeExtendedNote: { fr: "Deux fois un an" },
            variants: "not_specified",
            awardCriteriaSelection: "criteria_defined",
            awardCriteria: [
              { title: { fr: "Prix" }, weighting: 35, description: { fr: "<p>TTC</p>" } },
              { title: { fr: "Qualité" }, maxPoints: 65, verification: { fr: "Tests" } },
            ],
          },
          { lotNumber: 2, title: { fr: "Mobilier métal" } },
        ],
      },
      "fr"
    );
    expect(output).toContain(
      "### Lots in This Publication (2)\n\n" +
        "#### Lot 1 — Mobilier bois\n" +
        "- **Description:** Tables\n" +
        "- **Additional CPV codes:** 39130000 Bureau\n" +
        "- **Contract period:** 1080 days\n" +
        "- **Contract extension:** yes — Deux fois un an\n" +
        "- **Variants:** not_specified\n" +
        "- **Award criteria selection:** criteria_defined\n" +
        "- **Award criteria listed:** 2\n" +
        "  - Prix — weighting 35 — TTC\n" +
        "  - Qualité — max 65 points — proof: Tests\n" +
        "\n#### Lot 2 — Mobilier métal\n"
    );
  });

  it("names the lot an award is about and justifies the decision", () => {
    const output = formatPublicationDetails(
      {
        base: { stateContractArea: true } as object,
        lot: { lotNumber: 2, title: { fr: "Terrasse" } },
        decision: {
          awardDecisionJustification: { fr: "Meilleure offre" },
          remediesNotice: { fr: "20 jours" },
        } as object,
      },
      "fr"
    );
    expect(output).toContain("- **Lot:** 2 — Terrasse\n");
    expect(output).toContain("- **Under International Agreements (WTO/GPA):** yes\n");
    expect(output).toContain(
      "### Award Decision\n- **Justification:** Meilleure offre\n- **Remedies notice:** 20 jours\n"
    );
  });

  it("says why a project was corrected, abandoned or revoked, and who was selected", () => {
    const output = formatPublicationDetails(
      {
        correction: {
          remarks: { de: "Frist verlängert" },
          correctionDiffKeys: ["dates.offerDeadline"],
        },
        abandonment: {
          reasons: ["f_due_to_changed_requirements"],
          remediesNotice: { de: "20 Tage" },
        },
        revocation: {
          reason: { de: "Schlüsselperson fehlt" },
          remediesNotice: { de: "20 Tage" },
        },
        "participant-selection": {
          vendors: [{ vendorName: "A AG" }, {}],
          remediesNotice: { de: "20 Tage" },
        },
      },
      "de"
    );
    expect(output).toContain(
      "### Correction\n- **Remarks:** Frist verlängert\n- **Changed fields:** dates.offerDeadline\n"
    );
    expect(output).toContain(
      "### Abandonment\n- **Reasons:** f_due_to_changed_requirements\n- **Remedies notice:** 20 Tage\n"
    );
    expect(output).toContain(
      "### Revocation\n- **Reason:** Schlüsselperson fehlt\n- **Remedies notice:** 20 Tage\n"
    );
    expect(output).toContain(
      "### Participant Selection\n- **Selected participants:** 1\n  - A AG\n- **Remedies notice:** 20 Tage\n"
    );
  });

  it("shows a mandatory site visit, the other appointments and dates without a time", () => {
    const output = formatPublicationDetails(
      {
        dates: {
          offerOpening: { dateTime: "2026-09-02T00:00:00+02:00", ignoreTime: true },
          documentsAvailable: { dateRange: ["2026-12-22", null] },
          otherAppointments: [{ date: "2027-01-14", name: { de: "Begehung" } }],
        } as object,
        terms: { walkThroughNotes: { de: "Obligatorisch am 12.01.2027" } } as object,
      },
      "de"
    );
    expect(output).toContain("- **Offer Opening:** 2026-09-02\n");
    expect(output).toContain("- **Documents available:** 2026-12-22 to ?\n");
    expect(output).toContain("**Other Appointments:**\n- 2027-01-14 — Begehung\n");
    expect(output).toContain(
      "### Conditions\n- **Site visit:** Obligatorisch am 12.01.2027\n"
    );
  });

  it("tells the deadline to apply from the deadline for the offers", () => {
    const dates = {
      offerDeadline: "2027-01-28T17:00:00+01:00",
      offerSubmission: { dateTime: "2027-06-18T12:00:00+02:00", ignoreTime: false },
    };
    expect(formatPublicationDetails({ dates }, "fr")).toContain(
      "### Deadlines\n" +
        "- **Application Deadline:** 2027-01-28T17:00:00+01:00\n" +
        "- **Offer Submission (selected participants):** 2027-06-18T12:00:00+02:00\n"
    );
    const oneStage = { ...dates, offerSubmission: null };
    expect(formatPublicationDetails({ dates: oneStage }, "fr")).toContain(
      "### Deadlines\n- **Submission Deadline:** 2027-01-28T17:00:00+01:00\n"
    );
  });

  it("tells the time left to apply from the time left for the offers", () => {
    const now = new Date("2026-12-22T14:00:00+01:00");
    const dates = {
      offerDeadline: "2027-01-22T16:00:00+01:00",
      // simap sends midnight when there is no time: the whole day counts.
      offerSubmission: { dateTime: "2027-07-16T00:00:00+02:00", ignoreTime: true },
      qnas: [{ date: null }, { date: "2026-12-16" }],
    };
    expect(formatTimeLeft({ dates }, "de", now)).toContain(
      "\n\n- **Application Deadline, 2027-01-22:** 31 days left\n" +
        "- **Offer Submission (selected participants), 2027-07-16:** 206 days left\n" +
        "- **Questions, 2026-12-16:** passed\n"
    );
  });

  it("says nothing about the time left without a deadline", () => {
    expect(formatTimeLeft({}, "de")).toBe("");
    expect(formatTimeLeft({ dates: { qnas: [{ date: null }] } }, "de")).toBe("");
  });

  it("shows where offers are opened and where the documents are", () => {
    const office = { name: { de: "Amt" }, city: "Bern" };
    const output = formatPublicationDetails(
      {
        "project-info": {
          stateContractArea: false,
          procOfficeAddress: office,
          procurementRecipientAddress: { ...office, name: { de: "Schule" } },
          offerAddress: { reference: "Nicht öffnen" },
          documentsLanguages: ["de"],
          documentsLanguagesNote: { de: "Original deutsch" },
          documentsSourceType: "documents_source_email",
          documentsSourceEmail: "docs@example.ch",
        } as object,
        // `base` is there but does not carry the flag.
        base: {},
        dates: {
          publicOfferOpening: "yes",
          offerOpeningPostalCode: "6430",
          offerOpeningCity: { de: "Schwyz" },
          offerOpeningNotes: { de: "2. Stock" },
          offerValidityNotes: { de: "Ein Jahr" },
        } as object,
        criteria: {
          weightedQualificationCriteriaInDocuments: "yes",
          weightedQualificationCriteriaNote: { de: "Siehe `A`" },
        } as object,
      },
      "de"
    );
    for (const expected of [
      "- **Contracting Authority:** Amt, Bern\n- **Procurement Recipient:** Schule, Bern\n",
      "- **Under International Agreements (WTO/GPA):** no\n",
      "- **Offer reference:** Nicht öffnen\n",
      "- **Document languages:** de — Original deutsch\n",
      "- **Document e-mail:** docs@example.ch\n",
      "- **Offer validity note:** Ein Jahr\n- **Public offer opening:** yes\n" +
        "- **Offer opening place:** 6430 Schwyz\n- **Offer opening note:** 2. Stock\n",
      "- **Weighted qualification criteria in documents:** yes\n",
      "- **Weighted qualification criteria note:** Siehe `A`\n",
    ]) {
      expect(output).toContain(expected);
    }
  });

  it("shows amounts with their currency, VAT and note", () => {
    const output = formatPublicationDetails(
      {
        "project-info": {
          documentsCosts: { currency: "chf", price: 150 },
          documentsCostsNote: { de: "Pro Exemplar" },
        } as object,
        terms: {
          compensation: { currency: "chf", price: 0 },
          totalPrice: { currency: "eur", price: 200000, vatType: "no_vat" },
        } as object,
        decision: {
          totalPriceRange: {
            currency: "chf",
            vatType: "full",
            range: { from: 100, to: 250.5 },
          },
        } as object,
      },
      "de"
    );
    expect(output).toContain("- **Document costs:** 150 CHF — Pro Exemplar\n");
    expect(output).toContain("- **Compensation:** 0 CHF\n");
    expect(output).toContain("- **Total price:** 200000 EUR (no_vat)\n");
    expect(output).toContain("- **Price range:** 100 to 250.5 CHF (full)\n");
    // The fixture has these objects with every value null.
    const empty = formatPublicationDetails(
      loadFixture("publication-details-award.json"),
      "de"
    );
    expect(empty).not.toContain("Price range");
  });

  it("shows the notice of an offering phase, the CPC label and the expected date", () => {
    const output = formatPublicationDetails(
      {
        notice: { notice: { fr: "<p>Phase d'offre ouverte</p>" } },
        procurement: {
          cpcCode: {
            code: "60178cd7-4296-4b50-8d27-9d825020767c",
            label: { fr: "Bâti" },
          },
        } as object,
        dates: {
          publicationDateForecast: "2027-02-01",
        } as object,
      },
      "fr"
    );
    expect(output).toContain("### Notice\n- **Text:** Phase d'offre ouverte\n");
    expect(output).toContain("### Scope\n- **CPC classification:** Bâti\n");
    expect(output).toContain("- **Call for tenders expected on:** 2027-02-01\n");
  });

  it("escapes a Markdown marker at the start of a list item", () => {
    const title = { de: "# Preis" };
    const output = formatPublicationDetails(
      {
        "participant-selection": { vendors: [{ vendorName: "- A AG" }] },
        criteria: { awardCriteria: [{ title }, { title: { de: "1. Preis - 50 %" } }] },
        dates: {
          qnas: [{ note: { de: "> Frage" } }],
          otherAppointments: [{ name: { de: "**Frist:** morgen" } }],
        } as object,
        decision: { vendors: [{ vendorName: " ### B AG", rank: 1 }] },
        publishers: [
          { name: "+ C" },
          { name: "#1 D-E" },
          { name: "+GF+" },
          { name: "__F:__ G" },
          { name: "---" },
        ],
      },
      "de"
    );
    for (const item of [
      "  - \\- A AG\n",
      "  - \\# Preis\n",
      "  - 1. Preis - 50 %\n",
      "\n- \\> Frage\n",
      "\n- \\*\\*Frist:** morgen\n",
      "\n- \\#\\#\\# B AG — rank 1\n",
      "\n- \\+ C\n",
      "\n- #1 D-E\n",
      "\n- +GF+\n",
      "\n- \\_\\_F:__ G\n",
      "\n- \\-\\-\\-\n",
    ]) {
      expect(output).toContain(item);
    }
  });

  it("names the procurement recipient only when it is another office", () => {
    const office = { name: { de: "Amt" }, city: "Bern" };
    const info = { procOfficeAddress: office, procurementRecipientAddress: office };
    const output = formatPublicationDetails({ "project-info": info as object }, "de");
    expect(output).toContain("- **Contracting Authority:** Amt, Bern\n");
    expect(output).not.toContain("Procurement Recipient");
  });

  it("leaves out a field whose shape changed instead of failing", () => {
    const odd = {
      correction: "x",
      abandonment: { reasons: "none" },
      lot: 4,
      lots: [null, "x", {}, { lotNumber: {}, title: [] }],
      procurement: {
        bkpCodes: {},
        cpcCode: "x",
        contractPeriod: { dateRange: [{}, null] },
        contractDays: 90,
        orderAddress: "Bern",
      },
      "project-info": { offerLanguages: 3, offerAddress: null },
      "participant-selection": { vendors: {} },
      dates: { otherAppointments: [null, {}, { date: [] }], offerSubmission: false },
      terms: { termsCriteria: {} },
    } as unknown as PublicationDetails;
    const output = formatPublicationDetails(odd, "de");
    expect(output).toContain("## Publication Details");
    expect(output).not.toMatch(/undefined|null|\[object/);
    // No heading, bullet or period is left with nothing in it.
    expect(output).not.toMatch(/### (Lots|Deadlines|Submission)|^\s*- *$|\? to \?/m);
    expect(output).toContain("### Scope\n- **Contract period:** 90 days\n");
  });
});
