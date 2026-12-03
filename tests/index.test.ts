/**
 * Tests for the executable entry point (`src/index.ts`): it starts the
 * server, and exits with status 1 when startup fails.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { startServer } = vi.hoisted(() => ({
  startServer: vi.fn<() => Promise<void>>(),
}));

vi.mock("../src/server.js", () => ({ startServer }));

/** Imports the entry point afresh and lets its startup promise settle. */
async function runEntryPoint(): Promise<void> {
  vi.resetModules();
  await import("../src/index.js");
  await new Promise((resolve) => setImmediate(resolve));
}

describe("entry point", () => {
  let exit: ReturnType<typeof vi.spyOn>;
  let log: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    startServer.mockReset();
    exit = vi.spyOn(process, "exit").mockImplementation(() => undefined as never);
    log = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("starts the server and stays up", async () => {
    startServer.mockResolvedValue(undefined);

    await runEntryPoint();

    expect(startServer).toHaveBeenCalledTimes(1);
    expect(exit).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });

  it("logs the error to stderr and exits with status 1 when startup fails", async () => {
    const error = new Error("cannot open stdio");
    startServer.mockRejectedValue(error);

    await runEntryPoint();

    expect(log).toHaveBeenCalledWith("Fatal error:", error);
    expect(exit).toHaveBeenCalledWith(1);
    // The diagnostic must be written before the process exits.
    expect(log.mock.invocationCallOrder[0]).toBeLessThan(
      exit.mock.invocationCallOrder[0]
    );
  });
});
