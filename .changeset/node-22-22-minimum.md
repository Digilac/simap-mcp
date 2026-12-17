---
"@digilac/simap-mcp": minor
---

`engines.node`: the minimum Node.js version is now 22.22 (was 22). `@prefecthq/fastmcp-ts` 1.18 declares `engines.node` `>=22.22`, so installing on Node.js 22.0–22.21 with `engine-strict` would fail. README and CONTRIBUTING now state the same minimum.
