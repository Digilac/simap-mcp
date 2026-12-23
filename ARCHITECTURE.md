# simap MCP Server - Architecture

How the server is built. For what each tool accepts, see the [tools reference](./docs/tools.md).

## Overview

```
Claude / AI Assistant (MCP Client)
        │ stdio (JSON-RPC)
        ▼
simap-mcp Server (FastMCP)
  ├── tools/               → 16 tools exposed to the client
  ├── prompts/             → 2 prompt templates (analyze_tender, brief_buyer)
  ├── skills/              → 2 Skills (simap-workflow, simap-buyer-brief, MCP Skills extension)
  ├── api/client.ts        → centralized HTTP client
  ├── api/rate-limiter.ts  → sliding-window rate limiter (FIFO)
  ├── api/response-cache.ts → in-memory TTL cache for reference data
  └── utils/               → translation, formatting, error mapping
        │ HTTPS
        ▼
simap.ch API (https://www.simap.ch/api-doc/)
```

## File Structure

```
src/
├── index.ts                      # Entry point (starts server)
├── server.ts                     # MCP server creation & tool registration
│
├── api/
│   ├── index.ts                  # Re-exports
│   ├── client.ts                 # SimapClient + exported buildUrl()
│   ├── endpoints.ts              # API endpoint constants
│   ├── rate-limiter.ts           # SlidingWindowRateLimiter (FIFO)
│   └── response-cache.ts         # ResponseCache (TTL + LRU, in-flight dedupe)
│
├── tools/
│   ├── index.ts                  # registerTools() — registers all tools
│   ├── search-tenders.ts         # search_tenders
│   ├── search-tenders-params.ts  # SEARCH_TENDERS_PARAM_MAP + buildTenderSearchQuery()
│   ├── search-awards.ts          # search_awards
│   ├── list-domains.ts           # list_domains
│   ├── domains.ts                # DOMAINS: lines of business and their CPV/BKP codes
│   ├── search-filters.ts         # Input fields shared by search_tenders and search_awards
│   ├── publication-reads.ts      # readPublications(): details of several search results
│   ├── get-tender-details.ts     # get_tender_details
│   │
│   ├── codes/                    # Nomenclature tools
│   │   ├── index.ts
│   │   ├── code-tool-factory.ts  # Shared search_*_codes / browse_*_tree logic
│   │   ├── list-cantons.ts
│   │   ├── search-cpv-codes.ts
│   │   ├── search-bkp-codes.ts
│   │   ├── search-npk-codes.ts
│   │   ├── search-oag-codes.ts
│   │   ├── browse-cpv-tree.ts
│   │   ├── browse-bkp-tree.ts
│   │   ├── browse-npk-tree.ts
│   │   └── browse-oag-tree.ts
│   │
│   └── organizations/
│       ├── index.ts
│       ├── list-institutions.ts
│       ├── search-proc-offices.ts
│       └── get-publication-history.ts
│
├── prompts/
│   ├── index.ts                  # registerPrompts() — registers all prompts
│   ├── analyze-tender.ts         # analyze_tender (+ shared TENDER_ANALYSIS_SECTIONS / _RULES)
│   ├── brief-buyer.ts            # brief_buyer
│   └── parse-args.ts             # parsePromptArgs: validation errors that name each argument
│
├── skills/
│   ├── index.ts                  # registerSkills() — publishes the Skill catalog
│   ├── simap-buyer-brief.ts      # simap-buyer-brief Skill (SKILL.md built in code)
│   └── simap-workflow.ts         # simap-workflow Skill (SKILL.md built in code)
│
├── types/
│   ├── index.ts                  # Re-exports
│   ├── api.ts                    # API response types (SimapApiError, ProjectSearchEntry, etc.)
│   ├── common.ts                 # Translation, Language, Pagination
│   ├── schemas.ts                # Shared Zod primitives & response schemas
│   └── tools.ts                  # Parameter enums (ProjectSubType, ProcessType, PubTypeFilter)
│
└── utils/
    ├── index.ts                  # Re-exports
    ├── dates.ts                  # zurichDate(), timeLeft() — Swiss time, whatever the machine's
    ├── errors.ts                 # toToolErrorResult(), toolErrorResult()
    ├── register-tool.ts          # registerTool() — FastMCP wrapper (input-mode JSON Schema, validation errors)
    ├── translation.ts            # getTranslation() with fallback chain
    ├── official-notice.ts        # withOfficialNotice() — notice required by simap's API terms
    ├── version.ts                # VERSION, read from package.json
    └── formatting.ts             # Markdown formatting (formatProject, formatCodes, etc.)
```

## Key Patterns

### Tool Registration

The server is built on [FastMCP for TypeScript](https://github.com/PrefectHQ/fastmcp-ts) (`@prefecthq/fastmcp-ts`), which wraps the official MCP SDK and owns transport + protocol wiring. Each tool file exports a `register*` function that takes a `FastMCP` instance and registers the tool through the shared `registerTool()` helper (`src/utils/register-tool.ts`), passing the tool's `z.object(...)` schema as `input`. The schema is also exported so tests can import the source of truth instead of redefining it.

```typescript
export const searchTendersInputSchema = z.object({/* fields */});

export function registerSearchTenders(server: FastMCP): void {
  registerTool(
    server,
    {
      name: "search_tenders",
      title: "Search Tenders",
      description: "Description",
      input: searchTendersInputSchema,
    },
    handler
  );
}
```

`registerTool()` exists because FastMCP's built-in handling of the Zod `input` differs from the raw SDK in two ways that hurt the client-facing contract, and because every tool needs the same annotations. It owns three steps:

- **Advertised `inputSchema`** — FastMCP calls `z.toJSONSchema()` in _output_ mode, which lists fields with `.default()` (e.g. `lang`) under `required`. The helper generates the schema in _input_ mode (`{ io: "input" }`) so defaults stay optional.
- **Validation errors** — FastMCP rejects invalid arguments with a JSON-RPC `-32602` protocol error whose message drops the field paths. The helper runs `schema.safeParse()` itself and returns an `isError: true` tool result listing every issue with its path (`- projectId: Invalid UUID`), which the model can read and act on. An unknown argument is an issue too (the advertised schema says `additionalProperties: false`): a mistyped filter would otherwise be dropped, and the tool would answer a different question.
- **Tool annotations** — every definition carries a human-readable `title` (e.g. `"Search Tenders"`). The helper advertises it as the tool `title` and attaches `READ_ONLY_TOOL_ANNOTATIONS` (`readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: true`), since every simap tool only reads public data. Clients use these hints for display and to skip confirmation prompts on read-only calls.

Tools are grouped by domain (`codes/`, `organizations/`) with an `index.ts` that registers the group. The eight nomenclature tools (`search_*_codes` and `browse_*_tree` for CPV, BKP, NPK and OAG) share one implementation: `src/tools/codes/code-tool-factory.ts` holds the logic, and each tool file only passes its endpoint and wording to `defineSearchCodesTool()` or `defineBrowseTreeTool()` and re-exports the schema and `register*` function. Handlers return the Markdown text directly — FastMCP converts it into a text content block — or a `ToolResult` for error results (`toolErrorResult(text)` / `toToolErrorResult(error, ctx)`). Never `throw` from a handler to signal a user-facing error.

`tests/server.test.ts` drives the real server through FastMCP's in-process `Client` and pins the 16 tool names, their titles and read-only annotations, the `required` lists, the validation-error shape, the prompt list, and the published Skills (over both a legacy and a modern 2026-07-28 connection).

### Prompt Registration

Prompts are user-selected message templates (exposed as slash commands in Claude Code, and in the attachment menu in Claude Desktop). Each prompt file exports an args schema, a pure `build*Prompt()` function and a `register*` function that calls `server.prompt()` directly; `src/prompts/index.ts` registers them all.

Prompts only produce instructions — the model then calls the existing tools (e.g. `analyze_tender` drives `get_tender_details` and `get_publication_history`), so no API logic lives in `prompts/`. MCP prompt arguments are always strings and prompts have no `isError` result: the handler validates them with Zod and throws an error naming each invalid argument, which reaches the client as a protocol error.

For `analyze_tender`, `parseTenderReference()` extracts the project ID and the language (`/fr/`, `/de/`…, default `en`) from the simap.ch link, so users never handle UUIDs. When the input contains no project ID, the prompt asks the model to find the project with `search_tenders` first. The model calls `get_tender_details` without `publicationId`, so it reads the latest publication.

`brief_buyer` drives `list_institutions` or `search_proc_offices`, then `search_tenders` with `openOnly` and `search_awards`. It reuses `parseTenderReference()`: a name leads to a whole institution or, when the buyer has none of its own, to all its offices (never to their institution, which most municipalities share), and a link to the office that published the tender, by the `procOfficeId` of the raw response because office names are not unique. It caps the awards at 3 pages, because each award takes one of the 60 requests per minute.

### Skill Registration

Skills are published through the [MCP Skills extension](https://github.com/modelcontextprotocol/ext-skills) (`io.modelcontextprotocol/skills`) with FastMCP's `server.skills()`. `src/skills/index.ts` passes a loader that builds the catalog with `Skill.create()` on the first request and reuses it, since the content is static and `Skill.create()` is async.

Each Skill builds its `SKILL.md` in code, not from a file on disk, from the text of a prompt. In `simap-workflow`, the analysis part interpolates `TENDER_ANALYSIS_SECTIONS` and `TENDER_ANALYSIS_RULES` from `src/prompts/analyze-tender.ts`, so the Skill and the `analyze_tender` prompt cannot drift apart. `simap-buyer-brief` shares the steps, sections and rules of `brief_buyer` the same way (`BUYER_BRIEFING_STEPS`, `buildBriefingSections()` and `BUYER_BRIEFING_RULES` in `src/prompts/brief-buyer.ts`); a Skill takes no arguments, so its text covers a name and a tender, with or without a line of business. Like prompts, Skills only document the existing tools and add no API logic.

Keep `: ` out of a Skill's description. FastMCP rejects a long description that YAML has to quote, and one rejected Skill takes the whole catalog down with it.

What clients see:

- **Modern connections (2026-07-28) that opt into the extension** list them with `skills/list` and read them with `skills/get` / `resources/read`, each file verified against its SHA-256 digest.
- **Every other connection** still sees the server advertise the extension, and `resources/list` returns the `SKILL.md` of each Skill (plus its `_manifest`) as plain resources that any client can read.

`tests/skills/` checks the frontmatter limits and that each body embeds the text of its prompt verbatim; `tests/server.test.ts` checks discovery, the verified read, that `simap-workflow` names every tool, and that both name only tools that exist.

### API Client

`SimapClient` is a singleton (`simap`) that handles URL building, query parameters, timeouts, and error handling. All tools use it instead of calling `fetch` directly.

The client composes a `SlidingWindowRateLimiter` (default: 60 req/min, FIFO-ordered, single outstanding timer). `buildUrl` is exported as a standalone function so it can be unit-tested without instantiating a client. It refuses an endpoint that the URL parser would rewrite (dot segments such as `..`, a `?` or a `#`), so a request can only go to the path written in `ENDPOINTS`.

Every request carries `USER_AGENT` (`simap-mcp/<version>` and the repository URL), so simap can tell this client apart and reach its maintainers. It holds nothing about the user.

Transient failures are retried (default: 2 retries, exponential backoff from 500 ms with equal jitter, each delay capped at 5 s). Retried: HTTP 408 / 429 / 5xx and network errors, raised by `fetch` itself or while the body is being read; a `Retry-After` header overrides the computed delay (still capped). Not retried: other 4xx, schema-validation failures, and the client's own timeout, so a hung upstream can't stall a tool call for several timeout periods. Every attempt goes through the rate limiter and is logged to stderr. Only GET is issued, so replays are safe. The final error is the original one (`SimapApiError` or the `fetch` error), so `toToolErrorResult()` mapping is unchanged.

Caching is opt-in per call: passing `cacheTtlMs` stores the validated response in a `ResponseCache`, keyed by the full URL. The reference-data tools (`list_cantons`, `list_institutions`, `search_*_codes`, `browse_*_tree`) pass `REFERENCE_DATA_TTL_MS` (24 h); tender and organization lookups stay live. The cache wraps the retry loop: a hit skips the rate limiter, the network and any retries, and only the final successful result is stored. A hit is logged as `GET <endpoint> (cache hit)`. Concurrent calls for the same URL share one request, errors and schema failures are never cached, and the cache is capped at 500 entries (least recently used evicted first). The cache lives in process memory only and is lost on restart.

### Translation

`getTranslation(t, lang)` extracts text with fallback: requested lang -> de -> fr -> en -> it.

### Official Notice

simap's API terms require a fixed notice next to its data. A tool that returns publications ends its output with `withOfficialNotice(markdown, lang)` (`src/utils/official-notice.ts`), which uses the wording simap publishes in each language. Reference data, empty results and errors do not carry it.

### Publication Details

`formatPublicationDetails()` (`src/utils/formatting.ts`) renders two kinds of fields. Those listed in `PublicationDetailsSchema` are validated. The others (buyer, scope, lots, criteria, submission, reasons for an abandonment…) pass through the schema untouched and are read as `unknown`: a field that simap drops or reshapes is left out instead of failing the tool. The live smoke test checks that the main ones still show. Their text goes through `plainText()`, which removes simap's HTML and, like `singleLine()`, keeps the text on one line.

`formatTimeLeft()` adds what simap does not give: the days left before each deadline. It is a separate section that says who calculated it, because simap's API terms ask to keep additions apart from the data. `get_tender_details` shows it only when the publication is still the latest one of the project or of a lot.

### Error Handling

Tool handlers convert caught errors through `toToolErrorResult()` (`src/utils/errors.ts`), which returns a FastMCP `ToolResult` (`isError: true`) with a user-facing message that distinguishes:

- `SimapApiError` with `statusCode === 404` → "not found" message
- `SimapApiError` 4xx (other than 404) → "simap rejected the request" (HTTP status included)
- `SimapApiError` 5xx → "simap is currently unavailable"
- `AbortError` / `fetch failed` / `terminated` / `ECONNREFUSED` / `ETIMEDOUT` → "Network or timeout error"
- Anything else → generic fallback

The original error is always logged to stderr first for operator debugging.

### Parameter Mapping (search_tenders)

The simap API uses different parameter names than the tool surface. The mapping and default-filter logic live in `src/tools/search-tenders-params.ts` (`SEARCH_TENDERS_PARAM_MAP` constant, `buildTenderSearchQuery()` function), not inline in the handler.

| User-facing             | simap API                | Transform         |
| ----------------------- | ------------------------ | ----------------- |
| `search`                | `search`                 | —                 |
| `publicationFrom`       | `newestPublicationFrom`  | —                 |
| `publicationUntil`      | `newestPublicationUntil` | —                 |
| `projectSubTypes`       | `projectSubTypes`        | skip empty array  |
| `cantons`               | `orderAddressCantons`    | skip empty array  |
| `processTypes`          | `processTypes`           | skip empty array  |
| `pubTypes`              | `newestPubTypes`         | skip empty array  |
| `domains`               | `cpvCodes`, `bkpCodes`   | replaced by codes |
| `cpvCodes`              | `cpvCodes`               | skip empty array  |
| `bkpCodes`              | `bkpCodes`               | skip empty array  |
| `issuedByOrganizations` | `issuedByOrganizations`  | skip empty array  |
| `lastItem`              | `lastItem`               | —                 |

If no filter is provided, `publicationFrom` defaults to today's date so the API call does not return the full dataset.

`search_awards` uses the same mapping, with `newestPubTypes` set to the award types.

`domains` has no simap counterpart: `domainCodes()` (`src/tools/domains.ts`) turns it into `cpvCodes` and `bkpCodes`, added to those the user gives. simap keeps a tender that has any of the codes, of either nomenclature, or a code below one of them. It ignores a code that does not exist, so the live tests check the whole table against the official nomenclatures.

### Reading Several Publications

simap's search says neither who won an award nor when a call closes. `search_awards` and `search_tenders` with `openOnly` therefore read the details of each result through `readPublications()` (`src/tools/publication-reads.ts`):

- Five requests at most run at once. `search_awards` reads at most 29 publications per call, so that two full calls fit in the 60 requests per minute of the rate limiter; `openOnly` reads one page of results, 20 on simap.
- Reading stops after 30 seconds, or 50 seconds into the call when the search itself had to wait for the rate limiter, because MCP clients commonly give up on a call after 60. What was not read in time is reported like a publication that cannot be read. Up to five requests already under way can still finish, unused.
- The IDs come from simap's answer, so they must be UUIDs before they go into a URL path.
- A publication that cannot be read is reported in its own entry. The call does not fail, even when none can be read: the search results and the token of the next page are still given.

`search_awards` can stop in the middle of a simap page. simap reads `lastItem` as "after this date and project number", so the tool builds the token of the last project it shows.

### Debug Logging

When `SIMAP_MCP_DEBUG=1` (or `true`), the HTTP client emits verbose stderr logs (full URL, response status, byte size, duration). Default is off — see [SECURITY.md](./SECURITY.md#debug-mode).

## API Endpoints

| Endpoint                                                    | Used by                                                              |
| ----------------------------------------------------------- | -------------------------------------------------------------------- |
| `/publications/v2/project/project-search`                   | `search_tenders`, `search_awards`                                    |
| `/publications/v2/project/{id}/project-header`              | `get_tender_details`                                                 |
| `/publications/v1/project/{id}/publication-details/{pubId}` | `get_tender_details`, `search_awards`, `search_tenders` (`openOnly`) |
| `/publications/v1/publication/{id}/past-publications`       | `get_publication_history`                                            |
| `/codes/v1/cpv/search`                                      | `search_cpv_codes`                                                   |
| `/codes/v1/cpv`                                             | `browse_cpv_tree`                                                    |
| `/codes/v1/bkp/search`                                      | `search_bkp_codes`                                                   |
| `/codes/v1/bkp`                                             | `browse_bkp_tree`                                                    |
| `/codes/v1/npk/search`                                      | `search_npk_codes`                                                   |
| `/codes/v1/npk`                                             | `browse_npk_tree`                                                    |
| `/codes/v1/oag/search`                                      | `search_oag_codes`                                                   |
| `/codes/v1/oag`                                             | `browse_oag_tree`                                                    |
| `/cantons/v1`                                               | `list_cantons`                                                       |
| `/institutions/v1/institutions`                             | `list_institutions`                                                  |
| `/procoffices/v1/po/public`                                 | `search_proc_offices`                                                |
