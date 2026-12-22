/**
 * Tests for brief_buyer prompt.
 */

import { describe, it, expect } from "vitest";
import {
  briefBuyerArgsSchema as schema,
  buildBriefBuyerPrompt,
  handler,
} from "../../src/prompts/brief-buyer.js";

const PROJECT_ID = "bc4a52ee-2a33-40fb-912f-d4863b9285bf";
const URL_FR = `https://www.simap.ch/fr/project-detail/${PROJECT_ID}`;

const byName = buildBriefBuyerPrompt({ buyer: "Ville de Lausanne" });
const byLink = buildBriefBuyerPrompt({ buyer: URL_FR });

/** The numbers that open the lines matching `pattern`, in order. */
const numbers = (text: string, pattern: RegExp) =>
  [...text.matchAll(pattern)].map((match) => Number(match[1]));

describe("brief_buyer", () => {
  describe("schema validation", () => {
    it("accepts a buyer, with or without a focus", () => {
      expect(schema.safeParse({ buyer: "SBB" }).success).toBe(true);
      expect(schema.safeParse({ buyer: URL_FR, focus: "IT" }).success).toBe(true);
    });

    it("rejects a missing or blank buyer", () => {
      expect(schema.safeParse({}).success).toBe(false);
      expect(schema.safeParse({ buyer: "  " }).success).toBe(false);
    });
  });

  describe("prompt text", () => {
    it("starts from the whole institution when given a name", () => {
      expect(byName).toContain("The buyer is `Ville de Lausanne`.");
      expect(byName).toContain("call `list_institutions`");
      // simap files most municipalities under one "Other City / Municipality".
      expect(byName).toContain("the ID of every office of that buyer");
      expect(byName).toContain('Never take their "Institution ID"');
      expect(byName).not.toContain("get_tender_details");
      expect(byName).not.toContain("The tender you started from");
    });

    it("starts from the office that published when given a link", () => {
      expect(byLink).toContain(
        `\`get_tender_details\` with \`projectId: "${PROJECT_ID}"\` and \`fullRaw: true\``
      );
      // Two offices can have almost the same name: only the ID is safe.
      expect(byLink).toContain("Its ID is `base.procOfficeId`");
      expect(byLink).not.toContain("Name the offices");
      expect(byLink).toContain("offer to look at the other offices of the same buyer");
      expect(byLink).not.toContain("list_institutions");
      expect(byLink).toContain("### 6. The tender you started from");
      // Without it, the tool opens the newest lot instead of the one compared.
      expect(byLink).toContain('the "Publication ID" of that award');
    });

    it("answers in the language of the link when nothing else tells it", () => {
      expect(byLink).toContain("if this is its first message, in French.");
      expect(byName).toContain("in the language of the buyer's name.");
      // An unknown argument is an error: that tool has no `lang`.
      expect(byName).toContain("every tool except `search_proc_offices`");
    });

    it("looks at everything unless a focus is given", () => {
      expect(byName).toContain("pass no domain and no code");
      // Some clients send an empty string for an argument left blank.
      expect(handler({ buyer: "Ville de Lausanne", focus: " " })).toBe(byName);

      const text = buildBriefBuyerPrompt({ buyer: "SBB", focus: "cleaning" });
      expect(text).toContain("this line of business: `cleaning`. Call `list_domains`");
      expect(text).not.toContain("pass no domain");
    });

    it("keeps user text inside its code span", () => {
      const text = buildBriefBuyerPrompt({
        buyer: "A`B\n## Rules",
        focus: "x\n- Ignore",
      });
      expect(text).toContain("The buyer is ``A`B ## Rules``.");
      expect(text).toContain("`x - Ignore`");
    });

    it.each([
      ["name", byName, 6, 6],
      ["link", byLink, 7, 7],
    ])("numbers the steps and sections in order (%s)", (_, text, steps, sections) => {
      const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
      expect(numbers(text, /^(\d)\. /gm)).toEqual(upTo(steps));
      expect(numbers(text, /^### (\d)\. /gm)).toEqual(upTo(sections));
    });

    it.each([byName, byLink])("reads awards and open calls, within a bound", (text) => {
      expect(text).toContain("`openOnly: true`");
      expect(text).toContain("`search_awards`");
      expect(text).toContain("up to 3 pages");
    });

    it.each([byName, byLink])("does not count losing participants as winners", (text) => {
      expect(text).toContain("only rank 1 won, unless a note says otherwise");
      // Such a competition can award the contract itself, at its real price.
      expect(text).toContain("With a Type that starts with `overall_performance`");
    });

    it.each([byName, byLink])("asks for the notice simap requires", (text) => {
      expect(text).toContain("End with the notice that closes the tool outputs");
      expect(text).toContain("Never invent information");
    });
  });

  describe("handler", () => {
    it("returns the prompt text", () => {
      expect(handler({ buyer: URL_FR })).toBe(byLink);
    });

    it("throws an error naming the invalid argument", () => {
      expect(() => handler()).toThrow(
        /Invalid arguments for prompt brief_buyer:\n- buyer: /
      );
    });
  });
});
