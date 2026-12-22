---
"@digilac/simap-mcp": patch
---

- `search_tenders` rejects a date that does not exist (`2026-02-31`), and the `search_*_codes` tools a text shorter than 3 characters that does not start with a digit, with a message that says what to change. simap answered both with a vague HTTP 400.
- `get_publication_history` now says that `get_tender_details` needs the `projectId` too.
- `search_tenders`, `get_publication_history` and `list_cantons` no longer fail if simap drops a field that they do not show.
