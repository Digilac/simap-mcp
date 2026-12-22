/**
 * Tests for the notice simap's API terms require next to publication data.
 */

import { describe, it, expect } from "vitest";
import { OFFICIAL_NOTICE, withOfficialNotice } from "../../src/utils/official-notice.js";

describe("withOfficialNotice", () => {
  // simap sets the wording: spelled out here so an edit cannot go unnoticed.
  it("keeps simap's wording in each language", () => {
    expect(OFFICIAL_NOTICE).toEqual({
      de: "Dies ist keine amtliche Veröffentlichung. Massgebend sind die auf der Plattform www.simap.ch veröffentlichten Daten.",
      fr: "Ceci n'est pas une publication officielle. Les données publiées sur la plateforme www.simap.ch font foi.",
      it: "La presente pubblicazione non è ufficiale, fanno fede i dati pubblicati sulla piattaforma www.simap.ch.",
      en: "This is not an official publication. The data published on the www.simap.ch platform are authoritative.",
    });
  });

  it("puts the notice last, in its own quote block", () => {
    expect(withOfficialNotice("# Title\n\nText\n\n", "en")).toBe(
      `# Title\n\nText\n\n> ${OFFICIAL_NOTICE.en}\n`
    );
  });
});
