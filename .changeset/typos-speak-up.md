---
"@digilac/simap-mcp": minor
---

- Every tool now rejects an argument it does not know (`canton` instead of `cantons`) and names it. It used to ignore it, so a search answered without the filter and nothing said so.
- `search_tenders` no longer offers a next page after a page that is not full. After a full page it says "There may be more results", because simap does not tell, and it says so when the last page was already reached.
- `search_tenders` no longer lists `correction` in `pubTypes`: simap always rejected it (HTTP 400). A corrected call keeps its own type.
- Requests are retried when the connection is cut while the response is being read, and the error then says it is a network problem.
