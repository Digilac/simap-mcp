# Contributing to simap MCP Server

Bug reports, ideas and pull requests are welcome.

## Reporting a bug or proposing a feature

- **Bug:** check the [open issues](../../issues), then open a **Bug report**. The form asks for what it needs: the tool and its arguments, the server version and your MCP client.
- **Feature:** open a **Feature request** that describes the use case, with the simap API endpoint if you know it.
- **Security problem:** do not open an issue. Use the private report described in [SECURITY.md](./SECURITY.md).

simap changes its API responses without notice. If a tool suddenly fails for you, run `npm run test:live` from a clone and add its output to the report: it calls every tool against the real API and names the one that fails. The same job runs every week in CI.

## Setup

You need Git and Node.js 22.22 or later. Fork the repository on GitHub, then:

```bash
git clone https://github.com/<your-username>/simap-mcp.git
cd simap-mcp
git remote add upstream https://github.com/Digilac/simap-mcp.git
npm install
npm run build
npm test
```

[AGENTS.md](./AGENTS.md#commands) lists the npm scripts.

## Making a change

1. **Pick an issue**, or open one, and comment on it to say that you are working on it.
2. **Create a branch** from an up-to-date `main`:

   ```bash
   git checkout main
   git pull upstream main
   git checkout -b fix/my-fix
   ```

3. **Write the code and its tests.** [ARCHITECTURE.md](./ARCHITECTURE.md) explains how the server is built, and the [code conventions](./AGENTS.md#code-conventions) cover naming, TypeScript and commit messages. Prettier handles formatting: run `npm run format`.
4. **Try it for real** (see below).
5. **Add a changeset** if users will notice the change: run `npx changeset`. The [changeset guide](./.changeset/README.md) explains the bump levels and the summary. Tests, CI and refactors don't need one.
6. **Run the checks** that CI runs:

   ```bash
   npm run lint
   npm run typecheck
   npm run format:check
   npm run build
   npm run test:coverage
   ```

7. **Push and open a pull request** to the `main` branch of `Digilac/simap-mcp`.

### Trying your change

The server speaks MCP over stdio, so running it alone in a terminal only waits for input. Use two terminals instead:

```bash
npm run dev       # terminal 1: recompiles dist/ on every save
npm run inspect   # terminal 2: MCP Inspector UI, always on the latest build
```

Without the UI, `npm run tools` prints every tool with its input schema, and `fastmcp call` runs one against the build:

```bash
npx fastmcp call --file dist/server.js:createServer search_cpv_codes query=software lang=fr
```

### The pull request

CI already checks that the code compiles, lints, is formatted and passes its tests, so the description is for what CI cannot see:

- **Description:** the problem first, then what the PR does about it.
- **Evidence:** the command you ran and what it printed. For a tool change, call the tool for real.
- **Risk:** who is affected if the change is wrong. [AGENTS.md](./AGENTS.md#risk) lists which paths are high risk.
- **Checklist:** tests, a changeset if the change is user-visible, documentation.

## Adding a new tool

1. **Add the endpoint** to `src/api/endpoints.ts` and the response schema to `src/types/schemas.ts`.
2. **Create the tool file** in `src/tools/`, in `organizations/` or `codes/` when it belongs there. A tool for another nomenclature only configures the shared `src/tools/codes/code-tool-factory.ts`. Any other tool follows this pattern:

   ```typescript
   import type { FastMCP } from "@prefecthq/fastmcp-ts/server";
   import { z } from "zod";
   import { simap } from "../../api/client.js";
   import { ENDPOINTS } from "../../api/endpoints.js";
   import { XxxResponseSchema } from "../../types/schemas.js";
   import { toToolErrorResult } from "../../utils/errors.js";
   import { registerTool } from "../../utils/register-tool.js";

   // Exported so that tests check the real schema.
   export const searchXxxInputSchema = z.object({
     query: z.string().min(1).max(500).describe("Parameter description"),
     lang: z.enum(["de", "fr", "it", "en"]).default("en").describe("Search language"),
   });
   export type SearchXxxInput = z.infer<typeof searchXxxInputSchema>;

   async function handler(params: SearchXxxInput) {
     try {
       const data = await simap.get(ENDPOINTS.XXX, {
         params: { query: params.query, language: params.lang },
         schema: XxxResponseSchema,
       });

       // Return Markdown text: FastMCP wraps it in a text content block.
       return `${data.items.length} result(s).`;
     } catch (error) {
       return toToolErrorResult(error, {
         toolName: "search_xxx",
         action: "searching xxx",
       });
     }
   }

   export function registerSearchXxx(server: FastMCP): void {
     registerTool(
       server,
       {
         name: "search_xxx",
         title: "Search Xxx",
         description: "Short description",
         input: searchXxxInputSchema,
       },
       handler
     );
   }
   ```

   Always use `registerTool()`, never `server.tool()`, and return errors instead of throwing them. [ARCHITECTURE.md](./ARCHITECTURE.md#tool-registration) explains why.

3. **Register it** in the `index.ts` of its folder.
4. **Write its tests** in `tests/tools/`: input schema, query parameters, formatted response. Add the tool to `tests/server.test.ts`, which pins the list of tools, and to the live tests in `tests/live/`.
5. **Document it** in [docs/tools.md](./docs/tools.md), the [README](./README.md#tools) and the `simap-workflow` Skill (`src/skills/simap-workflow.ts`), which must name every tool.
