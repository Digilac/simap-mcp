# simap MCP Server

[![NPM Version](https://img.shields.io/npm/v/%40digilac%2Fsimap-mcp)](https://www.npmjs.com/package/@digilac/simap-mcp)
[![Checks on main](https://img.shields.io/github/actions/workflow/status/Digilac/simap-mcp/release.yml?branch=main&event=push&label=checks)](https://github.com/Digilac/simap-mcp/actions/workflows/release.yml)
[![Live smoke test](https://img.shields.io/github/actions/workflow/status/Digilac/simap-mcp/live-smoke.yml?branch=main&label=simap%20live)](https://github.com/Digilac/simap-mcp/actions/workflows/live-smoke.yml)
[![GitHub License](https://img.shields.io/github/license/Digilac/simap-mcp)](./LICENSE)

Search and read Swiss public tenders from [simap.ch](https://www.simap.ch/) in Claude and other AI assistants, through the [Model Context Protocol](https://modelcontextprotocol.io/) (MCP).

It uses simap's public API: no account, no API key, read-only. This is an unofficial project by [Digilac](https://www.digilac.ch/), not affiliated with simap.ch.

## What you can ask

- _"Show me the tenders published today in simap"_
- _"Find construction tenders in canton Vaud in simap"_
- _"Give me the details of the second one"_
- _"Which CPV codes cover IT services in simap?"_
- _"Should we bid on this tender?"_ (with its simap.ch link)

Mentioning "simap" helps the assistant pick the right tools.

## Installation

You need [Node.js](https://nodejs.org/) 22.22 or later (pick the LTS version) and an MCP client.

### Claude Desktop

1. Open **Settings → Developer → Edit Config**. This opens the folder that holds `claude_desktop_config.json`.
2. Open that file in a text editor and paste the block below. If it already has an `mcpServers` section, add only the `"simap"` entry to it.

   ```json
   {
     "mcpServers": {
       "simap": {
         "command": "npx",
         "args": ["-y", "@digilac/simap-mcp@latest"]
       }
     }
   }
   ```

3. Save, then **fully quit** Claude Desktop and reopen it. On macOS, use ⌘Q: closing the window is not enough.
4. Ask _"List the Swiss cantons in simap"_. Claude should answer with the 26 cantons.

The first launch downloads the server and takes a few seconds. If the tools do not appear, **Settings → Developer** shows the server's status and logs.

### Other clients

**Claude Code:** run `claude mcp add simap -- npx -y @digilac/simap-mcp@latest`. Add `--scope user` to enable it in every project.

The others take the same JSON block as Claude Desktop:

| Client            | Where to put it                                                         |
| ----------------- | ----------------------------------------------------------------------- |
| Cursor            | `~/.cursor/mcp.json` (all projects) or `.cursor/mcp.json` (one project) |
| VS Code (Copilot) | `.vscode/mcp.json`, with `servers` instead of `mcpServers`              |
| Windsurf          | `~/.codeium/windsurf/mcp_config.json`                                   |
| LM Studio         | **Program → Install → Edit mcp.json**                                   |

<details>
<summary>Global install or from source</summary>

**Global install.** Starts faster than `npx`, but you update it yourself. Run `npm install -g @digilac/simap-mcp`, then use `"command": "simap-mcp"` without `args`.

**From source.** Build it, then use `"command": "node"` with `"args": ["/absolute/path/to/simap-mcp/dist/index.js"]`:

```bash
git clone https://github.com/Digilac/simap-mcp.git
cd simap-mcp
npm install
npm run build
```

</details>

## Tools

| Tool                                                                              | What it does                                                                                                  |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| **Tenders**                                                                       |                                                                                                               |
| `search_tenders`                                                                  | Search by text, date, canton, contract type, procedure, line of business, code or buyer; keep only open calls |
| `search_awards`                                                                   | Search awards with their winner, price and number of offers                                                   |
| `list_domains`                                                                    | List the lines of business you can search by, such as HVAC, IT or cleaning                                    |
| `get_tender_details`                                                              | Read a tender: scope, lots, criteria, deadlines, how to submit                                                |
| `get_publication_history`                                                         | List a tender's earlier publications, such as corrections and awards                                          |
| **Buyers and places**                                                             |                                                                                                               |
| `list_institutions`                                                               | List public institutions (Confederation, cantons, municipalities)                                             |
| `search_proc_offices`                                                             | Search procurement offices                                                                                    |
| `list_cantons`                                                                    | List the cantons and their codes                                                                              |
| **Classification codes**                                                          |                                                                                                               |
| `search_cpv_codes`, `search_bkp_codes`,<br>`search_npk_codes`, `search_oag_codes` | Find a code by keyword or number                                                                              |
| `browse_cpv_tree`, `browse_bkp_tree`,<br>`browse_npk_tree`, `browse_oag_tree`     | Walk through a code hierarchy                                                                                 |

CPV codes cover every kind of contract; BKP, NPK and OAG are Swiss construction classifications. The [tools reference](./docs/tools.md) lists every parameter.

The server also provides:

- **`analyze_tender`**, a prompt that turns a simap.ch link into a structured bid/no-bid analysis. In Claude Desktop, pick it from the "+" menu; in Claude Code, run `/mcp__simap__analyze_tender <link>`.
- **`brief_buyer`**, a prompt that sums up a public buyer from its name or the link of one of its tenders: what it buys, who wins, at what prices and what is open now.
- **`simap-workflow`**, a [Skill](./docs/tools.md#simap-workflow) that teaches the assistant how to chain the tools, in clients that load Skills from MCP servers.
- **`simap-buyer-brief`**, a [Skill](./docs/tools.md#simap-buyer-brief) with the same briefing as `brief_buyer`, which the assistant can use on its own when you ask about a buyer.

Requests to simap are limited to 60 per minute and retried when simap has a brief failure. Codes, cantons and institutions are cached for 24 hours; tenders are always fetched live. The `User-Agent` of each request names this server and its version, and nothing about you.

## Using simap data

What the tools return is not an official publication: the data published on [simap.ch](https://www.simap.ch/) are authoritative. Every answer that shows publications ends with that notice.

simap's [API terms](https://www.simap.ch/en/about/legal) (GTC tab) apply to the data. They allow commercial use and passing publications on to others. If you do, among other conditions:

- keep the notice, and do not change the content;
- keep your own comments visibly separate from simap's data;
- wait until 8:00 on the day of publication;
- hold the people you give the data to to the same terms.

This is a summary: the terms themselves decide.

## Documentation

- [Tools reference](./docs/tools.md): every tool, parameter and accepted value
- [Architecture](./ARCHITECTURE.md): how the server is built
- [Contributing](./CONTRIBUTING.md): development setup and guidelines
- [Security](./SECURITY.md): what the server can and cannot do, and how to report a vulnerability
- [Changelog](./CHANGELOG.md)

Also listed in the [official MCP Registry](https://registry.modelcontextprotocol.io/?q=io.github.Digilac%2Fsimap-mcp). simap documents its API at [simap.ch/api-doc](https://www.simap.ch/api-doc/).

## License

[MIT](./LICENSE)
