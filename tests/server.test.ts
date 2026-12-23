/**
 * End-to-end tests for the FastMCP server surface, driven through FastMCP's
 * in-process client (no stdio, no network).
 *
 * These guard the MCP contract that clients see: the 16 tool names, the
 * advertised `inputSchema` (defaults must not be `required`), the shape of
 * validation errors (tool results the model can read, not protocol errors),
 * and the two Skills (MCP Skills extension).
 */

import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import { Client } from "@prefecthq/fastmcp-ts/client";
import { FastMCP } from "@prefecthq/fastmcp-ts/server";
import { createServer, startServer } from "../src/server.js";
import { buildSimapBuyerBriefInstructions } from "../src/skills/simap-buyer-brief.js";
import { buildSimapWorkflowInstructions } from "../src/skills/simap-workflow.js";

const SKILLS_EXTENSION = "io.modelcontextprotocol/skills";

const SKILLS = [
  { name: "simap-workflow", body: buildSimapWorkflowInstructions() },
  { name: "simap-buyer-brief", body: buildSimapBuyerBriefInstructions() },
];
const skillUri = (name: string) => `skill://${name}/SKILL.md`;

const EXPECTED_TOOLS = [
  "search_tenders",
  "search_awards",
  "list_domains",
  "get_tender_details",
  "search_cpv_codes",
  "list_cantons",
  "search_bkp_codes",
  "search_npk_codes",
  "search_oag_codes",
  "browse_cpv_tree",
  "browse_bkp_tree",
  "browse_npk_tree",
  "browse_oag_tree",
  "list_institutions",
  "get_publication_history",
  "search_proc_offices",
].sort();

type JsonSchema = { required?: string[]; properties?: Record<string, unknown> };

describe("simap MCP server (FastMCP)", () => {
  let client: Client;

  beforeAll(async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    client = await Client.connect(createServer());
  });

  afterAll(async () => {
    await client.close();
    vi.restoreAllMocks();
  });

  it("exposes exactly the 16 documented tools", async () => {
    const tools = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(EXPECTED_TOOLS);
  });

  it("never advertises defaulted fields (lang, fullRaw, limit) as required", async () => {
    const tools = await client.listTools();
    for (const tool of tools) {
      const schema = tool.inputSchema as JsonSchema;
      const required = schema.required ?? [];
      expect(required, tool.name).not.toContain("lang");
      expect(required, tool.name).not.toContain("fullRaw");
      expect(required, tool.name).not.toContain("limit");
    }
  });

  it("advertises every tool as read-only with a human-readable title", async () => {
    const tools = await client.listTools();
    for (const tool of tools) {
      expect(tool.title, tool.name).toMatch(/^[A-Z][A-Za-z ]+$/);
      expect(tool.annotations, tool.name).toEqual({
        title: tool.title,
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      });
    }
  });

  it("advertises the expected required fields per tool", async () => {
    const tools = await client.listTools();
    const required = Object.fromEntries(
      tools.map((t) => [t.name, ((t.inputSchema as JsonSchema).required ?? []).sort()])
    );
    expect(required).toMatchObject({
      search_tenders: [],
      search_awards: [],
      list_domains: [],
      get_tender_details: ["projectId"],
      search_cpv_codes: ["query"],
      search_bkp_codes: ["query"],
      search_npk_codes: ["query"],
      search_oag_codes: ["query"],
      list_cantons: [],
      browse_cpv_tree: [],
      list_institutions: [],
      get_publication_history: ["publicationId"],
      search_proc_offices: [],
    });
  });

  it("keeps field descriptions and defaults in the advertised schema", async () => {
    const tools = await client.listTools();
    const details = tools.find((t) => t.name === "get_tender_details");
    const props = (details?.inputSchema as JsonSchema).properties as Record<
      string,
      Record<string, unknown>
    >;
    expect(props.projectId).toMatchObject({
      format: "uuid",
      description: "Project ID (UUID)",
    });
    expect(props.lang).toMatchObject({ default: "en", enum: ["de", "fr", "it", "en"] });
    expect(props.fullRaw).toMatchObject({ type: "boolean", default: false });
  });

  it("returns invalid arguments as an isError tool result that names the fields", async () => {
    const result = await client.callToolRaw("get_tender_details", {
      projectId: "not-a-uuid",
      publicationId: "nope",
    });
    expect(result.isError).toBe(true);
    const text = (result.content[0] as { text: string }).text;
    expect(text).toContain("Invalid arguments for tool get_tender_details");
    expect(text).toMatch(/^- projectId: /m);
    expect(text).toMatch(/^- publicationId: /m);
  });

  it("reports missing required arguments by name", async () => {
    const result = await client.callToolRaw("search_cpv_codes", {});
    expect(result.isError).toBe(true);
    const text = (result.content[0] as { text: string }).text;
    expect(text).toMatch(/^- query: /m);
  });

  it("returns application-level validation as an isError tool result", async () => {
    const result = await client.callToolRaw("search_proc_offices", {});
    expect(result.isError).toBe(true);
    expect((result.content[0] as { text: string }).text).toContain(
      "Please provide at least one parameter"
    );
  });

  it("exposes the prompts with their arguments", async () => {
    const prompts = await client.listPrompts();
    expect(prompts.map((p) => p.name)).toEqual(["analyze_tender", "brief_buyer"]);
    expect(prompts[0].arguments).toEqual([
      expect.objectContaining({ name: "url", required: true }),
    ]);
    expect(prompts[1].arguments).toEqual([
      expect.objectContaining({ name: "buyer", required: true }),
      expect.objectContaining({ name: "focus", required: false }),
    ]);
  });

  it("renders analyze_tender from a simap.ch link as a single user message", async () => {
    const result = await client.getPrompt("analyze_tender", {
      url: "https://www.simap.ch/fr/project-detail/11111111-1111-4111-8111-111111111111",
    });
    expect(result.messages).toHaveLength(1);
    expect(result.messages[0].role).toBe("user");
    const text = (result.messages[0].content as { text: string }).text;
    expect(text).toContain('projectId: "11111111-1111-4111-8111-111111111111"');
    expect(text).toContain('lang: "fr"');
  });

  it("renders brief_buyer from a name", async () => {
    const result = await client.getPrompt("brief_buyer", { buyer: "Ville de Nyon" });
    const text = (result.messages[0].content as { text: string }).text;
    expect(text).toContain("The buyer is `Ville de Nyon`.");
    await expect(client.getPrompt("brief_buyer", {})).rejects.toThrow(/buyer/);
  });

  it("rejects analyze_tender calls without a url", async () => {
    await expect(client.getPrompt("analyze_tender", {})).rejects.toThrow(/url/);
  });

  it("advertises the Skills extension", () => {
    expect(client.getServerCapabilities()?.extensions).toHaveProperty([SKILLS_EXTENSION]);
  });

  it.each(SKILLS)(
    "still exposes $name as a plain resource to clients without the extension",
    async ({ name, body }) => {
      const resources = await client.listResources();
      expect(resources.map((r) => r.uri)).toEqual(
        expect.arrayContaining([skillUri(name), `skill://${name}/_manifest`])
      );
      const contents = await client.readResource(skillUri(name));
      const text = (contents[0] as { text: string }).text;
      expect(text).toContain(`name: ${name}\n`);
      expect(text.endsWith(body)).toBe(true);
    }
  );
});

describe("simap MCP server Skills (modern connection)", () => {
  let client: Client;

  beforeAll(async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    client = await Client.connect(createServer(), {
      versionNegotiation: { mode: { pin: "2026-07-28" } },
      capabilities: { extensions: { [SKILLS_EXTENSION]: {} } },
    });
  });

  afterAll(async () => {
    await client.close();
    vi.restoreAllMocks();
  });

  it("lists exactly the two Skills", async () => {
    expect(client.supportsSkills()).toBe(true);
    const skills = await client.listSkills();
    expect(skills.map((s) => [s.uri, s.frontmatter.name]).sort()).toEqual(
      SKILLS.map(({ name }) => [skillUri(name), name]).sort()
    );
    for (const skill of skills) {
      expect(skill.frontmatter.description).toMatch(/simap\.ch/);
    }
  });

  it.each(SKILLS)(
    "serves a verified SKILL.md for $name whose body is the shared instructions",
    async ({ name, body }) => {
      const { files } = await client.readSkill(skillUri(name));
      expect(files).toHaveLength(1);
      expect(files[0]).toMatchObject({ uri: skillUri(name), verified: true });
      expect(files[0].body).toBe(body);
    }
  );

  /** The tool names a Skill mentions, sorted. */
  const toolsNamedIn = (body: string) =>
    [
      ...new Set(
        [...body.matchAll(/`([a-z]+(?:_[a-z]+)+)`/g)]
          .map((m) => m[1])
          .filter((name) => /^(search|get|list|browse)_/.test(name))
      ),
    ].sort();

  it("names every tool in simap-workflow, and only tools that exist", async () => {
    const tools = (await client.listTools()).map((t) => t.name).sort();
    const body = buildSimapWorkflowInstructions();
    expect(toolsNamedIn(body)).toEqual(tools);
    expect(body).toContain("`analyze_tender`");
    expect(body).toContain("`simap-buyer-brief`");
  });

  it("names only tools that exist in simap-buyer-brief", async () => {
    const tools = (await client.listTools()).map((t) => t.name);
    const named = toolsNamedIn(buildSimapBuyerBriefInstructions());
    expect(named).toContain("search_awards");
    expect(tools).toEqual(expect.arrayContaining(named));
  });
});

describe("startServer", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  /** Value of MCP_TRANSPORT when FastMCP's `run()` was called, which is when FastMCP reads it. */
  let transportAtRun: string | undefined;

  /** Stubs FastMCP's `run()` so no stdio transport is started. */
  function stubRun() {
    transportAtRun = "<run() not called>";
    return vi.spyOn(FastMCP.prototype, "run").mockImplementation(async () => {
      transportAtRun = process.env.MCP_TRANSPORT;
    });
  }

  it("runs the server over stdio", async () => {
    const run = stubRun();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("MCP_TRANSPORT", undefined);

    await startServer();

    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith({ transport: "stdio" });
    expect(log).not.toHaveBeenCalled();
    expect(transportAtRun).toBeUndefined();
  });

  it.each(["httpStream", "sse", "http"])(
    "neutralises MCP_TRANSPORT=%s so FastMCP cannot start an HTTP listener",
    async (transport) => {
      const run = stubRun();
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      vi.stubEnv("MCP_TRANSPORT", transport);

      await startServer();

      expect(log).toHaveBeenCalledWith(
        `Ignoring MCP_TRANSPORT=${transport}: simap MCP only supports stdio.`
      );
      // FastMCP reads the variable when run() starts: it must be reset by then.
      expect(transportAtRun).toBe("stdio");
      expect(run).toHaveBeenCalledWith({ transport: "stdio" });
    }
  );

  it("accepts MCP_TRANSPORT=stdio silently", async () => {
    const run = stubRun();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("MCP_TRANSPORT", "stdio");

    await startServer();

    expect(log).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledWith({ transport: "stdio" });
  });

  it("rejects when the server fails to start", async () => {
    vi.spyOn(FastMCP.prototype, "run").mockRejectedValue(new Error("stdin closed"));
    vi.stubEnv("MCP_TRANSPORT", undefined);

    await expect(startServer()).rejects.toThrow("stdin closed");
  });
});
