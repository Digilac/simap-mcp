---
"@digilac/simap-mcp": minor
---

- `search_tenders`, `get_tender_details` and `get_publication_history` end with the notice simap's API terms require: this is not an official publication, the data on simap.ch are authoritative. It uses simap's own wording in the requested language (English for the history). `analyze_tender` and `simap-workflow` ask the model to keep it at the end of an analysis.
- Requests to simap now carry a `User-Agent` with the name, version and repository of this server, so simap can tell it apart and reach its maintainers. It says nothing about the user. They used to go out under Node.js's default name.
