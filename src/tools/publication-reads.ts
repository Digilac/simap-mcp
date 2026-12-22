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
 * be read is logged and comes back undefined, so that it does not hide the
 * others. When none can be read, throws the first error.
 */
export async function readPublications(
  refs: PublicationRef[],
  toolName: string
): Promise<(PublicationDetails | undefined)[]> {
  const results: (PublicationDetails | undefined)[] = refs.map(() => undefined);
  const errors: unknown[] = [];
  let next = 0;

  async function readNext(): Promise<void> {
    while (next < refs.length) {
      const index = next++;
      try {
        results[index] = await readPublication(refs[index]);
      } catch (error) {
        console.error(`${toolName}: could not read a publication:`, error);
        errors.push(error);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENT_READS }, readNext));
  if (refs.length > 0 && errors.length === refs.length) throw errors[0];
  return results;
}
