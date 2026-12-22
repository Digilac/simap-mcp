---
"@digilac/simap-mcp": patch
---

- `get_publication_history` no longer reports "no history" for a project with lots. simap refuses the call without a lot ID, so the tool now asks for `lotId`, an empty answer speaks of the lot only, and `get_tender_details` shows the "Lot ID" of each lot.
- `get_publication_history` no longer prints a "simap URL" for each publication: those links led to a 404 page.
- `search_tenders` shows the "Publication Type" of each result and of each lot, so an award or an abandoned project no longer looks like an open call for tenders.
- `search_tenders`, `analyze_tender` and `simap-workflow` now explain that `search` matches any of the words, and how to require them all (`+word`) or an exact phrase (`"…"`). Searching for a tender by its title used to return unrelated ones.
- `simap-workflow` recommends `pubTypes: ["tender"]` to find open calls. It used to add `"correction"`, which simap rejects, so the search always failed.
