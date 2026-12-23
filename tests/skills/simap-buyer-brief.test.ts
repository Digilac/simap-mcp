/**
 * Tests for the simap-buyer-brief Skill.
 */

import { describe, it, expect } from "vitest";
import {
  SIMAP_BUYER_BRIEF_SKILL_DESCRIPTION,
  SIMAP_BUYER_BRIEF_SKILL_NAME,
  buildSimapBuyerBriefInstructions,
  createSimapBuyerBriefSkill,
} from "../../src/skills/simap-buyer-brief.js";
import { buildBriefBuyerPrompt } from "../../src/prompts/brief-buyer.js";

const PROJECT_ID = "bc4a52ee-2a33-40fb-912f-d4863b9285bf";

const body = buildSimapBuyerBriefInstructions();
const byName = buildBriefBuyerPrompt({ buyer: "SBB", focus: "IT" });
const byLink = buildBriefBuyerPrompt({
  buyer: `https://www.simap.ch/fr/project-detail/${PROJECT_ID}`,
});

/** The text from `start` to the end of its line. */
const lineFrom = (text: string, start: string) => {
  const index = text.indexOf(start);
  expect(index, start).toBeGreaterThan(-1);
  return text.slice(index).split("\n")[0];
};

describe("simap-buyer-brief skill", () => {
  it("has a valid name and a description within the limits", () => {
    expect(SIMAP_BUYER_BRIEF_SKILL_NAME).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(SIMAP_BUYER_BRIEF_SKILL_NAME.length).toBeLessThanOrEqual(64);
    expect(SIMAP_BUYER_BRIEF_SKILL_DESCRIPTION.length).toBeLessThanOrEqual(1024);
  });

  it("follows the rules of the brief_buyer prompt", () => {
    const rules = byName.slice(byName.indexOf("## Rules"));
    expect(rules.split("\n").length).toBeGreaterThan(10);
    expect(body.endsWith(`${rules}\n`)).toBe(true);
  });

  it.each([
    ["name", byName, "For a whole city, canton or organization"],
    ["link", byLink, "Its ID is `base.procOfficeId`"],
    ["line of business", byName, "Call `list_domains`"],
    ["open calls", byName, "4. Call `search_tenders`"],
    ["awards", byName, "5. Call `search_awards`"],
    ["closest awards", byLink, "Pick up to three of these awards"],
  ])("takes the same step as the prompt: %s", (_, prompt, start) => {
    // The prompt can end a step with a sentence of its own.
    const step = lineFrom(prompt, start).replace(/ If several different buyers.*/, "");
    expect(body).toContain(step);
  });

  it("asks for the sections of a link, the longest briefing", () => {
    const headings = (text: string) => text.match(/^### .+$/gm);
    expect(headings(body)).toEqual(headings(byLink));
    // These two depend on where the briefing starts, which a Skill cannot know.
    expect(body).toContain("When it covers several offices, name those");
    expect(body).toContain("Leave this section out, and renumber the next one, when");
    expect(byLink).not.toContain("Leave this section out");
  });

  it("speaks to an agent, not for the user of the prompt", () => {
    expect(body).not.toMatch(/\b(I|me|my)\b|this prompt|`focus`/);
  });

  it("builds a SKILL.md with the name, description and instructions", async () => {
    const skill = await createSimapBuyerBriefSkill();
    expect(skill.description).toBe(SIMAP_BUYER_BRIEF_SKILL_DESCRIPTION);
    expect(Object.keys(skill.files)).toEqual(["SKILL.md"]);
    const text = new TextDecoder().decode(skill.files["SKILL.md"]);
    expect(text).toContain(`name: ${SIMAP_BUYER_BRIEF_SKILL_NAME}\n`);
    expect(text.endsWith(body)).toBe(true);
  });
});
