# Changelog

## 1.10.0

### Minor Changes

- [#187](https://github.com/Digilac/simap-mcp/pull/187) [`7c2f963`](https://github.com/Digilac/simap-mcp/commit/7c2f96333ef60efc894fa2ea814bb19abde8fa6d) Thanks [@mathieumaf](https://github.com/mathieumaf)! - - `simap-buyer-brief` is a new Skill (`skill://simap-buyer-brief/SKILL.md`): it gives the same briefing on a public buyer as the `brief_buyer` prompt, so an assistant that loads Skills can write it when you ask about a buyer in plain words, without picking the prompt. `simap-workflow` now points to it.

- [#183](https://github.com/Digilac/simap-mcp/pull/183) [`bdc3136`](https://github.com/Digilac/simap-mcp/commit/bdc3136aa500286de4b30b6805ee322e63a184b6) Thanks [@mathieumaf](https://github.com/mathieumaf)! - - `brief_buyer` is a new prompt: from a buyer's name, or the link of one of its tenders, it asks for a briefing on what the buyer purchases, who wins, at what prices, how many offers it gets and what is open now. An optional `focus` limits it to one line of business. Until now you had to chain these searches yourself.

- [#179](https://github.com/Digilac/simap-mcp/pull/179) [`08f12c0`](https://github.com/Digilac/simap-mcp/commit/08f12c06a67756091e20340230c4bbb897b589be) Thanks [@mathieumaf](https://github.com/mathieumaf)! - - `get_tender_details` now says how many calendar days are left to submit an offer (or to apply) and to ask questions, or that the date has passed. It counts in Swiss time, in a "Time Left" section kept apart from simap's data. A publication that a later one replaced does not get it, because its deadlines may have changed.
  - `analyze_tender` and `simap-workflow` take the days left from there instead of letting the model guess today's date.

- [#177](https://github.com/Digilac/simap-mcp/pull/177) [`f02190a`](https://github.com/Digilac/simap-mcp/commit/f02190a7c669befe4b454a2510caf20bc0dbea8f) Thanks [@mathieumaf](https://github.com/mathieumaf)! - - `search_tenders`, `get_tender_details` and `get_publication_history` end with the notice simap's API terms require: this is not an official publication, the data on simap.ch are authoritative. It uses simap's own wording in the requested language (English for the history). `analyze_tender` and `simap-workflow` ask the model to keep it at the end of an analysis.
  - Requests to simap now carry a `User-Agent` with the name, version and repository of this server, so simap can tell it apart and reach its maintainers. It says nothing about the user. They used to go out under Node.js's default name.

- [#180](https://github.com/Digilac/simap-mcp/pull/180) [`e4623df`](https://github.com/Digilac/simap-mcp/commit/e4623dfe85e5c5fbf035aa06e71872390bc2a049) Thanks [@mathieumaf](https://github.com/mathieumaf)! - - `search_awards` is a new tool: it lists contract awards, newest first, with the winner, the price, the number of offers and the decision date of each one, lot by lot. It takes the filters of `search_tenders`, plus `limit`. Until now this took one `get_tender_details` call per award.
  - `search_tenders` accepts `openOnly`: it keeps the calls whose deadline to submit or apply has not passed, and shows each deadline with the days left. simap cannot filter on deadlines, so the server reads the publications of each page to check them.
  - `simap-workflow` tells the model when to use both.

- [#182](https://github.com/Digilac/simap-mcp/pull/182) [`823a07c`](https://github.com/Digilac/simap-mcp/commit/823a07cb1bb9d124e109ea941387a9b7c84d1e2c) Thanks [@mathieumaf](https://github.com/mathieumaf)! - - `search_tenders` and `search_awards` accept `domains`, to search by line of business: construction trades, planning, IT, cleaning, supplies and others. The server sends the CPV and BKP codes that buyers use for each one, and the answer names them. Until now you had to find those codes first.
  - `list_domains` is a new tool: it lists the domains with what each one covers, in German, French, Italian or English, and its codes.
  - `simap-workflow` tells the model to start from a domain and to use codes for a more precise subject.

### Patch Changes

- [#181](https://github.com/Digilac/simap-mcp/pull/181) [`43f76ec`](https://github.com/Digilac/simap-mcp/commit/43f76ec2e70b568df16a6cbbf5f007a295c8647c) Thanks [@mathieumaf](https://github.com/mathieumaf)! - - `README.md` now installs the server with `npx -y @digilac/simap-mcp@latest`. Without `@latest`, `npx` keeps using an older copy installed with `npm install -g`, so those users never got updates. Existing configurations keep working.

## 1.9.0

### Minor Changes

- [#171](https://github.com/Digilac/simap-mcp/pull/171) [`501309d`](https://github.com/Digilac/simap-mcp/commit/501309d2b341a30be7ac2c1a28e88671b61f56ac) Thanks [@mathieumaf](https://github.com/mathieumaf)! - - `get_tender_details` now shows what it used to leave out without saying so: the contracting authority, the description, the place and periods, each lot with its own scope and criteria, the criteria with their weightings, site visits and other appointments, the separate deadlines to apply and to submit an offer, how to submit it, amounts (document costs, compensation, price range of an award), the notice of an offering phase, how to appeal a decision, the lot an award is about, and why a project was corrected, abandoned or revoked. HTML in descriptions is turned into plain text.
  - `analyze_tender` and `simap-workflow` tell the model to look in the full response (`fullRaw`) before it writes "Not specified in the publication".

- [#172](https://github.com/Digilac/simap-mcp/pull/172) [`348164f`](https://github.com/Digilac/simap-mcp/commit/348164f6b1ad7cca0f6ebc379a99a82c036ac2a2) Thanks [@mathieumaf](https://github.com/mathieumaf)! - - Every tool now rejects an argument it does not know (`canton` instead of `cantons`) and names it. It used to ignore it, so a search answered without the filter and nothing said so.
  - `search_tenders` no longer offers a next page after a page that is not full. After a full page it says "There may be more results", because simap does not tell, and it says so when the last page was already reached.
  - `search_tenders` no longer lists `correction` in `pubTypes`: simap always rejected it (HTTP 400). A corrected call keeps its own type.
  - Requests are retried when the connection is cut while the response is being read, and the error then says it is a network problem.

### Patch Changes

- [#173](https://github.com/Digilac/simap-mcp/pull/173) [`23e60c0`](https://github.com/Digilac/simap-mcp/commit/23e60c0f8372eae647d37f04763a0536f55e0f4b) Thanks [@mathieumaf](https://github.com/mathieumaf)! - - `README.md` is shorter and starts with what you can ask, then how to install. It now says that Claude Desktop needs Node.js too: the server starts through `npx`, which comes with Node.js.
  - `docs/tools.md` is the new reference for every tool, parameter and accepted value. It was part of `ARCHITECTURE.md`.

- [#174](https://github.com/Digilac/simap-mcp/pull/174) [`41c631a`](https://github.com/Digilac/simap-mcp/commit/41c631a08cea7919be4c938247c3d848c6f1e612) Thanks [@mathieumaf](https://github.com/mathieumaf)! - - `search_tenders` rejects a date that does not exist (`2026-02-31`), and the `search_*_codes` tools a text shorter than 3 characters that does not start with a digit, with a message that says what to change. simap answered both with a vague HTTP 400.
  - `get_publication_history` now says that `get_tender_details` needs the `projectId` too.
  - `search_tenders`, `get_publication_history` and `list_cantons` no longer fail if simap drops a field that they do not show.

- [#169](https://github.com/Digilac/simap-mcp/pull/169) [`7b4d4d4`](https://github.com/Digilac/simap-mcp/commit/7b4d4d47760f53ee1f077441f768019b491d0f06) Thanks [@mathieumaf](https://github.com/mathieumaf)! - - `get_publication_history` no longer reports "no history" for a project with lots. simap refuses the call without a lot ID, so the tool now asks for `lotId`, an empty answer speaks of the lot only, and `get_tender_details` shows the "Lot ID" of each lot.
  - `get_publication_history` no longer prints a "simap URL" for each publication: those links led to a 404 page.
  - `search_tenders` shows the "Publication Type" of each result and of each lot, so an award or an abandoned project no longer looks like an open call for tenders.
  - `search_tenders`, `analyze_tender` and `simap-workflow` now explain that `search` matches any of the words, and how to require them all (`+word`) or an exact phrase (`"…"`). Searching for a tender by its title used to return unrelated ones.
  - `simap-workflow` recommends `pubTypes: ["tender"]` to find open calls. It used to add `"correction"`, which simap rejects, so the search always failed.

- [#176](https://github.com/Digilac/simap-mcp/pull/176) [`59f506f`](https://github.com/Digilac/simap-mcp/commit/59f506fdda5ee3b3c03513eb09499d40a43555a0) Thanks [@mathieumaf](https://github.com/mathieumaf)! - - `search_tenders` rejects a `publicationFrom` later than `publicationUntil` and says so. It used to answer that no tender matched.
  - `get_tender_details` shows the address of a link in a description when the text of the link does not. The address was only in `fullRaw`.
  - `get_tender_details` escapes a Markdown marker (`#`, `-`, `**`) at the start of a name or title in a list. It used to open a heading, a list or a bold label there.

## 1.8.0

### Minor Changes

- [#167](https://github.com/Digilac/simap-mcp/pull/167) [`6d0b92a`](https://github.com/Digilac/simap-mcp/commit/6d0b92a52cdff76ef545c85353d031ee2f81b203) Thanks [@dependabot](https://github.com/apps/dependabot)! - `engines.node`: the minimum Node.js version is now 22.22 (was 22). `@prefecthq/fastmcp-ts` 1.18 declares `engines.node` `>=22.22`, so installing on Node.js 22.0–22.21 with `engine-strict` would fail. README and CONTRIBUTING now state the same minimum.

## 1.7.2

### Patch Changes

- [#161](https://github.com/Digilac/simap-mcp/pull/161) [`8ba9736`](https://github.com/Digilac/simap-mcp/commit/8ba97365baad1e3235f50bd711234abefc97c86a) Thanks [@mathieumaf](https://github.com/mathieumaf)! - `search_tenders`, `get_tender_details`, `search_proc_offices`, `list_institutions` and the code tools: keep free text from simap (titles, office, vendor and publisher names, Q&A notes and links, code labels) on the line of its field. A title or a Q&A note that held line breaks could add its own headings and `- **Field:**` lines to the output, for example a second tender in a search result or an award section in a call for tenders, which the model could not tell from what the tool wrote. Line breaks in these fields now become a space; the text is otherwise unchanged.

- [#160](https://github.com/Digilac/simap-mcp/pull/160) [`dc381e1`](https://github.com/Digilac/simap-mcp/commit/dc381e18c9fe4d7ce286d8e4e5eab29a10ba3511) Thanks [@mathieumaf](https://github.com/mathieumaf)! - `get_tender_details`: check that the publication ID taken from simap's project header is a UUID before requesting it, and make `buildUrl()` refuse an endpoint the URL parser would rewrite. Called without `publicationId`, the tool put that ID into the request path unchecked, so an ID such as `../../../../../../auth/whoami` sent the request to another path of www.simap.ch, outside `/api`, and `fullRaw` returned what that path answered.

## 1.7.1

### Patch Changes

- [#148](https://github.com/Digilac/simap-mcp/pull/148) [`8872d89`](https://github.com/Digilac/simap-mcp/commit/8872d890fb5d6d861dccff32bcea36179fae8bdd) Thanks [@mathieumaf](https://github.com/mathieumaf)! - `browse_cpv_tree`: the message for a parent code without subcategories now names the nomenclature (`No CPV subcategories found for code …`), like `browse_bkp_tree`, `browse_npk_tree` and `browse_oag_tree`. The eight nomenclature tools now share one implementation (`src/tools/codes/code-tool-factory.ts`), so their wording can no longer drift apart.

- [#149](https://github.com/Digilac/simap-mcp/pull/149) [`49d5b3c`](https://github.com/Digilac/simap-mcp/commit/49d5b3c6b1f0b0ef96146fbb3758462348d91f92) Thanks [@mathieumaf](https://github.com/mathieumaf)! - `search_bkp_codes`, `search_npk_codes`, `search_oag_codes`: list the codes that match the search. simap returns the matches nested under their parent categories, and these three tools dropped everything below the top level, so searching BKP for "Beton" returned "1 - Vorbereitungsarbeiten" and never "211.5 - Beton- und Stahlbetonarbeiten". All code endpoints now share one response schema (`CodeTreeResponseSchema`) that keeps the children, as `search_cpv_codes` already did.

- [#149](https://github.com/Digilac/simap-mcp/pull/149) [`49d5b3c`](https://github.com/Digilac/simap-mcp/commit/49d5b3c6b1f0b0ef96146fbb3758462348d91f92) Thanks [@mathieumaf](https://github.com/mathieumaf)! - `browse_oag_tree`: accept the dotted codes simap uses below the first level (`1.2`, `1.10`, `4.4.2`). The `parentCode` parameter only allowed digits, so nothing under a top-level OAG category could be opened.

- [#149](https://github.com/Digilac/simap-mcp/pull/149) [`49d5b3c`](https://github.com/Digilac/simap-mcp/commit/49d5b3c6b1f0b0ef96146fbb3758462348d91f92) Thanks [@mathieumaf](https://github.com/mathieumaf)! - `browse_cpv_tree`, `browse_bkp_tree`, `browse_npk_tree`, `browse_oag_tree`: mark the categories that have subcategories with 📂. simap flags them with `hasChildren`, which the tools ignored, so the marker never appeared and nothing told the model which categories it could open.

## 1.7.0

### Minor Changes

- [#142](https://github.com/Digilac/simap-mcp/pull/142) [`f66534b`](https://github.com/Digilac/simap-mcp/commit/f66534b41fab0db6aac2b7f04e2d405265f1c4ce) Thanks [@mathieumaf](https://github.com/mathieumaf)! - - `simap-workflow` Skill: the server now publishes a Skill through the MCP Skills extension (`skill://simap-workflow/SKILL.md`). It tells the agent how to chain the tools: pick CPV/BKP codes, cantons and the buyer, run `search_tenders` (including its today-only default), open results with `get_tender_details`, check `get_publication_history`, then write the bid/no-bid analysis. Clients without the extension that support MCP resources can read the same text as a plain resource.
  - `analyze_tender`: its analysis sections and rules now come from constants shared with the Skill, so the two always ask for the same analysis. The prompt text is unchanged.

### Patch Changes

- [#145](https://github.com/Digilac/simap-mcp/pull/145) [`6c939b9`](https://github.com/Digilac/simap-mcp/commit/6c939b98b40d0e66c7ca38e941b2a8b263df3135) Thanks [@mathieumaf](https://github.com/mathieumaf)! - `search_proc_offices`: fix the tool failing on most searches ([#144](https://github.com/Digilac/simap-mcp/issues/144)). simap now returns procurement office types the response schema rejected (`other_cantonal`, `central_federation`, `decentral_federation`, `other_federation`), and one such office made the whole response invalid. The schema now accepts any type, the four new values get labels, and a type simap adds later is shown as-is instead of breaking the tool.

## 1.6.0

### Minor Changes

- [#130](https://github.com/Digilac/simap-mcp/pull/130) [`dc7eba3`](https://github.com/Digilac/simap-mcp/commit/dc7eba3bc0c95685ba25dd8fb2d834196ecfd18c) Thanks [@mathieumaf](https://github.com/mathieumaf)! - All 14 tools now advertise a human-readable `title` and MCP tool annotations (`readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: true`) via `registerTool()`. MCP clients can show friendlier tool names and let users auto-approve these read-only calls instead of confirming each one.

- [#131](https://github.com/Digilac/simap-mcp/pull/131) [`3edd454`](https://github.com/Digilac/simap-mcp/commit/3edd454d4fd5ffd52f6070eb4f181d672496279e) Thanks [@mathieumaf](https://github.com/mathieumaf)! - `SimapClient`: retry transient simap failures (HTTP 408 / 429 / 5xx and network errors) up to 2 times with exponential backoff and jitter, honouring `Retry-After`, so a brief simap hiccup no longer surfaces as a tool error. Client errors, invalid responses and timeouts still fail immediately.

### Patch Changes

- [#132](https://github.com/Digilac/simap-mcp/pull/132) [`d66011d`](https://github.com/Digilac/simap-mcp/commit/d66011dfb8a6d20e568f1f2a53e8413db39891d1) Thanks [@mathieumaf](https://github.com/mathieumaf)! - - `list_cantons`, `list_institutions`, `search_{cpv,bkp,npk,oag}_codes`, `browse_{cpv,bkp,npk,oag}_tree`: responses are now cached in memory for 24 hours. This reference data rarely changes, so repeated lookups return instantly and no longer use up the 60 requests/minute budget that tender searches need. Tender and organization lookups (`search_tenders`, `get_tender_details`, `search_proc_offices`, `get_publication_history`) are not cached. The cache is cleared when the server restarts.
  - `SimapClient.get()`: new opt-in `cacheTtlMs` option backed by `ResponseCache` (capped at 500 entries, least recently used evicted first). Concurrent identical requests share one upstream call, and errors are never cached.

## 1.5.2

### Patch Changes

- [#128](https://github.com/Digilac/simap-mcp/pull/128) [`d6012be`](https://github.com/Digilac/simap-mcp/commit/d6012beb66f938655cf6be6f80a3f2b25058a10c) Thanks [@dependabot](https://github.com/apps/dependabot)! - - `@prefecthq/fastmcp-ts`: bump from `^1.8.1` to `^1.9.0`, which pulls `@modelcontextprotocol/*` 2.3.1 → 2.4.0 and patch updates to transitive dependencies (`qs`, `ip-address`, `eventsource-parser`). The new Skills extension support in 1.9.0 is client-side only, so tool and prompt behavior is unchanged.
  - Direct dev dependencies bumped: `@types/node` 26.6.5 → 26.6.6, `eslint` 10.13.0 → 10.14.0, `typescript-eslint` 8.72.0 → 8.72.1.

## 1.5.1

### Patch Changes

- [#120](https://github.com/Digilac/simap-mcp/pull/120) [`4d99741`](https://github.com/Digilac/simap-mcp/commit/4d99741f2ad26204c7c98709da2cea72ea999c0e) Thanks [@mathieumaf](https://github.com/mathieumaf)! - - `@prefecthq/fastmcp-ts`: bump to `^1.8.1` so installs resolve `@modelcontextprotocol/server` / `server-legacy` `>=2.3.1` and `hono` `>=4.13.11`, clearing the GHSA-jm63-cq47-j5jp, GHSA-46jr-4wx8-v453, GHSA-rvq5-wwqv-78pq and GHSA-5r4p-p66f-jhc7 advisories (HTTP-transport only; this server runs on stdio, so not exploitable here, but `npm audit` flagged them).

## 1.5.0

### Minor Changes

- [#114](https://github.com/Digilac/simap-mcp/pull/114) [`168ab0a`](https://github.com/Digilac/simap-mcp/commit/168ab0a671f0a98986660231951085fa9be971d5) Thanks [@mathieumaf](https://github.com/mathieumaf)! - `analyze_tender`: new MCP prompt that takes a simap.ch tender link and guides the model through a structured bid/no-bid analysis (scope, key dates, eligibility, award criteria, submission requirements, risks). Users only paste the link from their browser; the project ID and language are read from it, and a project number or title also works (the model then finds the project with `search_tenders`).

- [#114](https://github.com/Digilac/simap-mcp/pull/114) [`168ab0a`](https://github.com/Digilac/simap-mcp/commit/168ab0a671f0a98986660231951085fa9be971d5) Thanks [@mathieumaf](https://github.com/mathieumaf)! - `get_tender_details`: `publicationId` is now optional. Without it, the tool loads the project's latest publication, so a tender can be opened from its simap.ch link, which only contains the project ID. The output now also shows the latest publication's ID, which `get_publication_history` needs.

### Patch Changes

- [#115](https://github.com/Digilac/simap-mcp/pull/115) [`d6a3c59`](https://github.com/Digilac/simap-mcp/commit/d6a3c597cb959986980e1427d27a74d1811e7418) Thanks [@mathieumaf](https://github.com/mathieumaf)! - `get_tender_details`: fix empty titles and missing dates in the "General Information" section. The project header schema read `title`, `lotTitle` and `publicationDate`, but simap returns the titles on the latest publication and on each lot (`title`) and the dates under `dates.publicationDate`, so the project title and lot titles were blank and dates showed `N/A` or `undefined`.

## 1.4.1

### Patch Changes

- [#108](https://github.com/Digilac/simap-mcp/pull/108) [`43f3c75`](https://github.com/Digilac/simap-mcp/commit/43f3c7528c8cea5b718484fc5bf870b2d478ede7) Thanks [@dependabot](https://github.com/apps/dependabot)! - `@prefecthq/fastmcp-ts` and `zod` — raise the minimum supported dependency versions to 1.7.2 and 4.6.4 respectively to include upstream fixes and improvements.

## 1.4.0

### Minor Changes

- [#100](https://github.com/Digilac/simap-mcp/pull/100) [`7ce1614`](https://github.com/Digilac/simap-mcp/commit/7ce161419105a9c1b70146dc630ca70b165943c8) Thanks [@mathieumaf](https://github.com/mathieumaf)! - - `src/server.ts` — migrate from the raw `@modelcontextprotocol/sdk` to [FastMCP for TypeScript](https://github.com/PrefectHQ/fastmcp-ts) (`@prefecthq/fastmcp-ts`), which now owns server construction, tool registration, and the stdio transport. Same 14 tools, same parameters, same Markdown output, still stdio-only.
  - `registerTool()` (`src/utils/register-tool.ts`) — new shared wrapper every tool goes through. It advertises the `inputSchema` in Zod _input_ mode so fields with a default (`lang`, `fullRaw`) stay optional (FastMCP's auto-generated schema would have listed them as `required`), and it validates arguments itself so invalid input comes back as an `isError` tool result listing each field (`- projectId: Invalid UUID`) instead of a bare JSON-RPC `-32602` error without field paths.
  - `search_proc_offices` — the "provide `search` or `institutionId`" check returns a `ToolResult` (`isError: true`) again rather than throwing.
  - `startServer()` — forces `transport: "stdio"` and overrides FastMCP's `MCP_TRANSPORT` env override (with a stderr warning), so a stray variable in the host environment cannot start an unauthenticated HTTP listener. Documented in `SECURITY.md`.
  - Startup now logs FastMCP's own banner (`[fastmcp] INFO starting simap vX.Y.Z (stdio)`) to stderr instead of `simap MCP Server running on stdio`.
  - Wire-level differences visible to clients: `inputSchema` is now JSON Schema draft 2020-12 (was draft-07), unknown tool names return a JSON-RPC `-32602` error (was an `isError` result), and the server additionally advertises empty `resources`/`prompts`/`logging`/`completions` capabilities.

### Patch Changes

- [#102](https://github.com/Digilac/simap-mcp/pull/102) [`b00e063`](https://github.com/Digilac/simap-mcp/commit/b00e0633dd019fcdb55fcf0a2c0aebeff0ee4248) Thanks [@mathieumaf](https://github.com/mathieumaf)! - - `README.md` — rework the installation section for non-technical users. Claude Desktop is now the recommended path with a numbered walkthrough (including the "fully quit and reopen" step and a check that the tools loaded), and the Node.js prerequisite is scoped to the clients that actually need it — Claude Desktop bundles its own runtime.
  - `README.md` — fix the Claude Code setup instructions. They pointed at `~/.claude/settings.json`, which Claude Code does not read `mcpServers` from, so the server never appeared. `claude mcp add simap -- npx -y @digilac/simap-mcp` is now the documented path, with `.mcp.json` as the manual alternative.
  - `README.md` — add LM Studio, drop the Cline and Zed sections, and collapse Claude Code / Cursor / VS Code / Windsurf into a single table since they all take the same snippet.

## 1.3.2

### Patch Changes

- [#96](https://github.com/Digilac/simap-mcp/pull/96) [`6e24961`](https://github.com/Digilac/simap-mcp/commit/6e2496187942f4a71f3e9b1dc400ee9d20423c2c) Thanks [@dependabot](https://github.com/apps/dependabot)! - - `zod` — bump from 4.4.3 to 4.5.4. The 4.5 minor is additive: `z.compile()`, `z.creditCard()`, `z.properties()`, `z.deepPartial()`/`.exactPartial()`, `z.validate()`, new locales, and a large reduction in per-schema memory footprint. Patches 4.5.2–4.5.4 fix `toJSONSchema` numeric record keys, a prototype getter for `vi.spyOn`, and a cycle walk that fired default factories. None of the new APIs are used here and the schemas in this codebase (`z.object`, `z.string`, `z.enum` with `.default()`, `z.array`, `z.lazy`) are unaffected, so tool behavior is unchanged for consumers.
  - Direct dev dependencies bumped: `@types/node` 26.2.0 → 26.4.0, `eslint` 10.9.0 → 10.9.1, `typescript-eslint` 8.67.0 → 8.68.0.

## 1.3.1

### Patch Changes

- [#87](https://github.com/Digilac/simap-mcp/pull/87) [`25f8d66`](https://github.com/Digilac/simap-mcp/commit/25f8d662e45480c00375598a7400b5fe0448458a) Thanks [@mathieumaf](https://github.com/mathieumaf)! - - `@modelcontextprotocol/sdk` — bump from 1.29.0 to 1.30.0. The 1.30 minor prioritizes and formats Zod issues in server-side validation errors, so malformed tool input now produces a clearer message; the rest of the release is CI/publishing changes with no runtime effect. All 14 tools are unaffected.
  - `package-lock.json` — resolve every open security advisory in the dependency tree, bringing `npm audit` from 10 vulnerabilities (6 high, 3 moderate, 1 low) to 0: `hono` 4.12.25 → 4.13.1, `@hono/node-server` 1.19.14 → 2.1.0, `ip-address` 10.2.0 → 10.5.0, `fast-uri` 3.1.2 → 3.1.5, `body-parser` 2.2.2 → 2.3.0, `postcss` 8.5.16 → 8.5.26, `js-yaml` 4.2.0 → 4.3.1, `brace-expansion` 5.0.6 → 5.0.9, `nanoid` 3.3.15 → 3.3.18. All are transitive and none is reachable from this server: the HTTP-transport chain (`hono`, `express`, `body-parser`, `ip-address`, `fast-uri`) is pulled in by the MCP SDK but never loaded, since `src/server.ts` uses `StdioServerTransport` exclusively, and the remainder are dev-only. Consumers installing the package now get a clean audit.
  - `.github/dependabot.yml` — add an `applies-to: security-updates` group for both the npm and github-actions ecosystems, and pin the existing groups to `applies-to: version-updates`. Security updates bypass `open-pull-requests-limit` and were not covered by the previous groups, so each advisory on a transitive dependency opened its own lockfile-only PR (seven were open at once).
  - Direct dev dependencies bumped: `@changesets/cli` 2.31.0 → 2.31.1, `@types/node` 26.1.1 → 26.2.0, `eslint` 10.7.0 → 10.8.1, `prettier` 3.9.5 → 3.9.6, `typescript-eslint` 8.64.0 → 8.66.0.

## 1.3.0

### Minor Changes

- [#45](https://github.com/Digilac/simap-mcp/pull/45) [`a6df7c6`](https://github.com/Digilac/simap-mcp/commit/a6df7c6c2308c4ef2fa14739c2badcc429911990) Thanks [@mathieumaf](https://github.com/mathieumaf)! - - `package.json` `engines.node` — bumped from `>=20` to `>=22`. Node.js 20 reached end-of-life on 2026-04-30 and no longer receives security updates; supported runtimes are now Node 22 (Active LTS) and Node 24 (Current LTS).
  - `.github/workflows/ci.yml` — CI matrix updated to `[22, 24]`. Documentation (`README.md`, `CONTRIBUTING.md`) updated to reflect the new minimum Node version.

## 1.2.4

### Patch Changes

- [#39](https://github.com/Digilac/simap-mcp/pull/39) [`70bef7e`](https://github.com/Digilac/simap-mcp/commit/70bef7ec02793fc7f9029f100768f30345a61a58) Thanks [@dependabot](https://github.com/apps/dependabot)! - `zod` — bump from 4.3.6 to 4.4.1. The 4.4.0 minor includes correctness fixes around tuple parsing (defaults, optional tails, explicit `undefined`), and 4.4.1 tightens tuple-hole rejection. No tuple schemas in this codebase, so behavior is unchanged for consumers.

- [#43](https://github.com/Digilac/simap-mcp/pull/43) [`e7bdd89`](https://github.com/Digilac/simap-mcp/commit/e7bdd89692f22bed472345a35065fa969c331309) Thanks [@dependabot](https://github.com/apps/dependabot)! - `zod` — bump from 4.4.1 to 4.4.3. 4.4.2 tightens `z.discriminatedUnion` option typing and makes `z.preprocess` defer optionality to the inner schema; 4.4.3 restores `.catch()` and `preprocess` handling for absent object keys. None of these APIs are used in this codebase, so behavior is unchanged for consumers.

## 1.2.3

### Patch Changes

- [#33](https://github.com/Digilac/simap-mcp/pull/33) [`ebf3a37`](https://github.com/Digilac/simap-mcp/commit/ebf3a3764945c88dddc0db1fa991ee00927f716c) Thanks [@mathieumaf](https://github.com/mathieumaf)! - `src/utils/formatting.ts` — `escapeInlineCode()` now escapes backslashes before backticks. Without this, an input like `` \` `` would render as `` \\` `` in tool output, where Markdown reads the doubled backslash as a literal `\` and the trailing backtick re-emerges un-escaped — flagged by CodeQL (`js/incomplete-sanitization`). User-visible only for tool-output strings that contain literal backslashes (terms notes, criteria notes, award decision notes).

  `.github/workflows/ci.yml` — add an explicit `permissions: contents: read` block at workflow level so the `GITHUB_TOKEN` follows least privilege regardless of the repository default, matching `release.yml`. Resolves CodeQL `actions/missing-workflow-permissions`.

  `tests/tools/search-cpv-codes.test.ts` — drop the local copy of `escapeInlineCode` and import the real one from `src/utils/formatting.ts`, so the test can no longer drift from the production implementation. `tests/utils/formatting.test.ts` gains direct unit coverage for `escapeInlineCode` (backticks, backslashes, the combined case, and newline collapsing).

- [#35](https://github.com/Digilac/simap-mcp/pull/35) [`2b6fce2`](https://github.com/Digilac/simap-mcp/commit/2b6fce2f31a83a50b8176acfdaea7da5caebdafa) Thanks [@mathieumaf](https://github.com/mathieumaf)! - `src/utils/formatting.ts` — add `formatInlineCode()` that wraps user input in a CommonMark-safe inline code span: it picks a backtick fence one longer than the longest backtick run in the input, and pads with a space when the content starts or ends with a backtick (CommonMark §6.1). The previous helper `escapeInlineCode()` only escaped backticks with backslashes, which CommonMark treats as literal inside code spans — so a single backtick in user input would still terminate the span and break the rendering of the surrounding tool output.

  `src/tools/codes/search-cpv-codes.ts`, `src/tools/codes/search-bkp-codes.ts`, `src/tools/codes/search-npk-codes.ts`, `src/tools/codes/search-oag-codes.ts`, `src/tools/organizations/search-proc-offices.ts`, `src/tools/organizations/list-institutions.ts` — switch the headline + empty-results lines from `` `${escapeInlineCode(query)}` `` to `formatInlineCode(query)`. Output is unchanged for backtick-free queries; queries containing backticks now render as a proper inline code span instead of a broken one.

  `escapeInlineCode()` is kept (used by `formatPublicationDetails` for prose context — it works correctly there) and its docstring now points readers to `formatInlineCode()` for code-span use.

## 1.2.2

### Patch Changes

- [#32](https://github.com/Digilac/simap-mcp/pull/32) [`d4c3516`](https://github.com/Digilac/simap-mcp/commit/d4c351602903f455f41c050f83ae61890ba89590) Thanks [@mathieumaf](https://github.com/mathieumaf)! - `README.md` — fix the broken "GitHub Actions Workflow Status" badge: it pointed at the deleted `publish.yml` (replaced by `release.yml` in the changesets migration). Now points at `ci.yml` on `main`, which is the more accurate signal of project health.

- [#27](https://github.com/Digilac/simap-mcp/pull/27) [`a0e2eec`](https://github.com/Digilac/simap-mcp/commit/a0e2eecd05e3613550833753eb6661902fe3d603) Thanks [@mathieumaf](https://github.com/mathieumaf)! - Release flow now driven by [changesets](https://github.com/changesets/changesets): `package.json` and `server.json` are bumped together, `CHANGELOG.md` and the GitHub Release are generated from `.changeset/*.md` files (with PR-author credit), and publishing to npm + the MCP Registry runs from a single workflow. No change to install or usage for consumers.

- [#29](https://github.com/Digilac/simap-mcp/pull/29) [`8bff80c`](https://github.com/Digilac/simap-mcp/commit/8bff80c67a516a9624bd939edd06ccbeed9f705c) Thanks [@mathieumaf](https://github.com/mathieumaf)! - Changesets are now opt-in: contributors add one only when their PR produces a user-visible change. The CI changeset gate is removed; the [changeset-bot](https://github.com/apps/changeset-bot) still comments on every PR with the current status. Dependabot PRs no longer need an admin override to merge.

## [1.2.1] - 2026-04-23

### Changed

- `src/utils/errors.ts`, `src/utils/formatting.ts`, `src/tools/search-tenders.ts`, `src/tools/organizations/get-publication-history.ts`, `src/server.ts` — lowercase "simap" in all user-facing strings: 4xx/5xx/404 error messages, `simap Link:` / `simap URL:` / `simap Search Results` labels, the `search_tenders` tool description, and the stdio startup log. Test assertions in `tests/utils/errors.test.ts` updated to match. Keeps runtime output consistent with the brand style used in the docs.
- `package.json`, `server.json` — package/MCP-registry `description` uses lowercase "simap.ch".

### Removed

- `simap.yaml` — 809 KB orphan copy of the simap.ch OpenAPI spec that was not referenced from any source, test, or build step. Live documentation remains at <https://www.simap.ch/api-doc/>.

### Fixed

- `ARCHITECTURE.md` — Parameter Mapping table: the `cantons` Transform cell now reads `skip empty array` instead of the stale `.toUpperCase() on each` claim. The Zod schema (`z.enum(SWISS_CANTONS)`) already rejects non-uppercase input, so `buildTenderSearchQuery` never performed a `.toUpperCase()`. Doc has been stale since commit `b57fa58`.
- `ProjectHeaderSchema` and `LotEntrySchema`: `lotTitle` is now `.nullish()` — the SIMAP API can return lots with `lotTitle` absent (e.g. project 29058), which caused a Zod validation error in `get_tender_details` ([#22](https://github.com/Digilac/simap-mcp/pull/22)).

### Documentation

- `README.md` — restructured for clarity: added a **Prerequisites** section (Node.js ≥ 20); added per-client configuration blocks with Claude Desktop visible by default and the others (Claude Code, Cursor, VS Code, Windsurf, Cline, Zed) in collapsible `<details>` dropdowns; removed the duplicated **Development** and **Project Structure** sections (now link to `CONTRIBUTING.md` and `ARCHITECTURE.md`); removed the LobeHub badge.
- `README.md` — added an "in simap" hint to the Usage examples to make sure assistants route the request through the MCP server.
- `ARCHITECTURE.md` — moved the full tool-parameter reference here (new **Tools Reference** section) from the README, so the README stays focused on installation/usage and ARCHITECTURE.md holds both the HTTP endpoint map and the tool surface.
- `ARCHITECTURE.md` — added the `text` language identifier to the Swiss Cantons fenced code block (markdownlint MD040).
- `*.md` and `src/**/*.ts` — normalized the brand to lowercase "simap" in prose and JSDoc comments (code identifiers like `SIMAP_API_BASE`, `SIMAP_MCP_DEBUG`, `SimapClient`, `SimapApiError` are unchanged).

## [1.2.0] - 2026-04-22

### Added

- `get_tender_details`: new `fullRaw` boolean parameter (default `false`). When `true`, the full unmodified publication-details JSON is appended under a `### Full Raw Response` section.

### Changed

- `get_tender_details`: structured Markdown output now reads the real simap response shape (`base`, `dates`, `terms`, `criteria`, `procurement.cpvCode`, `publishers`, `decision`). Previous version read keys that do not exist in the API (`deadlines.*`, `contact.*`, `decision.awardees`), so sections like Deadlines / Conditions / CPV were silently empty. **Breaking** for any consumer that parsed the previous `### Raw Data (excerpt)` block — that section is gone (use `fullRaw: true` for the equivalent JSON).
- `PublicationDetailsSchema` (`src/types/schemas.ts`) and `PublicationDetails` (`src/types/api.ts`) rewritten on the real API keys. Still `.passthrough()` so unknown fields are preserved for `fullRaw`.
- Dev dependencies bumped: `eslint` 10.2.0 → 10.2.1, `typescript` 6.0.2 → 6.0.3, `typescript-eslint` 8.58.2 → 8.59.0, `vitest` 4.1.4 → 4.1.5.

### Removed

- `formatJsonPreview` helper (`src/utils/formatting.ts`). It truncated at 3000 characters, silently dropping ~76% of a typical publication-details response. `get_tender_details` now renders structured fields for the default view and `JSON.stringify(details, null, 2)` verbatim for the `fullRaw` view.

### Fixed

- `get_tender_details`: the 3000-character truncation that clipped most of the useful tender data (deadlines, criteria, conditions, award) is gone.
- `formatPublicationDetails` (`src/utils/formatting.ts`): CPV selection prefers `base.cpvCode` only when it carries a `.code`, so a partial `base.cpvCode` (label only) no longer masks a valid `procurement.cpvCode`.
- `formatPublicationDetails`: Conditions section now includes `terms.termsType` (e.g. `"in_documents"`); previously this populated simap field was dropped.
- `formatPublicationDetails`: Q&A rounds now render `qnas[].externalLink`; a QnA with only a link no longer degrades to `"(no date)"`.

## [1.1.0] - 2026-04-17

### Added

- Input Zod schemas are now exported from every tool module (`*InputShape`, `*InputSchema`, `*Input` type). These become part of the public TypeScript surface.
- `SIMAP_MCP_DEBUG` environment variable enables verbose stderr logging (full URL, response status/size/duration). Off by default.
- `.env.example` documenting supported environment variables.
- Typed tool-error messages distinguish 404 / 4xx / 5xx / network errors instead of returning a single generic message.
- New `SlidingWindowRateLimiter` (FIFO queue, single outstanding timer) replaces the previous busy-wait rate limiter in the HTTP client.
- New `src/utils/errors.ts` exports `toToolErrorResult()` for consistent error handling across tools.
- Test coverage for `src/api/client.ts` (URL building, timeout, schema validation, error mapping, debug logging) and `src/api/rate-limiter.ts` (FIFO ordering, windowing, concurrent acquires).

### Changed

- `search_tenders` parameter mapping refactored into a dedicated helper (`src/tools/search-tenders-params.ts`). The user→simap API parameter mapping is now documented in [ARCHITECTURE.md](./ARCHITECTURE.md).
- `buildUrl` is now a module-level exported function (previously a private method on `SimapClient`) so it can be unit-tested directly. Behavior is unchanged.
- Existing tool tests import the real Zod schemas from the source modules instead of redefining local copies, eliminating schema drift.
- TypeScript compilation target raised from ES2022 to ES2023.

### Removed

- Deleted `ROADMAP.md`. Future intent is tracked through GitHub issues / PRs and this changelog; a placeholder roadmap file added no value.

### Fixed

- `get_tender_details`: when both the project-header and publication-details calls return 404, the tool now throws a typed `SimapApiError(404)` so the user sees the "not found" message instead of a generic error.
- `search_tenders`: the "no filters → default `publicationFrom` to today" fallback now computes the calendar date in `Europe/Zurich` (via `Intl.DateTimeFormat`). The previous UTC-based `toISOString().slice(0, 10)` flipped to the next day for Swiss users between 00:00 and 02:00 local time.
- `src/utils/errors.ts`: the network-error detector now matches `"network"` and `"fetch failed"` case-insensitively (Node error codes `ECONN*`, `ETIMEDOUT`, `ENOTFOUND` remain literal).
- `SlidingWindowRateLimiter`: validates `maxRequests > 0` and `windowMs > 0` (both finite) at construction to catch typos instead of silently scheduling NaN timers. The pending timer handle is `.unref()`-ed so a short-lived Node process is not kept alive by an idle rate-limit timer.
- `SimapClient` debug log: response size is now computed with `Buffer.byteLength` for accurate UTF-8 byte count (was `.length` on the decoded string).

### Security

- Upgraded `hono` to resolve [GHSA-458j-xx4x-4375](https://github.com/advisories/GHSA-458j-xx4x-4375).

### Documentation

- Added [CHANGELOG.md](./CHANGELOG.md) (this file).
- Expanded [SECURITY.md](./SECURITY.md) with a "Production Deployment Guidance" section and a "Debug Mode" section.
- Added a "Parameter Mapping" and "Error Handling" section to [ARCHITECTURE.md](./ARCHITECTURE.md).
- Refreshed [CLAUDE.md](./CLAUDE.md) to match the current source layout (rate limiter, error helper, exported schemas), document Conventional Commits, TypeScript strict-mode / no-`any` rule, and Keep a Changelog usage.

## [1.0.10] - Previously released

See the [GitHub Releases page](https://github.com/Digilac/simap-mcp/releases) for pre-1.1.0 history.
