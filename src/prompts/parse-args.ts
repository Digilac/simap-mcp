/**
 * Validation shared by the prompts.
 */

import type { z } from "zod";

/**
 * Validates the arguments of a prompt. Prompts have no `isError` result, so
 * invalid arguments are thrown: the client gets a protocol error that names
 * each of them.
 */
export function parsePromptArgs<T extends z.ZodType>(
  prompt: string,
  schema: T,
  rawArgs: Record<string, string>
): z.infer<T> {
  const parsed = schema.safeParse(rawArgs);
  if (parsed.success) return parsed.data;

  const lines = parsed.error.issues.map((issue) => {
    const path = issue.path.length > 0 ? issue.path.map(String).join(".") : "(root)";
    return `- ${path}: ${issue.message}`;
  });
  throw new Error(`Invalid arguments for prompt ${prompt}:\n${lines.join("\n")}`);
}
