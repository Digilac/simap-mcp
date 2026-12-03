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
  formatProjectHeader,
  formatPublicationDetails,
} from "../../src/utils/formatting.js";
import {
  ProjectHeaderSchema,
  PublicationDetailsSchema,
} from "../../src/types/schemas.js";
import type { ProjectHeader, PublicationDetails } from "../../src/types/api.js";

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
    expect(output).toContain("#### Lot 1: Consultant en gouvernance de la sécurité SI");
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
