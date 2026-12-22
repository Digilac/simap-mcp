---
"@digilac/simap-mcp": patch
---

- `search_tenders` rejects a `publicationFrom` later than `publicationUntil` and says so. It used to answer that no tender matched.
- `get_tender_details` shows the address of a link in a description when the text of the link does not. The address was only in `fullRaw`.
- `get_tender_details` escapes a Markdown marker (`#`, `-`, `**`) at the start of a name or title in a list. It used to open a heading, a list or a bold label there.
