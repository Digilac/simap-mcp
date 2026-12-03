---
"@digilac/simap-mcp": patch
---

`search_tenders`, `get_tender_details`, `search_proc_offices`, `list_institutions` and the code tools: keep free text from simap (titles, office, vendor and publisher names, Q&A notes and links, code labels) on the line of its field. A title or a Q&A note that held line breaks could add its own headings and `- **Field:**` lines to the output, for example a second tender in a search result or an award section in a call for tenders, which the model could not tell from what the tool wrote. Line breaks in these fields now become a space; the text is otherwise unchanged.
