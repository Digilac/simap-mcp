---
"@digilac/simap-mcp": minor
---

- `search_tenders` and `search_awards` accept `domains`, to search by line of business: construction trades, planning, IT, cleaning, supplies and others. The server sends the CPV and BKP codes that buyers use for each one, and the answer names them. Until now you had to find those codes first.
- `list_domains` is a new tool: it lists the domains with what each one covers, in German, French, Italian or English, and its codes.
- `simap-workflow` tells the model to start from a domain and to use codes for a more precise subject.
