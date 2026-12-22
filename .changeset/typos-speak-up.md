---
"@digilac/simap-mcp": minor
---

- Every tool now rejects an argument it does not know (`canton` instead of `cantons`) and names it. It used to ignore it, so a search answered without the filter and nothing said so.
- `search_tenders` no longer announces "More results available" on the last page, and says that the last page was reached when the next one is empty.
- `search_tenders` no longer lists `correction` in `pubTypes`: simap always rejected it (HTTP 400). A corrected call keeps its own type.
- Requests are retried when the connection is cut while the response is being read, and the error then says it is a network problem.
