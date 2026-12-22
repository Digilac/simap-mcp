/**
 * Reads the details of several search results.
 *
 * simap's search says neither who won an award nor when a call closes: that
 * takes one request per publication.
 */

import { z } from "zod";
import { simap } from "../api/client.js";
import { ENDPOINTS } from "../api/endpoints.js";
import type { PublicationDetails } from "../types/api.js";
import { PublicationDetailsSchema } from "../types/schemas.js";

/** Requests in flight at once, so that one tool call is not a burst on simap. */
const CONCURRENT_READS = 5;

/**
 * MCP clients commonly give up on a call after 60 seconds, and would then lose
 * the search results too. Reads stop after 30 seconds, or 50 seconds into the
 * call when the search itself had to wait for the rate limiter.
 */
const READ_BUDGET_MS = 30_000;
const CALL_BUDGET_MS = 50_000;

export interface PublicationRef {
  projectId: string;
  publicationId: string;
}

/** Both IDs come from simap's answer and go into a URL path. */
const publicationRefSchema = z.object({
  projectId: z.string().uuid(),
  publicationId: z.string().uuid(),
});

async function readPublication(ref: PublicationRef): Promise<PublicationDetails> {
  if (!publicationRefSchema.safeParse(ref).success) {
    throw new Error("simap returned a project or publication ID that is not a UUID");
  }
  return simap.get<PublicationDetails>(
    ENDPOINTS.PUBLICATION_DETAILS(ref.projectId, ref.publicationId),
    { schema: PublicationDetailsSchema }
  );
}

/**
 * Returns the details of each publication, in the order given. One that cannot
 * be read, or not in time, is logged and comes back undefined: the search
 * result it belongs to, and the token of the next page, are still worth
 * showing. `callStartedAt` is when the tool was called, before its search.
 */
export async function readPublications(
  refs: PublicationRef[],
  toolName: string,
  callStartedAt: number
): Promise<(PublicationDetails | undefined)[]> {
  const results: (PublicationDetails | undefined)[] = refs.map(() => undefined);
  let next = 0;
  const callTimeLeft = callStartedAt + CALL_BUDGET_MS - Date.now();
  const budget = Math.min(READ_BUDGET_MS, callTimeLeft);
  let timeIsUp = budget <= 0;

  async function readNext(): Promise<void> {
    while (!timeIsUp && next < refs.length) {
      const index = next++;
      try {
        results[index] = await readPublication(refs[index]);
      } catch (error) {
        console.error(`${toolName}: could not read a publication:`, error);
      }
    }
  }

  let timer: NodeJS.Timeout | undefined;
  await Promise.race([
    Promise.all(Array.from({ length: CONCURRENT_READS }, readNext)),
    new Promise<void>((resolve) => {
      timer = setTimeout(() => {
        timeIsUp = true;
        console.error(`${toolName}: stopped reading publications, out of time`);
        resolve();
      }, budget);
    }),
  ]);
  clearTimeout(timer);
  // A copy: a read still in flight must not change what was returned.
  return [...results];
}
