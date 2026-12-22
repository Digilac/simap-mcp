---
"@digilac/simap-mcp": patch
---

- `search_tenders` rejects a `publicationFrom` later than `publicationUntil` and says so. It used to answer that no tender matched.
- `get_tender_details` shows the address of a link in a description when the text of the link does not, and a name or title that starts with a Markdown marker (`#`, `-`, `**`) no longer breaks the list it is in.
