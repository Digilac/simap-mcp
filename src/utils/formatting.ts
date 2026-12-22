/**
 * Markdown formatting utilities.
 */

import type { Language, Translation } from "../types/index.js";
import type {
  ProjectSearchEntry,
  ProjectHeader,
  PublicationDetails,
} from "../types/api.js";
import { timeLeft, zurichDate, zurichDateTime } from "./dates.js";
import { getTranslation } from "./translation.js";

const SIMAP_BASE_URL = "https://www.simap.ch";

/**
 * Runs of line breaks: the two CommonMark knows (`\n`, `\r`) and the other
 * characters a reader may take for one (vertical tab, form feed, NEL, and the
 * Unicode line and paragraph separators).
 */
const LINE_BREAKS = /[\r\n\v\f\u0085\u2028\u2029]+/g;

/**
 * Keeps free text from simap on the line of the field that shows it.
 *
 * Titles, names, notes and links are written by tender publishers. The tools
 * return Markdown whose headings and `- **Field:**` lines the model reads as
 * the tool's own structure, so text that kept its line breaks could add such
 * lines: a second tender in a search result, an award section in a call for
 * tenders. Line breaks become a space; nothing else changes, so the text is
 * still quoted as published.
 *
 * Use it for every simap string a publisher can write. User input goes through
 * {@link formatInlineCode} or {@link escapeInlineCode} instead.
 */
export function singleLine(value: string): string {
  return value.replace(LINE_BREAKS, " ");
}

/**
 * Defensively escapes user input for embedding into inline Markdown *prose*
 * (i.e. plain text in list items, paragraphs — NOT inside a code span).
 *
 * Backslashes must be escaped before backticks: otherwise input like `` \` ``
 * would become `` \\` ``, which Markdown reads as a literal `\` followed by an
 * un-escaped backtick. Newlines are collapsed to spaces.
 *
 * For embedding inside a code span, use {@link formatInlineCode} instead —
 * CommonMark treats backslashes as literal inside code spans, so backslash
 * escaping does nothing there.
 */
export function escapeInlineCode(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(LINE_BREAKS, " ");
}

/**
 * Wraps user input in a CommonMark-safe inline code span.
 *
 * Per CommonMark §6.1, a code span is delimited by backtick runs of equal
 * length, and a backtick run inside the content cannot match the fence. We
 * pick a fence one longer than the longest run of backticks in `value`, and
 * pad with a single space if the content starts or ends with a backtick (the
 * pad is stripped by the parser when the content has any non-space char, so
 * the rendering is unaffected).
 *
 * Newlines are collapsed to spaces; the renderer would do this anyway, but
 * doing it here keeps tool output predictable when concatenated into
 * multi-line blocks.
 *
 * Examples:
 *   formatInlineCode("foo")        → "`foo`"
 *   formatInlineCode("a`b")        → "``a`b``"
 *   formatInlineCode("`x`")        → "`` `x` ``"
 *   formatInlineCode("a``b")       → "```a``b```"
 */
export function formatInlineCode(value: string): string {
  const cleaned = singleLine(value);
  if (cleaned === "") return "` `";

  const runs = cleaned.match(/`+/g) ?? [];
  const longestRun = runs.reduce((m, r) => Math.max(m, r.length), 0);
  const fence = "`".repeat(longestRun + 1);
  const pad = cleaned.startsWith("`") || cleaned.endsWith("`") ? " " : "";
  return `${fence}${pad}${cleaned}${pad}${fence}`;
}

/**
 * Publication fields that the response schema does not list. simap decides
 * which ones it sends and in what shape, so they are read as `unknown`: a
 * field with an unexpected shape is left out instead of failing the tool.
 */
type Fields = Record<string, unknown>;

function toFields(value: unknown): Fields {
  return typeof value === "object" && value !== null ? (value as Fields) : {};
}

function toList(value: unknown): Fields[] {
  return Array.isArray(value)
    ? value.filter((item) => typeof item === "object" && item !== null)
    : [];
}

/** The tags of simap's rich-text editor. Any other `<…>` is text: `< 5 m`. */
const HTML_TAG =
  /<(\/?)(p|br|div|ul|ol|li|h[1-6]|table|tbody|tr|td|th|strong|b|em|i|u|s|span|a)(?:\s[^<>]*)?\/?>/gi;
const INLINE_TAG = /^(strong|b|em|i|u|s|span|a)$/i;
const HTML_ENTITIES: Record<string, string> = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
};

const ATTRIBUTE = /\s([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;

/** The address an opening `<a …>` tag points to, or an empty string. */
function linkAddress(tag: string): string {
  for (const [, name, ...values] of tag.matchAll(ATTRIBUTE)) {
    if (name.toLowerCase() === "href") {
      return values
        .join("")
        .trim()
        .replace(/^mailto:/i, "");
    }
  }
  return "";
}

/** `https://x.ch/` is `https://x.ch`. After a path, a final slash matters. */
function withoutRootSlash(address: string): string {
  return address.replace(/^((?:https?:\/\/)?[^/?#]+)\/$/i, "$1");
}

/**
 * Turns a simap value (translation, string, number or flag) into plain text on
 * one line. Descriptions come as HTML, so tags are removed, entities decoded and
 * the address of a link added after its text when the text does not show it. Like
 * {@link singleLine}, the result cannot add lines to the output.
 */
export function plainText(value: unknown, lang: Language): string {
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "yes" : "no";
  const text: unknown =
    typeof value === "string"
      ? value
      : getTranslation(toFields(value) as Translation, lang);
  if (typeof text !== "string") return "";

  let link = { address: "", start: 0 };
  const withoutHtml = text
    .replace(HTML_TAG, (match: string, closing: string, tag: string, at: number) => {
      if (tag.toLowerCase() === "a" && !closing) {
        link = { address: linkAddress(match), start: at + match.length };
      } else if (tag.toLowerCase() === "a" && link.address) {
        // An address the text already shows is not repeated.
        const { address, start } = link;
        link = { address: "", start: 0 };
        const words = plainText(text.slice(start, at), lang).split(" ");
        const shown = words.map(withoutRootSlash);
        const target = withoutRootSlash(plainText(address, lang));
        return shown.includes(target) ||
          shown.includes(target.replace(/^https?:\/\//i, ""))
          ? ""
          : ` (${address})`;
      }
      if (INLINE_TAG.test(tag)) return "";
      return tag.toLowerCase() === "li" && !closing ? " • " : " ";
    })
    .replace(/&(?:nbsp|amp|lt|gt|quot|#39);/g, (entity) => HTML_ENTITIES[entity]);
  return singleLine(withoutHtml).replace(/\s+/g, " ").trim();
}

/**
 * A Markdown marker that would open a heading, a list, a quote, a rule, a code
 * block or a bold label. `#1 AG` and `+GF+` are plain names, not markers.
 */
const LEADING_MARKER = /^(?:[*_]+|>|[#+-]+(?=\s|$)|`{3,}|~{3,})/;

/** A list item that starts with text from simap, its leading marker escaped. */
function listItem(text: string, indent = ""): string {
  const escaped = text
    .trimStart()
    .replace(LEADING_MARKER, (marker) => marker.replace(/./g, "\\$&"));
  return `${indent}- ${escaped}\n`;
}

/** A `- **Label:** value` line, or nothing when there is no value. */
function line(label: string, value: string): string {
  return value ? `- **${label}:** ${value}\n` : "";
}

/** `{ price, currency, vatType }`, or the same with a `range: { from, to }`. */
function formatPrice(value: unknown, lang: Language): string {
  const { price, range, currency, vatType } = toFields(value);
  const { from, to } = toFields(range);
  const amounts = (price === undefined ? [from, to] : [price]).map((amount) =>
    typeof amount === "number" ? String(amount) : ""
  );
  if (!amounts.some(Boolean)) return "";
  const vat = plainText(vatType, lang);
  return [
    amounts.map((amount) => amount || "?").join(" to "),
    plainText(currency, lang).toUpperCase(),
    vat && `(${vat})`,
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * One line per labelled field that has a value, a text or an amount. simap keeps the note of a field
 * under the same name plus `Note`; it follows the value.
 */
function formatFields(
  source: Fields,
  labels: Record<string, string>,
  lang: Language
): string {
  return Object.entries(labels)
    .map(([key, label]) => {
      const value = formatPrice(source[key], lang) || plainText(source[key], lang);
      const note = plainText(source[`${key}Note`], lang);
      return line(label, [value, note].filter(Boolean).join(" — "));
    })
    .join("");
}

/** A date, or `{ dateTime, ignoreTime }`: `ignoreTime` marks a date sent as midnight. */
function formatDate(value: unknown, lang: Language): string {
  const { dateTime = value, ignoreTime } = toFields(value);
  if (typeof dateTime !== "string") return "";
  return plainText(ignoreTime === true ? dateTime.slice(0, 10) : dateTime, lang);
}

/** `{ dateRange: [from, to] }`, or a number of days. */
function formatPeriod(period: unknown, days: unknown, lang: Language): string {
  const { dateRange } = toFields(period);
  const dates = Array.isArray(dateRange)
    ? dateRange.map((date) => plainText(date, lang))
    : [];
  if (dates.some(Boolean)) return dates.map((date) => date || "?").join(" to ");
  return typeof days === "number" ? `${days} days` : "";
}

function formatAddress(value: unknown, lang: Language): string {
  const address = toFields(value);
  const text = (key: string) => plainText(address[key], lang);
  const town = [text("postalCode"), text("city")].filter(Boolean).join(" ");
  return [text("name"), text("street"), town, text("cantonId")]
    .filter(Boolean)
    .join(", ");
}

function formatStrings(value: unknown, lang: Language): string {
  return Array.isArray(value)
    ? value
        .map((item) => plainText(item, lang))
        .filter(Boolean)
        .join(", ")
    : "";
}

function formatCodes(value: unknown, lang: Language): string {
  return toList(value)
    .map(({ code, label }) => [plainText(code, lang), plainText(label, lang)])
    .map((parts) => parts.filter(Boolean).join(" "))
    .filter(Boolean)
    .join("; ");
}

/**
 * Builds the simap.ch URL for a project.
 */
export function buildSimapUrl(projectId: string, lang: Language): string {
  return `${SIMAP_BASE_URL}/${lang}/project-detail/${projectId}`;
}

/**
 * Formats a project search entry for display.
 */
export function formatProject(project: ProjectSearchEntry, lang: Language): string {
  const title = singleLine(getTranslation(project.title, lang));
  const procOffice = singleLine(getTranslation(project.procOfficeName, lang));
  const simapUrl = buildSimapUrl(project.id, lang);

  let result = `## ${title}\n\n`;
  result += `- **simap Link:** ${simapUrl}\n`;
  result += `- **Project Number:** ${project.projectNumber}\n`;
  result += `- **Publication Number:** ${project.publicationNumber}\n`;
  result += `- **Publication Date:** ${project.publicationDate}\n`;
  result += `- **Publication Type:** ${project.pubType}\n`;
  result += `- **Type:** ${project.projectSubType}\n`;
  result += `- **Process:** ${project.processType}\n`;
  result += `- **Office:** ${procOffice}\n`;
  result += `- **Project ID:** ${project.id}\n`;
  result += `- **Publication ID:** ${project.publicationId}\n`;

  if (project.orderAddress) {
    const addr = project.orderAddress;
    const city =
      typeof addr.city === "object" && addr.city !== null
        ? getTranslation(addr.city, lang)
        : addr.city;
    const canton = addr.cantonId || addr.canton;
    if (city || canton) {
      result += `- **Location:** ${singleLine([city, canton].filter(Boolean).join(", "))}\n`;
    }
  }

  if (project.lots && project.lots.length > 0) {
    result += `\n### Lots (${project.lots.length})\n`;
    for (const lot of project.lots) {
      // Each lot has its own latest publication: one can be awarded, another open.
      const pubType = lot.pubType ? ` (${lot.pubType})` : "";
      result += `- Lot ${lot.lotNumber}: ${singleLine(getTranslation(lot.lotTitle, lang))}${pubType}\n`;
    }
  }

  return result;
}

/**
 * Formats project header information.
 */
export function formatProjectHeader(
  header: ProjectHeader,
  lang: Language,
  projectId?: string
): string {
  let result = `## General Information\n\n`;
  if (projectId) {
    result += `- **simap Link:** ${buildSimapUrl(projectId, lang)}\n`;
  }
  result += `- **Project Number:** ${header.projectNumber || "N/A"}\n`;
  // Projects with lots have no project-level publication: fall back to the
  // first lot's publication title.
  const title =
    header.latestPublication?.title ??
    header.lots?.find((lot) => lot.latestPublication?.title)?.latestPublication?.title;
  result += `- **Title:** ${singleLine(getTranslation(title, lang)) || "N/A"}\n`;
  result += `- **Type:** ${header.projectSubType || "N/A"}\n`;
  result += `- **Process:** ${header.processType || "N/A"}\n`;

  if (header.latestPublication) {
    const pub = header.latestPublication;
    result += `\n### Latest Publication\n`;
    result += `- **Date:** ${pub.dates?.publicationDate || "N/A"}\n`;
    result += `- **Number:** ${pub.publicationNumber || "N/A"}\n`;
    result += `- **Type:** ${pub.pubType || "N/A"}\n`;
    if (pub.id) {
      result += `- **Publication ID:** ${pub.id}\n`;
    }
  }

  if (header.lots && header.lots.length > 0) {
    result += `\n### Lots (${header.lots.length})\n`;
    for (const lot of header.lots) {
      result += `\n#### Lot ${lot.lotNumber}: ${singleLine(getTranslation(lot.title, lang)) || "N/A"}\n`;
      if (lot.id) {
        result += `- Lot ID: ${lot.id}\n`;
      }
      if (lot.latestPublication) {
        const pub = lot.latestPublication;
        result += `- Publication: ${pub.publicationNumber || "N/A"} (${pub.dates?.publicationDate || "N/A"})\n`;
        if (pub.id) {
          result += `- Publication ID: ${pub.id}\n`;
        }
      }
    }
  }

  return result;
}

/**
 * Formats publication details.
 *
 * Sections are rendered only when the underlying data is present. The response
 * shape varies by publication `type` (tender / award / ...) — no one section
 * is guaranteed.
 */
export function formatPublicationDetails(
  details: PublicationDetails,
  lang: Language
): string {
  const parts: string[] = [];

  parts.push(formatPublicationInfoSection(details, lang));

  parts.push(...formatStatusSections(details, lang));

  const cpv = formatCpvSection(details, lang);
  if (cpv) parts.push(cpv);

  const scope = formatScope(toFields(details.procurement), lang);
  if (scope) parts.push(`### Scope\n${scope}`);

  const lots = formatLotDetailsSection(details, lang);
  if (lots) parts.push(lots);

  const deadlines = formatDeadlinesSection(details, lang);
  if (deadlines) parts.push(deadlines);

  const terms = formatTermsSection(details, lang);
  if (terms) parts.push(terms);

  const criteria = formatCriteriaSection(details, lang);
  if (criteria) parts.push(criteria);

  const submission = formatSubmissionSection(details, lang);
  if (submission) parts.push(submission);

  const award = formatAwardDecisionSection(details, lang);
  if (award) parts.push(award);

  const publishers = formatPublishersSection(details);
  if (publishers) parts.push(publishers);

  return parts.join("\n") + "\n";
}

/**
 * Renders the top-level "Publication Details" header + summary lines (title,
 * numbers, type, dates). Always returns a string — the header is emitted even
 * when every field is absent, so callers can rely on a stable anchor.
 */
function formatPublicationInfoSection(
  details: PublicationDetails,
  lang: Language
): string {
  const base = details.base ?? undefined;
  const info = details["project-info"] ?? undefined;

  const title =
    (base?.title && getTranslation(base.title, lang)) ||
    (info?.title && getTranslation(info.title, lang)) ||
    "";

  const processType =
    base?.processType || info?.processType || details.procurement?.processType;
  const orderType = base?.orderType || info?.orderType || details.procurement?.orderType;

  const typeLine = [details.type, processType, orderType].filter(Boolean).join(" · ");

  let out = `## Publication Details\n\n`;
  if (title) out += `- **Title:** ${singleLine(title)}\n`;
  if (base?.publicationNumber) {
    out += `- **Publication Number:** ${base.publicationNumber}\n`;
  }
  if (base?.projectNumber) {
    out += `- **Project Number:** ${base.projectNumber}\n`;
  }
  if (base?.publicationDate) {
    out += `- **Publication Date:** ${base.publicationDate}\n`;
  }
  if (typeLine) out += `- **Type:** ${typeLine}\n`;
  const authority = formatAddress(toFields(info).procOfficeAddress, lang);
  const recipient = formatAddress(toFields(info).procurementRecipientAddress, lang);
  out += line("Contracting Authority", authority);
  if (recipient !== authority) out += line("Procurement Recipient", recipient);
  // Awards, abandonments and participant selections can concern a single lot.
  const lot = toFields(details.lot ?? details.abandonedLot);
  out += line("Lot", formatLotName(lot, lang));
  out += line(
    "Under International Agreements (WTO/GPA)",
    plainText(toFields(base).stateContractArea, lang) ||
      plainText(toFields(info).stateContractArea, lang)
  );
  if (details.hasProjectDocuments !== undefined && details.hasProjectDocuments !== null) {
    out += `- **Has Project Documents:** ${details.hasProjectDocuments ? "yes" : "no"}\n`;
  }
  return out;
}

/**
 * Renders the CPV (Common Procurement Vocabulary) code section.
 * Returns null when no CPV code is present on either `base` or `procurement`.
 */
function formatCpvSection(details: PublicationDetails, lang: Language): string | null {
  // `base.cpvCode` may be a partial object (e.g. label only) — prefer it only
  // when it carries an actual `.code`, otherwise fall back to `procurement`.
  const cpv = details.base?.cpvCode?.code
    ? details.base.cpvCode
    : details.procurement?.cpvCode;
  if (!cpv || !cpv.code) return null;
  const label = cpv.label ? singleLine(getTranslation(cpv.label, lang)) : "";
  let out = `### CPV\n`;
  out += label ? `- **${cpv.code}** — ${label}\n` : `- **${cpv.code}**\n`;
  return out;
}

/** `12 — Title`, or an empty string for a publication that names no lot. */
function formatLotName(lot: Fields, lang: Language): string {
  return [plainText(lot.lotNumber, lang), plainText(lot.title, lang)]
    .filter(Boolean)
    .join(" — ");
}

/**
 * Renders what the publication announces besides a call for tenders: the notice
 * of an offering phase, what a correction changed, why a project was abandoned
 * or revoked, and who was selected.
 */
function formatStatusSections(details: PublicationDetails, lang: Language): string[] {
  const correction = toFields(details.correction);
  const abandonment = toFields(details.abandonment);
  const revocation = toFields(details.revocation);
  const selection = toFields(details["participant-selection"]);
  const participants = toList(selection.vendors)
    .map(({ vendorName }) => plainText(vendorName, lang))
    .filter(Boolean)
    .map((name) => listItem(name, "  "));
  // Says how long, and where, the decision can be appealed.
  const remedies = (source: Fields) =>
    line("Remedies notice", plainText(source.remediesNotice, lang));

  const sections = {
    Notice: line("Text", plainText(toFields(details.notice).notice, lang)),
    Correction:
      line("Remarks", plainText(correction.remarks, lang)) +
      line("Changed fields", formatStrings(correction.correctionDiffKeys, lang)),
    Abandonment:
      line("Reasons", formatStrings(abandonment.reasons, lang)) +
      line("Other reason", plainText(abandonment.otherReason, lang)) +
      line("Remarks", plainText(abandonment.remarks, lang)) +
      remedies(abandonment),
    Revocation:
      line("Reason", plainText(revocation.reason, lang)) +
      line("Remarks", plainText(revocation.remarks, lang)) +
      remedies(revocation),
    "Participant Selection":
      line("Note", plainText(selection.participantSelectionNote, lang)) +
      (participants.length > 0
        ? `- **Selected participants:** ${participants.length}\n${participants.join("")}`
        : "") +
      remedies(selection),
  };
  return Object.entries(sections)
    .filter(([, body]) => body)
    .map(([title, body]) => `### ${title}\n${body}`);
}

/**
 * Renders what is being procured, where and when. simap uses the same fields
 * for the whole contract (`procurement`) and for each lot.
 */
function formatScope(source: Fields, lang: Language): string {
  const text = (key: string) => plainText(source[key], lang);
  const place = [
    formatAddress(source.orderAddress, lang),
    text("orderAddressDescription"),
  ];
  return (
    formatFields(
      source,
      {
        projectOrderDescription: "Project description",
        orderDescription: "Description",
        constructionType: "Construction type",
        constructionCategory: "Construction category",
        supplyType: "Supply type",
      },
      lang
    ) +
    line("Additional CPV codes", formatCodes(source.additionalCpvCodes, lang)) +
    // Its `code` is an internal id: only the label means something.
    line("CPC classification", plainText(toFields(source.cpcCode).label, lang)) +
    line("BKP codes", formatCodes(source.bkpCodes, lang)) +
    line("eBKP-H codes", formatCodes(source.ebkphCodes, lang)) +
    line("eBKP-T codes", formatCodes(source.ebkptCodes, lang)) +
    line("NPK codes", formatCodes(source.npkCodes, lang)) +
    line("OAG codes", formatCodes(source.oagCodes, lang)) +
    line("Place of performance", place.filter(Boolean).join(" — ")) +
    line(
      "Contract period",
      formatPeriod(source.contractPeriod, source.contractDays, lang)
    ) +
    formatFields(source, { canContractBeExtended: "Contract extension" }, lang) +
    line(
      "Execution period",
      formatPeriod(source.executionPeriod, source.executionDays, lang)
    ) +
    formatFields(
      source,
      {
        executionNote: "Execution note",
        options: "Options",
        variants: "Variants",
        partialOffers: "Partial offers",
      },
      lang
    )
  );
}

/**
 * Renders the lots of this publication, each with its own scope and criteria.
 * The project header already lists every lot of the project with its IDs.
 */
function formatLotDetailsSection(
  details: PublicationDetails,
  lang: Language
): string | null {
  const blocks = toList(details.lots)
    .map((lot) => ({
      name: formatLotName(lot, lang),
      body: formatScope(lot, lang) + formatCriteria(lot, lang),
    }))
    .filter(({ name, body }) => name || body)
    .map(({ name, body }) => `\n#### Lot ${name || "(unnamed)"}\n${body}`);
  if (blocks.length === 0) return null;
  return `### Lots in This Publication (${blocks.length})\n${blocks.join("")}`;
}

/**
 * Renders how to submit an offer and where the tender documents are.
 */
function formatSubmissionSection(
  details: PublicationDetails,
  lang: Language
): string | null {
  const info = toFields(details["project-info"]);
  const documentLanguages = [
    formatStrings(info.documentsLanguages, lang),
    plainText(info.documentsLanguagesNote, lang),
  ];
  const body =
    line("Offer languages", formatStrings(info.offerLanguages, lang)) +
    line("Offer channels", formatStrings(info.offerTypes, lang)) +
    line("Offer address", formatAddress(info.offerAddress, lang)) +
    formatFields(
      toFields(info.offerAddress),
      { reference: "Offer reference", email: "Offer e-mail" },
      lang
    ) +
    formatFields(
      info,
      {
        offerDigitalExternalPlatformUrl: "Offer platform",
        offerSpecificNote: "Offer note",
        participantLotsLimitation: "Limit on lots per bidder",
        participantLimitation: "Limit on participants",
        dialog: "Dialogue",
        publicationLanguagesComment: "Language note",
      },
      lang
    ) +
    line("Document languages", documentLanguages.filter(Boolean).join(" — ")) +
    formatFields(
      info,
      {
        documentsSourceType: "Document source",
        documentsSourceUrl: "Document link",
        documentsSourceEmail: "Document e-mail",
      },
      lang
    ) +
    line("Document address", formatAddress(info.documentsSourceAddress, lang)) +
    formatFields(
      info,
      {
        documentsSourceNote: "Document note",
        documentsWithCosts: "Documents with costs",
        documentsCosts: "Document costs",
      },
      lang
    );
  return body ? `### Submission\n${body}` : null;
}

const OFFER_SUBMISSION_LABEL = "Offer Submission (selected participants)";

/** With a separate date for the offers, `offerDeadline` is the one to apply. */
function offerDeadlineLabel(offerSubmission: string): string {
  return offerSubmission ? "Application Deadline" : "Submission Deadline";
}

/**
 * Renders how long is left to submit and to ask questions, or an empty string
 * when the publication gives no such date. This is our own calculation: simap's
 * API terms ask to keep it apart from the data, so it has its own section and
 * says where it comes from.
 */
export function formatTimeLeft(
  details: PublicationDetails,
  lang: Language,
  now: Date = new Date()
): string {
  const offerSubmission = formatDate(toFields(details.dates).offerSubmission, lang);
  const deadlines: [label: string, deadline: string | null | undefined][] = [
    [offerDeadlineLabel(offerSubmission), details.dates?.offerDeadline],
    [OFFER_SUBMISSION_LABEL, offerSubmission],
    ...(details.dates?.qnas ?? []).map((q): [string, typeof q.date] => [
      "Questions",
      q.date,
    ]),
  ];
  const lines = deadlines.map(([label, deadline]) => {
    const result = deadline ? timeLeft(deadline, now) : undefined;
    return result ? `- **${label}, ${result.day}:** ${result.left}\n` : "";
  });
  if (!lines.some(Boolean)) return "";

  return (
    `\n## Time Left\n\n` +
    `*Calculated by simap-mcp, not part of the publication: calendar days from ${zurichDateTime(now)}, Swiss time.*\n\n` +
    lines.join("")
  );
}

/**
 * The deadline to submit or apply of one search result, with the days left, or
 * null when it has passed. A result without a readable deadline is kept and says
 * so: dropping it would hide a call that may be open. `details` is undefined
 * when simap did not return them.
 */
export function formatOpenDeadline(
  details: PublicationDetails | undefined,
  lang: Language,
  now: Date = new Date()
): string | null {
  const heading = `\n### Deadline\n`;
  if (!details) {
    return `${heading}*Not checked: the details of this publication could not be read. Try get_tender_details.*\n`;
  }
  const deadline = details.dates?.offerDeadline;
  const result = deadline ? timeLeft(deadline, now) : undefined;
  if (!result) {
    return `${heading}*Not checked: the publication gives no deadline that can be read.*\n`;
  }
  // simap has no way to say "that day" without a time: midnight can be exact,
  // or a day the buyer entered alone. Until that day is over, the call is kept.
  const midnightToday =
    zurichDateTime(new Date(deadline as string)) === `${zurichDate(now)} 00:00`;
  if (result.left === "passed" && !midnightToday) return null;
  const left =
    result.left === "passed"
      ? "passed at 00:00 today, unless the buyer means the whole day"
      : result.left;

  const label = offerDeadlineLabel(
    formatDate(toFields(details.dates).offerSubmission, lang)
  );
  return (
    `${heading}- **${label}:** ${deadline}\n` +
    `- **Time left (calculated by simap-mcp, Swiss time):** ${left}\n`
  );
}

/**
 * Renders submission / opening / validity deadlines and Q&A rounds.
 * Returns null when `details.dates` is missing or contains no displayable field,
 * so the section header is not emitted for empty payloads (common on awards).
 */
function formatDeadlinesSection(
  details: PublicationDetails,
  lang: Language
): string | null {
  const dates = details.dates;
  if (!dates) return null;

  const more = toFields(dates);
  const openingPlace = [more.offerOpeningPostalCode, more.offerOpeningCity]
    .map((part) => plainText(part, lang))
    .filter(Boolean);
  const offerSubmission = formatDate(more.offerSubmission, lang);
  const extra =
    line(OFFER_SUBMISSION_LABEL, offerSubmission) +
    formatFields(
      more,
      {
        offerSubmissionNotes: "Offer submission note",
        offerValidityNotes: "Offer validity note",
        publicOfferOpening: "Public offer opening",
      },
      lang
    ) +
    line("Offer opening place", openingPlace.join(" ")) +
    formatFields(more, { offerOpeningNotes: "Offer opening note" }, lang) +
    // simap excludes the day itself.
    line("Express interest before", formatDate(more.expressionOfInterestUntil, lang)) +
    line("Call for tenders expected on", formatDate(more.publicationDateForecast, lang)) +
    line(
      "Participation request opening",
      formatDate(more.participationRequestOpening, lang)
    ) +
    line("Selection of participants", formatDate(more.selectParticipants, lang)) +
    formatFields(
      more,
      {
        participationRequestOpeningNotes: "Participation request opening note",
        selectParticipantsNotes: "Selection of participants note",
      },
      lang
    ) +
    line("Documents available", formatPeriod(more.documentsAvailable, undefined, lang)) +
    formatFields(
      more,
      {
        specificDeadlinesAndFormalRequirements: "Formal requirements",
        qnaRoundSourceType: "Q&A source",
      },
      lang
    );
  const appointments = toList(more.otherAppointments)
    .map(({ date, name, note }) =>
      [date, name, note].map((part) => plainText(part, lang))
    )
    .map((parts) => parts.filter(Boolean).join(" — "))
    .filter(Boolean);

  const qnas = dates.qnas ?? [];
  const hasAny =
    extra ||
    appointments.length > 0 ||
    dates.offerDeadline ||
    dates.offerOpening?.dateTime ||
    dates.offerValidityDeadlineDays != null ||
    dates.offerValidityDeadlineDate ||
    qnas.length > 0;
  if (!hasAny) return null;

  let out = `### Deadlines\n`;
  if (dates.offerDeadline) {
    out += `- **${offerDeadlineLabel(offerSubmission)}:** ${dates.offerDeadline}\n`;
  }
  if (dates.offerOpening?.dateTime) {
    out += `- **Offer Opening:** ${formatDate(dates.offerOpening, lang)}\n`;
  }
  if (dates.offerValidityDeadlineDate) {
    out += `- **Offer Validity Until:** ${dates.offerValidityDeadlineDate}\n`;
  } else if (dates.offerValidityDeadlineDays != null) {
    out += `- **Offer Validity:** ${dates.offerValidityDeadlineDays} days\n`;
  }
  out += extra;
  if (appointments.length > 0) {
    out += `\n**Other Appointments:**\n`;
    out += appointments.map((appointment) => listItem(appointment)).join("");
  }
  if (qnas.length > 0) {
    out += `\n**Q&A Rounds:**\n`;
    for (const q of qnas) {
      const note = q.note ? getTranslation(q.note, lang) : "";
      const parts = [q.date, note, q.externalLink].filter(Boolean).join(" — ");
      out += listItem(singleLine(parts) || "(no date)");
    }
  }
  return out;
}

/**
 * Renders contractual terms (consortium / subcontracting rules, business and
 * payment terms, remedies notice). Returns null when every displayable term is
 * empty, so the section is skipped rather than shown with a lone header.
 */
function formatTermsSection(details: PublicationDetails, lang: Language): string | null {
  const terms = details.terms;
  if (!terms) return null;

  const termsNote = terms.termsNote ? getTranslation(terms.termsNote, lang) : "";
  const remedies = terms.remediesNotice ? getTranslation(terms.remediesNotice, lang) : "";
  const termsOfBusiness = terms.termsOfBusiness
    ? getTranslation(terms.termsOfBusiness, lang)
    : "";
  const termsOfPayment = terms.termsOfPayment
    ? getTranslation(terms.termsOfPayment, lang)
    : "";

  const more = toFields(terms);
  const extra =
    formatFields(
      more,
      {
        // A site visit can be mandatory, and missing it excludes the bidder.
        walkThroughNotes: "Site visit",
        consortiumMultiApplicationAllowed: "Several consortia per bidder allowed",
        consortiumNote: "Consortium note",
        subContractorMultiApplicationAllowed: "Subcontractor in several offers allowed",
        subContractorNote: "Subcontracting note",
        purchasesAllowed: "Purchases allowed",
        purchaseMaxShareOfTotalPrice: "Maximum share of purchases",
        purchaseNote: "Purchases note",
        otherRequirements: "Other requirements",
        nonWTORequirements: "Requirements outside the WTO agreement",
        securityDeposits: "Security deposits",
        includedCosts: "Included costs",
        compensation: "Compensation",
        totalPrice: "Total price",
        preInvolvedVendor: "Bidders already involved",
        independentExperts: "Independent experts",
        bindingJuryDecision: "Binding jury decision",
        anonymity: "Anonymity",
      },
      lang
    ) + formatCriteriaList("Participation conditions listed", more.termsCriteria, lang);

  const hasAny =
    extra ||
    terms.consortiumAllowed ||
    terms.subContractorAllowed ||
    terms.termsType ||
    termsNote ||
    remedies ||
    termsOfBusiness ||
    termsOfPayment;
  if (!hasAny) return null;

  let out = `### Conditions\n`;
  if (terms.consortiumAllowed) {
    out += `- **Consortium allowed:** ${terms.consortiumAllowed}\n`;
  }
  if (terms.subContractorAllowed) {
    out += `- **Subcontracting allowed:** ${terms.subContractorAllowed}\n`;
  }
  if (terms.termsType) {
    out += `- **Terms type:** ${terms.termsType}\n`;
  }
  out += extra;
  if (termsNote) {
    out += `- **Terms note:** ${escapeInlineCode(termsNote)}\n`;
  }
  if (termsOfBusiness) {
    out += `- **Terms of business:** ${escapeInlineCode(termsOfBusiness)}\n`;
  }
  if (termsOfPayment) {
    out += `- **Terms of payment:** ${escapeInlineCode(termsOfPayment)}\n`;
  }
  if (remedies) {
    out += `- **Remedies notice:** ${escapeInlineCode(remedies)}\n`;
  }
  return out;
}

/**
 * Renders a list of criteria: how many there are, then each one with its
 * weighting, its description and the proof it asks for.
 */
function formatCriteriaList(label: string, value: unknown, lang: Language): string {
  const criteria = toList(value);
  if (criteria.length === 0) return "";
  const items = criteria.map((criterion) => {
    const weighting = plainText(criterion.weighting, lang);
    const maxPoints = plainText(criterion.maxPoints, lang);
    const proof = plainText(criterion.verification, lang);
    const parts = [
      plainText(criterion.title, lang),
      weighting && `weighting ${weighting}`,
      maxPoints && `max ${maxPoints} points`,
      plainText(criterion.description, lang),
      proof && `proof: ${proof}`,
    ].filter(Boolean);
    return parts.length > 0 ? listItem(parts.join(" — "), "  ") : "";
  });
  return `- **${label}:** ${criteria.length}\n${items.join("")}`;
}

/**
 * Renders the qualification and award criteria of a publication or of one lot:
 * a project with lots has no criteria of its own.
 */
function formatCriteria(source: Fields, lang: Language): string {
  const text = (key: string) => plainText(source[key], lang);
  return (
    line(
      "Qualification criteria in documents",
      text("qualificationCriteriaInDocuments")
    ) +
    formatCriteriaList(
      "Qualification criteria listed",
      source.qualificationCriteria,
      lang
    ) +
    line(
      "Qualification criteria note",
      escapeInlineCode(text("qualificationCriteriaNote"))
    ) +
    line(
      "Weighted qualification criteria in documents",
      text("weightedQualificationCriteriaInDocuments")
    ) +
    formatCriteriaList(
      "Weighted qualification criteria listed",
      source.weightedQualificationCriteria,
      lang
    ) +
    line(
      "Weighted qualification criteria note",
      text("weightedQualificationCriteriaNote")
    ) +
    line("Award criteria selection", text("awardCriteriaSelection")) +
    formatCriteriaList("Award criteria listed", source.awardCriteria, lang) +
    line("Award criteria note", escapeInlineCode(text("awardCriteriaNote")))
  );
}

function formatCriteriaSection(
  details: PublicationDetails,
  lang: Language
): string | null {
  const body = formatCriteria(toFields(details.criteria), lang);
  return body ? `### Criteria\n${body}` : null;
}

type AwardDecision = NonNullable<PublicationDetails["decision"]>;

/** When the award was decided, how many offers came in and what the price covers. */
function formatAwardFacts(decision: AwardDecision, lang: Language): string {
  let out = "";
  if (decision.awardDecisionDate) {
    out += `- **Decision Date:** ${decision.awardDecisionDate}\n`;
  }
  if (decision.numberOfSubmissions != null) {
    out += `- **Number of Submissions:** ${decision.numberOfSubmissions}\n`;
  }
  if (decision.totalPriceSelection) {
    out += `- **Total Price Basis:** ${decision.totalPriceSelection}\n`;
  }
  return (
    out +
    formatFields(
      toFields(decision),
      { totalPriceRange: "Price range", totalPriceSelectionNote: "Price note" },
      lang
    )
  );
}

/** Who won, one line each with the price, the rank and the note. */
function formatAwardees(decision: AwardDecision, lang: Language): string {
  const vendors = decision.vendors ?? [];
  if (vendors.length === 0) return "";

  let out = `\n**Awardees:**\n`;
  for (const v of vendors) {
    const name = singleLine(v.vendorName || "(unnamed)");
    let line = name;
    if (v.price?.price != null) {
      const currency = (v.price.currency || "CHF").toUpperCase();
      line += ` — ${v.price.price} ${currency}`;
      if (v.price.vatType) line += ` (${v.price.vatType})`;
    }
    if (v.rank != null) line += ` — rank ${v.rank}`;
    const note = v.note ? getTranslation(v.note, lang) : "";
    if (note) line += ` — ${escapeInlineCode(note)}`;
    out += listItem(line);
  }
  return out;
}

/**
 * The result of an award without its justification and legal texts, or an empty
 * string when the publication holds no award decision.
 */
export function formatAward(details: PublicationDetails, lang: Language): string {
  const { decision } = details;
  return decision
    ? formatAwardFacts(decision, lang) + formatAwardees(decision, lang)
    : "";
}

/**
 * Renders award decision data (decision date, submissions count, winning
 * vendors with price/rank). Returns null on tender-type publications that have
 * not yet reached the award stage — i.e. when `details.decision` is absent.
 */
function formatAwardDecisionSection(
  details: PublicationDetails,
  lang: Language
): string | null {
  const { decision } = details;
  if (!decision) return null;

  const body =
    formatAwardFacts(decision, lang) +
    formatFields(
      toFields(decision),
      {
        awardDecisionJustification: "Justification",
        awardDecisionNote: "Note",
        awardDecisionJuryDescription: "Jury",
        remediesNotice: "Remedies notice",
      },
      lang
    ) +
    formatAwardees(decision, lang);
  return body ? `### Award Decision\n${body}` : null;
}

/**
 * Renders the list of publishing organisations attached to the publication.
 * Returns null when the publishers array is empty, to avoid an empty section.
 */
function formatPublishersSection(details: PublicationDetails): string | null {
  const publishers = details.publishers ?? [];
  if (publishers.length === 0) return null;
  let out = `### Publishers\n`;
  for (const p of publishers) {
    const name = singleLine(p.name || "(unnamed)");
    const id = p.id ? ` (${p.id})` : "";
    out += listItem(`${name}${id}`);
  }
  return out;
}

/**
 * Creates a markdown header with optional count.
 */
export function formatHeader(title: string, count?: number): string {
  if (count !== undefined) {
    return `# ${title}\n\n**${count} result(s)**\n\n`;
  }
  return `# ${title}\n\n`;
}
