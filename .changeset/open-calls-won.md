---
"@digilac/simap-mcp": minor
---

- `search_awards` is a new tool: it lists contract awards, newest first, with the winner, the price, the number of offers and the decision date of each one, lot by lot. It takes the filters of `search_tenders`, plus `limit`. Until now this took one `get_tender_details` call per award.
- `search_tenders` accepts `openOnly`: it keeps the calls whose deadline to submit or apply has not passed, and shows each deadline with the days left. simap cannot filter on deadlines, so the server reads the publications of each page to check them.
- `simap-workflow` tells the model when to use both.
