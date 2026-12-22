/**
 * Notice that simap's API terms require next to publication data.
 */

import type { Language } from "../types/index.js";

/**
 * Wording set by simap.ch, copied from section 5 of its API terms in each
 * language (https://www.simap.ch/en/about/legal, "GTC" tab). Do not reword.
 */
export const OFFICIAL_NOTICE: Record<Language, string> = {
  de: "Dies ist keine amtliche Veröffentlichung. Massgebend sind die auf der Plattform www.simap.ch veröffentlichten Daten.",
  fr: "Ceci n'est pas une publication officielle. Les données publiées sur la plateforme www.simap.ch font foi.",
  it: "La presente pubblicazione non è ufficiale, fanno fede i dati pubblicati sulla piattaforma www.simap.ch.",
  en: "This is not an official publication. The data published on the www.simap.ch platform are authoritative.",
};

/** Ends a tool output that shows publication data with the notice, as a quote. */
export function withOfficialNotice(markdown: string, lang: Language): string {
  return `${markdown.trimEnd()}\n\n> ${OFFICIAL_NOTICE[lang]}\n`;
}
