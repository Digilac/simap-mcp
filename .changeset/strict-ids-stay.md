---
"@digilac/simap-mcp": patch
---

`get_tender_details`: check that the publication ID taken from simap's project header is a UUID before requesting it, and make `buildUrl()` refuse an endpoint the URL parser would rewrite. Called without `publicationId`, the tool put that ID into the request path unchecked, so an ID such as `../../../../../../auth/whoami` sent the request to another path of www.simap.ch, outside `/api`, and `fullRaw` returned what that path answered.
