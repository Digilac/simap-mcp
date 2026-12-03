/**
 * Drives the real server through FastMCP's in-process client with a stubbed
 * `fetch`, so a tool test runs the registered handler, its argument
 * validation and its Markdown output exactly as a client would see them.
 *
 * Callers own the teardown: close the client, then `vi.unstubAllGlobals()`
 * and `vi.restoreAllMocks()` in `afterEach`.
 */

import { vi } from "vitest";
import { Client } from "@prefecthq/fastmcp-ts/client";

/** Base URL every simap request goes to. */
export const API = "https://www.simap.ch/api";

/** A `fetch` stub that records the URL of every request. */
export type FetchMock = ReturnType<typeof vi.fn<(url: string) => Promise<Response>>>;

/**
 * Builds a `Response` with a JSON body for `fetch` stubs.
 */
export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/**
 * Stubs `fetch`, silences stderr and connects a client to a new server.
 *
 * The module graph is reset first: the shared simap client caches reference
 * data (cantons, institutions, codes) for 24 hours, which would otherwise
 * leak one test's response into the next.
 */
export async function connectServer(): Promise<{ client: Client; fetchMock: FetchMock }> {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const fetchMock: FetchMock = vi.fn<(url: string) => Promise<Response>>();
  vi.stubGlobal("fetch", fetchMock);
  vi.resetModules();
  const { createServer } = await import("../../src/server.js");
  const client = await Client.connect(createServer());
  return { client, fetchMock };
}

/**
 * Calls a tool and returns the text of its single content block and whether
 * the result is flagged as an error.
 */
export async function callTool(
  client: Client,
  tool: string,
  args: Record<string, unknown> = {}
): Promise<{ text: string; isError: boolean }> {
  const result = await client.callToolRaw(tool, args);
  const [block] = result.content;
  if (block?.type !== "text") throw new Error("expected a text content block");
  return { text: block.text, isError: result.isError === true };
}

/** The URLs `fetch` was called with, in order. */
export function requestedUrls(fetchMock: FetchMock): string[] {
  return fetchMock.mock.calls.map(([url]) => String(url));
}
