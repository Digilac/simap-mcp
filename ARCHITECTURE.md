# simap MCP Server - Architecture

## Overview

```
Claude / AI Assistant (MCP Client)
        │ stdio (JSON-RPC)
        ▼
simap-mcp Server (FastMCP)
  ├── tools/               → 14 tools exposed to the client
  ├── prompts/             → 1 prompt template (analyze_tender)
  ├── skills/              → 1 Skill (simap-workflow, MCP Skills extension)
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
│   └── analyze-tender.ts         # analyze_tender (+ shared TENDER_ANALYSIS_SECTIONS / _RULES)
│
├── skills/
│   ├── index.ts                  # registerSkills() — publishes the Skill catalog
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
    ├── errors.ts                 # toToolErrorResult(), toolErrorResult()
    ├── register-tool.ts          # registerTool() — FastMCP wrapper (input-mode JSON Schema, validation errors)
    ├── translation.ts            # getTranslation() with fallback chain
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

`registerTool()` exists because FastMCP's built-in handling of the Zod `input` differs from the raw SDK in two ways that hurt the client-facing contract, so we own both steps ourselves:

- **Advertised `inputSchema`** — FastMCP calls `z.toJSONSchema()` in _output_ mode, which lists fields with `.default()` (e.g. `lang`) under `required`. The helper generates the schema in _input_ mode (`{ io: "input" }`) so defaults stay optional.
- **Validation errors** — FastMCP rejects invalid arguments with a JSON-RPC `-32602` protocol error whose message drops the field paths. The helper runs `schema.safeParse()` itself and returns an `isError: true` tool result listing every issue with its path (`- projectId: Invalid UUID`), which the model can read and act on. An unknown argument is an issue too (the advertised schema says `additionalProperties: false`): a mistyped filter would otherwise be dropped, and the tool would answer a different question.
- **Tool annotations** — every definition carries a human-readable `title` (e.g. `"Search Tenders"`). The helper advertises it as the tool `title` and attaches `READ_ONLY_TOOL_ANNOTATIONS` (`readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: true`), since every simap tool only reads public data. Clients use these hints for display and to skip confirmation prompts on read-only calls.

Tools are grouped by domain (`codes/`, `organizations/`) with an `index.ts` that registers the group. The eight nomenclature tools (`search_*_codes` and `browse_*_tree` for CPV, BKP, NPK and OAG) share one implementation: `src/tools/codes/code-tool-factory.ts` holds the logic, and each tool file only passes its endpoint and wording to `defineSearchCodesTool()` or `defineBrowseTreeTool()` and re-exports the schema and `register*` function. Handlers return the Markdown text directly — FastMCP converts it into a text content block — or a `ToolResult` for error results (`toolErrorResult(text)` / `toToolErrorResult(error, ctx)`). Never `throw` from a handler to signal a user-facing error.

`tests/server.test.ts` drives the real server through FastMCP's in-process `Client` and pins the 14 tool names, their titles and read-only annotations, the `required` lists, the validation-error shape, the prompt list, and the published Skill (over both a legacy and a modern 2026-07-28 connection).

### Prompt Registration

Prompts are user-selected message templates (exposed as slash commands in Claude Code, and in the attachment menu in Claude Desktop). Each prompt file exports an args schema, a pure `build*Prompt()` function and a `register*` function that calls `server.prompt()` directly; `src/prompts/index.ts` registers them all.

Prompts only produce instructions — the model then calls the existing tools (e.g. `analyze_tender` drives `get_tender_details` and `get_publication_history`), so no API logic lives in `prompts/`. MCP prompt arguments are always strings and prompts have no `isError` result: the handler validates them with Zod and throws an error naming each invalid argument, which reaches the client as a protocol error.

### Skill Registration

Skills are published through the [MCP Skills extension](https://github.com/modelcontextprotocol/ext-skills) (`io.modelcontextprotocol/skills`) with FastMCP's `server.skills()`. `src/skills/index.ts` passes a loader that builds the catalog with `Skill.create()` on the first request and reuses it, since the content is static and `Skill.create()` is async.

The `simap-workflow` Skill builds its `SKILL.md` in code (`buildSimapWorkflowInstructions()`), not from a file on disk: the analysis part interpolates `TENDER_ANALYSIS_SECTIONS` and `TENDER_ANALYSIS_RULES` from `src/prompts/analyze-tender.ts`, so the Skill and the `analyze_tender` prompt cannot drift apart. Like prompts, the Skill only documents the existing tools and adds no API logic.

What clients see:

- **Modern connections (2026-07-28) that opt into the extension** list it with `skills/list` and read it with `skills/get` / `resources/read`, each file verified against its SHA-256 digest.
- **Every other connection** still sees the server advertise the extension, and `resources/list` returns `skill://simap-workflow/SKILL.md` (plus its `_manifest`) as plain resources that any client can read.

`tests/skills/simap-workflow.test.ts` checks the frontmatter limits and that the body embeds the prompt's analysis verbatim; `tests/server.test.ts` checks discovery, the verified read, and that the Skill names every tool and only tools that exist.

### API Client

`SimapClient` is a singleton (`simap`) that handles URL building, query parameters, timeouts, and error handling. All tools use it instead of calling `fetch` directly.

The client composes a `SlidingWindowRateLimiter` (default: 60 req/min, FIFO-ordered, single outstanding timer). `buildUrl` is exported as a standalone function so it can be unit-tested without instantiating a client. It refuses an endpoint that the URL parser would rewrite (dot segments such as `..`, a `?` or a `#`), so a request can only go to the path written in `ENDPOINTS`.

Transient failures are retried (default: 2 retries, exponential backoff from 500 ms with equal jitter, each delay capped at 5 s). Retried: HTTP 408 / 429 / 5xx and network errors, raised by `fetch` itself or while the body is being read; a `Retry-After` header overrides the computed delay (still capped). Not retried: other 4xx, schema-validation failures, and the client's own timeout, so a hung upstream can't stall a tool call for several timeout periods. Every attempt goes through the rate limiter and is logged to stderr. Only GET is issued, so replays are safe. The final error is the original one (`SimapApiError` or the `fetch` error), so `toToolErrorResult()` mapping is unchanged.

Caching is opt-in per call: passing `cacheTtlMs` stores the validated response in a `ResponseCache`, keyed by the full URL. The reference-data tools (`list_cantons`, `list_institutions`, `search_*_codes`, `browse_*_tree`) pass `REFERENCE_DATA_TTL_MS` (24 h); tender and organization lookups stay live. The cache wraps the retry loop: a hit skips the rate limiter, the network and any retries, and only the final successful result is stored. A hit is logged as `GET <endpoint> (cache hit)`. Concurrent calls for the same URL share one request, errors and schema failures are never cached, and the cache is capped at 500 entries (least recently used evicted first). The cache lives in process memory only and is lost on restart.

### Translation

`getTranslation(t, lang)` extracts text with fallback: requested lang -> de -> fr -> en -> it.

### Publication Details

`formatPublicationDetails()` (`src/utils/formatting.ts`) renders two kinds of fields. Those listed in `PublicationDetailsSchema` are validated. The others (buyer, scope, lots, criteria, submission, reasons for an abandonment…) pass through the schema untouched and are read as `unknown`: a field that simap drops or reshapes is left out instead of failing the tool. The live smoke test checks that the main ones still show. Their text goes through `plainText()`, which removes simap's HTML and, like `singleLine()`, keeps the text on one line.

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

| User-facing             | simap API                | Transform        |
| ----------------------- | ------------------------ | ---------------- |
| `search`                | `search`                 | —                |
| `publicationFrom`       | `newestPublicationFrom`  | —                |
| `publicationUntil`      | `newestPublicationUntil` | —                |
| `projectSubTypes`       | `projectSubTypes`        | skip empty array |
| `cantons`               | `orderAddressCantons`    | skip empty array |
| `processTypes`          | `processTypes`           | skip empty array |
| `pubTypes`              | `newestPubTypes`         | skip empty array |
| `cpvCodes`              | `cpvCodes`               | skip empty array |
| `bkpCodes`              | `bkpCodes`               | skip empty array |
| `issuedByOrganizations` | `issuedByOrganizations`  | skip empty array |
| `lastItem`              | `lastItem`               | —                |

If no filter is provided, `publicationFrom` defaults to today's date so the API call does not return the full dataset.

### Debug Logging

When `SIMAP_MCP_DEBUG=1` (or `true`), the HTTP client emits verbose stderr logs (full URL, response status, byte size, duration). Default is off — see [SECURITY.md](./SECURITY.md#debug-mode).

## Naming Conventions

| Element          | Convention  | Example                 |
| ---------------- | ----------- | ----------------------- |
| Files            | kebab-case  | `search-tenders.ts`     |
| Classes          | PascalCase  | `SimapClient`           |
| Functions        | camelCase   | `registerSearchTenders` |
| Constants        | UPPER_SNAKE | `SIMAP_API_BASE`        |
| Types/Interfaces | PascalCase  | `ProjectSearchEntry`    |
| MCP Tools        | snake_case  | `search_tenders`        |

## Tools Reference

Full parameter surface of the 14 MCP tools exposed to the client.

<details>
<summary><code>search_tenders</code> — Search public tenders</summary>

| Parameter               | Type   | Description                                      |
| ----------------------- | ------ | ------------------------------------------------ |
| `search`                | string | Any word, `+required`, `"exact phrase"` (min 3)  |
| `publicationFrom`       | date   | Start date (YYYY-MM-DD)                          |
| `publicationUntil`      | date   | End date (YYYY-MM-DD)                            |
| `projectSubTypes`       | array  | Project types (see below)                        |
| `cantons`               | array  | Canton codes (BE, VD, GE, ZH, etc.)              |
| `processTypes`          | array  | Process types (see below)                        |
| `pubTypes`              | array  | Publication types (see below)                    |
| `cpvCodes`              | array  | CPV codes (8 digits, e.g., `72000000`)           |
| `bkpCodes`              | array  | BKP construction codes (e.g., `211`)             |
| `issuedByOrganizations` | array  | UUIDs of issuing organizations                   |
| `lastItem`              | string | Pagination token for next page                   |
| `lang`                  | string | Language: `de`, `fr`, `it`, `en` (default: `en`) |

<details>
<summary>Project Types (projectSubTypes)</summary>

| Code                              | Description                      |
| --------------------------------- | -------------------------------- |
| `construction`                    | Construction works               |
| `service`                         | Services                         |
| `supply`                          | Supplies                         |
| `project_competition`             | Project competitions             |
| `idea_competition`                | Idea competitions                |
| `overall_performance_competition` | Overall performance competitions |
| `project_study`                   | Project studies                  |
| `idea_study`                      | Idea studies                     |
| `overall_performance_study`       | Overall performance studies      |
| `request_for_information`         | Requests for information         |

</details>

<details>
<summary>Process Types (processTypes)</summary>

| Code         | Description              |
| ------------ | ------------------------ |
| `open`       | Open procedure           |
| `selective`  | Selective procedure      |
| `invitation` | Invitation procedure     |
| `direct`     | Direct award             |
| `no_process` | No procedure (e.g., RFI) |

</details>

<details>
<summary>Publication Types (pubTypes)</summary>

| Code                       | Description              |
| -------------------------- | ------------------------ |
| `advance_notice`           | Advance notice           |
| `request_for_information`  | Request for information  |
| `tender`                   | Tender                   |
| `competition`              | Competition              |
| `study_contract`           | Study contract           |
| `award_tender`             | Award (tender)           |
| `award_study_contract`     | Award (study)            |
| `award_competition`        | Award (competition)      |
| `direct_award`             | Direct award             |
| `participant_selection`    | Participant selection    |
| `selective_offering_phase` | Selective offering phase |
| `revocation`               | Revocation               |
| `abandonment`              | Abandonment              |

</details>

<details>
<summary>Swiss Cantons</summary>

```text
AG, AI, AR, BE, BL, BS, FR, GE, GL, GR, JU, LU, NE, NW, OW, SG, SH, SO, SZ, TG, TI, UR, VD, VS, ZG, ZH
```

</details>

</details>

<details>
<summary><code>get_tender_details</code> — Get full details of a specific tender</summary>

| Parameter       | Type    | Description                                                     |
| --------------- | ------- | --------------------------------------------------------------- |
| `projectId`     | uuid    | Project ID                                                      |
| `publicationId` | uuid    | Publication ID (optional — defaults to the latest publication)  |
| `lang`          | string  | Preferred language                                              |
| `fullRaw`       | boolean | Append the full unmodified API response JSON (default: `false`) |

</details>

<details>
<summary><code>search_cpv_codes</code> / <code>search_bkp_codes</code> / <code>search_npk_codes</code> / <code>search_oag_codes</code> — Search nomenclature codes</summary>

| Parameter | Type   | Description                                      |
| --------- | ------ | ------------------------------------------------ |
| `query`   | string | Search term (keyword or code prefix)             |
| `lang`    | string | Language: `de`, `fr`, `it`, `en` (default: `en`) |

</details>

<details>
<summary><code>browse_cpv_tree</code> / <code>browse_bkp_tree</code> / <code>browse_npk_tree</code> / <code>browse_oag_tree</code> — Navigate code hierarchies</summary>

| Parameter    | Type   | Description                                      |
| ------------ | ------ | ------------------------------------------------ |
| `parentCode` | string | Parent code (optional, omit for root categories) |
| `lang`       | string | Language: `de`, `fr`, `it`, `en` (default: `en`) |

</details>

<details>
<summary><code>list_cantons</code> — List all Swiss cantons</summary>

No parameters required.

</details>

<details>
<summary><code>list_institutions</code> — List Swiss public institutions that publish tenders</summary>

| Parameter | Type   | Description                                      |
| --------- | ------ | ------------------------------------------------ |
| `search`  | string | Filter by name (min 3 characters, optional)      |
| `lang`    | string | Language: `de`, `fr`, `it`, `en` (default: `en`) |

</details>

<details>
<summary><code>get_publication_history</code> — Get the publication history for a project</summary>

| Parameter       | Type | Description                         |
| --------------- | ---- | ----------------------------------- |
| `publicationId` | uuid | Current publication ID              |
| `lotId`         | uuid | Lot ID (required if there are lots) |

</details>

<details>
<summary><code>search_proc_offices</code> — Search public procurement offices</summary>

| Parameter       | Type   | Description                             |
| --------------- | ------ | --------------------------------------- |
| `search`        | string | Name to search (min 3 characters)       |
| `institutionId` | uuid   | Filter by parent institution (optional) |

</details>

## Prompts Reference

<details>
<summary><code>analyze_tender</code> — Structured bid/no-bid analysis of a tender</summary>

| Argument | Required | Description                                                                                                       |
| -------- | -------- | ----------------------------------------------------------------------------------------------------------------- |
| `url`    | yes      | simap.ch link to the tender (`https://www.simap.ch/fr/project-detail/<projectId>`), or its project number / title |

`parseTenderReference()` extracts the project ID and the language (`/fr/`, `/de/`…, default `en`) from the link, so users never handle UUIDs. When the input contains no project ID, the prompt asks the model to find the project with `search_tenders` first. The model then calls `get_tender_details` (without `publicationId`, so the latest publication is loaded) and `get_publication_history`, then write an eight-section analysis: overview, scope, key dates, eligibility, award criteria, submission requirements, risks, and a bid/no-bid summary.

</details>

## Skills Reference

<details>
<summary><code>simap-workflow</code> — How to chain the simap tools</summary>

URI: `skill://simap-workflow/SKILL.md` (single file). Steps:

1. Choose the filters: CPV / BKP codes (`search_*_codes`, `browse_*_tree`), cantons (`list_cantons`), buyer (institution ID from `list_institutions` or office ID from `search_proc_offices` → `issuedByOrganizations`), contract kind. NPK / OAG codes are explained as reading aids, since `search_tenders` cannot filter on them.
2. Search with `search_tenders`, including the today-only (Europe/Zurich) default when no filter is given, and `lastItem` pagination (which must carry that date explicitly).
3. Open the results with `get_tender_details` (one call per lot when needed).
4. Check corrections, cancellations and awards with `get_publication_history` (plus `lotId` for a project with lots).
5. Analyze with the eight sections and rules shared with `analyze_tender`.

</details>

## API Endpoints

| Endpoint                                                    | Used by                   |
| ----------------------------------------------------------- | ------------------------- |
| `/publications/v2/project/project-search`                   | `search_tenders`          |
| `/publications/v2/project/{id}/project-header`              | `get_tender_details`      |
| `/publications/v1/project/{id}/publication-details/{pubId}` | `get_tender_details`      |
| `/publications/v1/publication/{id}/past-publications`       | `get_publication_history` |
| `/codes/v1/cpv/search`                                      | `search_cpv_codes`        |
| `/codes/v1/cpv`                                             | `browse_cpv_tree`         |
| `/codes/v1/bkp/search`                                      | `search_bkp_codes`        |
| `/codes/v1/bkp`                                             | `browse_bkp_tree`         |
| `/codes/v1/npk/search`                                      | `search_npk_codes`        |
| `/codes/v1/npk`                                             | `browse_npk_tree`         |
| `/codes/v1/oag/search`                                      | `search_oag_codes`        |
| `/codes/v1/oag`                                             | `browse_oag_tree`         |
| `/cantons/v1`                                               | `list_cantons`            |
| `/institutions/v1/institutions`                             | `list_institutions`       |
| `/procoffices/v1/po/public`                                 | `search_proc_offices`     |
