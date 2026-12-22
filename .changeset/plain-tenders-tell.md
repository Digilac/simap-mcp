---
"@digilac/simap-mcp": minor
---

- `get_tender_details` now shows what it used to leave out without saying so: the contracting authority, the description, the place and periods, each lot with its own scope and criteria, the criteria with their weightings, site visits and other appointments, the separate deadlines to apply and to submit an offer, how to submit it, amounts (document costs, compensation, price range of an award), the notice of an offering phase, how to appeal a decision, the lot an award is about, and why a project was corrected, abandoned or revoked. HTML in descriptions is turned into plain text.
- `analyze_tender` and `simap-workflow` tell the model to look in the full response (`fullRaw`) before it writes "Not specified in the publication".
