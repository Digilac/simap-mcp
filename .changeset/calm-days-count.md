---
"@digilac/simap-mcp": minor
---

- `get_tender_details` now says how many calendar days are left to submit an offer (or to apply) and to ask questions, or that the date has passed. It counts in Swiss time, in a "Time Left" section kept apart from simap's data. A publication that a later one replaced does not get it, because its deadlines may have changed.
- `analyze_tender` and `simap-workflow` take the days left from there instead of letting the model guess today's date.
