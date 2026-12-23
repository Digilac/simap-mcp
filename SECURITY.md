# Security Policy

## Supported Versions

| Version | Supported |
| ------- | --------- |
| 1.x     | Yes       |

## Reporting a Vulnerability

If you discover a security vulnerability in this project, please report it responsibly.

**Do not open a public issue.**

Instead, please use [GitHub's private vulnerability reporting](https://github.com/Digilac/simap-mcp/security/advisories/new) to submit your report.

You can expect:

- An acknowledgment within 48 hours
- A follow-up with an assessment within 7 days
- A fix timeline based on severity

## Scope

This project is an MCP server that acts as a read-only client to the public simap API. It does not handle authentication, store credentials, or process sensitive user data.

The [threat model](./docs/security/threat-model.md) describes the assets, actors, entry points and trust boundaries behind the rules below.

Relevant concerns include:

- Dependency vulnerabilities
- Input validation issues
- Unexpected data exposure through tool outputs

## Security Invariants

A change that breaks one of these is a security change, whatever its size:

1. **stdio only.** The server never opens a network listener. FastMCP, which it is built on, can start an unauthenticated HTTP listener when `MCP_TRANSPORT` is set. `startServer()` forces `stdio` and logs a warning instead, so that variable and FastMCP's other HTTP variables (`MCP_PORT`, `PORT`, `MCP_HOST`, `MCP_PATH`) have no effect.
2. **One outbound target.** Every request is an HTTPS `GET` that starts at `https://www.simap.ch/api`. No tool argument or environment variable can change that address. Redirects are followed, so simap.ch itself can send a request elsewhere (a [known limit](./docs/security/threat-model.md#known-limits-and-accepted-risks)).
3. **No credentials, no identification of the user.** It reads, stores and sends no API key, token or password. The `User-Agent` header names this project and its version, and nothing about the user, the machine or the MCP host.
4. **No local side effects.** It writes no file and starts no process. The only file it reads is its own `package.json`.
5. **stdout is the protocol.** Logs go to stderr. Query values (search terms, filters) are logged only under `SIMAP_MCP_DEBUG`. The default logs hold the endpoint path, which includes tender and publication IDs, and on failure the raw error, which can quote part of simap's response.
6. **User input is validated before use.** Tool arguments are parsed by Zod, and every ID placed in a URL path is validated as a UUID, whether the user or a simap response supplies it.
7. **Read-only tools.** Every tool only reads public data and is advertised with `readOnlyHint`.
8. **Releases come from `main`.** Only `.github/workflows/release.yml` publishes: to npm on a push to `main`, with provenance, and to the MCP Registry from `main` only (a manual run on any other branch stops before it publishes). These checks live in the workflow file, so they bind anyone who cannot edit it. Maintainers with write access can edit it and are trusted; what constrains them is held by GitHub and npm, not by this repository (see the [threat model](./docs/security/threat-model.md#trust-boundaries)).

## What to Report

Report anything that breaks an invariant above. As a guide to severity:

- **High:** the server can be made to open a listener, start a request at a host other than simap.ch, write a file, run a command or handle a credential; or the release pipeline can be made to publish something that was not merged to `main`.
- **Medium:** query values reach the logs outside debug mode, user input reaches a URL path without validation, or the server can be made to use unbounded memory or requests.
- **Low:** incorrect or misleading tool output with no further consequence.

Known and accepted, so not reportable on their own (the [threat model](./docs/security/threat-model.md#known-limits-and-accepted-risks) has the full list):

- **Instructions hidden in tender text.** Tenders are third-party content and are passed to the model as written, each field on one line. The tools are read-only, which limits what such text can make this server do. Report it if you find a way to make this server do more than read simap.
- **simap availability and data accuracy.** This project does not operate simap.ch.
- **Weaknesses of the MCP host** that runs the server.

### Published Skills

The server publishes two Skills (`simap-workflow` and `simap-buyer-brief`) through the MCP Skills extension, so it advertises the `io.modelcontextprotocol/skills` extension and lists the `SKILL.md` and `_manifest` of each one as resources (`skill://simap-workflow/SKILL.md`, …). This adds no new data flow:

- Each Skill is an in-memory snapshot built from constants in the source code. It does not read the filesystem, the network or any user input, and its content is the same for every client.
- Only those four URIs resolve. Any other URI, including `..` and percent-encoded traversal attempts, is answered with "Resource not found".
- Their text is instructions for the model, written by this project and reviewed like the prompts they share it with (`analyze_tender` and `brief_buyer`). Like the prompts, it only describes how to use the read-only tools.

## Running It Safely

- Keep the package updated, and run it in a sandbox when you can.
- Review tool outputs before acting on them.
- Do not configure any secret, token or API key: the server needs none. An example that asks for one is likely a phishing attempt.
- Leave `SIMAP_MCP_DEBUG` unset outside local troubleshooting (see [Debug Mode](#debug-mode)).
- Do not redirect stdout to a log file: it carries the MCP protocol.

## Debug Mode

Setting `SIMAP_MCP_DEBUG` to `1` or `true` makes the HTTP client log more to stderr:

- Full outbound URL (with all query parameters)
- Response status, byte size, and request duration

It is off by default because these URLs contain what the user searched for (search terms, CPV codes, canton filters). Most MCP hosts capture and keep stderr, so debug mode in production would store user queries.
