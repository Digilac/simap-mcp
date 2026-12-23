# Tools reference

The 16 tools, the prompts and the Skills that simap-mcp exposes, with every parameter. All tools are read-only.

- A tool rejects a parameter it does not know and names it.
- Answers that show publications (`search_tenders`, `search_awards`, `get_tender_details`, `get_publication_history`) end with the notice that [simap's API terms](https://www.simap.ch/en/about/legal) require: this is not an official publication, simap.ch is authoritative.
- `lang` accepts `de`, `fr`, `it` or `en`. When simap has no text in that language, the tools fall back to German, French, English, then Italian.

## Tenders

### `search_tenders`

Search public tenders. All parameters are optional. With no filter at all, it returns what was published today (Europe/Zurich).

| Parameter               | Type    | Description                                      |
| ----------------------- | ------- | ------------------------------------------------ |
| `search`                | string  | Any word, `+required`, `"exact phrase"` (min 3)  |
| `publicationFrom`       | date    | Start date (YYYY-MM-DD)                          |
| `publicationUntil`      | date    | End date (YYYY-MM-DD), not before the start date |
| `projectSubTypes`       | array   | [Project types](#project-types)                  |
| `cantons`               | array   | [Canton codes](#cantons)                         |
| `processTypes`          | array   | [Process types](#process-types)                  |
| `pubTypes`              | array   | [Publication types](#publication-types)          |
| `openOnly`              | boolean | [Only calls still open](#open-calls-only)        |
| `domains`               | array   | [Lines of business](#domains), 10 at most        |
| `cpvCodes`              | array   | CPV codes (8 digits, e.g., `72000000`)           |
| `bkpCodes`              | array   | BKP construction codes (e.g., `211`)             |
| `issuedByOrganizations` | array   | UUIDs of issuing organizations                   |
| `lastItem`              | string  | Pagination token for next page                   |
| `lang`                  | string  | Language: `de`, `fr`, `it`, `en` (default: `en`) |

#### Open calls only

`openOnly: true` keeps the calls whose deadline to submit or apply has not passed, and shows each deadline with the days left (calculated by simap-mcp, in Swiss time).

- simap cannot filter on deadlines, so the server reads every publication of the page: one request each. A page can keep few results, or none; the next `lastItem` is given all the same.
- It searches the types `tender`, `competition`, `study_contract` and `request_for_information`. `pubTypes` can narrow them, not add others.
- Without other filters, it covers every date, not only today.
- A call whose deadline cannot be read is kept and marked "Not checked". One set at 00:00 is kept until the end of that day, with a note, because the buyer may mean the whole day.
- simap filters on the latest publication of a project. When a lot has been awarded or abandoned since, the project no longer counts as a call, even if other lots are still open.

#### Project types

| Code                              | Description                      |
| --------------------------------- | -------------------------------- |
| `construction`                    | Construction works               |
| `service`                         | Services                         |
| `supply`                          | Supplies                         |
| `project_competition`             | Project competitions             |
| `idea_competition`                | Idea competitions                |
| `overall_performance_competition` | Overall performance competitions |
| `project_study`                   | Project studies                  |
| `idea_study`                      | Idea studies                     |
| `overall_performance_study`       | Overall performance studies      |
| `request_for_information`         | Requests for information         |

#### Process types

| Code         | Description              |
| ------------ | ------------------------ |
| `open`       | Open procedure           |
| `selective`  | Selective procedure      |
| `invitation` | Invitation procedure     |
| `direct`     | Direct award             |
| `no_process` | No procedure (e.g., RFI) |

#### Publication types

A corrected call for tenders keeps its own type: there is no `correction` type.

| Code                       | Description              |
| -------------------------- | ------------------------ |
| `advance_notice`           | Advance notice           |
| `request_for_information`  | Request for information  |
| `tender`                   | Tender                   |
| `competition`              | Competition              |
| `study_contract`           | Study contract           |
| `award_tender`             | Award (tender)           |
| `award_study_contract`     | Award (study)            |
| `award_competition`        | Award (competition)      |
| `direct_award`             | Direct award             |
| `participant_selection`    | Participant selection    |
| `selective_offering_phase` | Selective offering phase |
| `revocation`               | Revocation               |
| `abandonment`              | Abandonment              |

#### Cantons

```text
AG, AI, AR, BE, BL, BS, FR, GE, GL, GR, JU, LU, NE, NW, OW, SG, SH, SO, SZ, TG, TI, UR, VD, VS, ZG, ZH
```

#### Domains

A domain is a line of business: `hvac`, `it`, `cleaning`, `architecture` and others. [`list_domains`](#list_domains) lists them all. simap has no such filter, so the server sends the CPV and BKP codes that buyers use for that line of business, and the answer names them.

- A tender needs one of the codes, not all of them. Several domains add up, and so do `cpvCodes` and `bkpCodes` given with them: each one widens the search.
- The other filters (canton, date, project type, text) still narrow it.
- Buyers choose the codes. A tender filed under the wrong code can be missing, or appear in a domain it does not belong to.

### `search_awards`

Search contract awards, newest first, with the winner, the price, the number of offers and the decision date of each one. All parameters are optional. With no filter at all, it returns the latest awards.

It takes the same filters as `search_tenders` (`search`, `publicationFrom`, `publicationUntil`, `projectSubTypes`, `cantons`, `processTypes`, `domains`, `cpvCodes`, `bkpCodes`, `issuedByOrganizations`, `lastItem`, `lang`), and:

| Parameter | Type    | Description                                                |
| --------- | ------- | ---------------------------------------------------------- |
| `limit`   | integer | Maximum number of projects to return, 1–20 (default: `10`) |

- The server reads awards one by one, up to 29 per call. When it stops early, `lastItem` goes on from the last project shown.
- A project with lots has one award per lot. The awards of up to 10 lots are detailed, newest first; lots awarded before `publicationFrom` are left out. The output says how many are missing.
- `search` looks at the tender, not at the name of the winner.
- A price is shown as published. It can be missing (the law lets a buyer keep it back), be a range, or be a unit price that the note explains.
- In a competition or a study contract, the list can hold every ranked participant, and the amounts can be prizes or compensation.
- An award whose details cannot be read is still listed, and says so.
- simap filters on the latest publication of a project: an award followed by another type of publication, such as the abandonment of another lot, is not found.

### `list_domains`

List the [domains](#domains) that `search_tenders` and `search_awards` accept: what each one covers, in the language asked for, and its CPV and BKP codes. The list is part of the server and makes no request.

| Parameter | Type   | Description                                              |
| --------- | ------ | -------------------------------------------------------- |
| `lang`    | string | Display language: `de`, `fr`, `it`, `en` (default: `en`) |

### `get_tender_details`

Get the full details of a tender.

| Parameter       | Type    | Description                                                     |
| --------------- | ------- | --------------------------------------------------------------- |
| `projectId`     | uuid    | Project ID                                                      |
| `publicationId` | uuid    | Publication ID (optional — defaults to the latest publication)  |
| `lang`          | string  | Preferred language                                              |
| `fullRaw`       | boolean | Append the full unmodified API response JSON (default: `false`) |

When a current publication gives a date to submit, to apply or to ask questions, the output has a "Time Left" section: the calendar days left, or `passed`, in Swiss time. simap-mcp calculates it. An older publication does not get one, because a later one can have changed its deadlines.

### `get_publication_history`

Get the earlier publications of a project: corrections, awards and so on.

| Parameter       | Type | Description                         |
| --------------- | ---- | ----------------------------------- |
| `publicationId` | uuid | Current publication ID              |
| `lotId`         | uuid | Lot ID (required if there are lots) |

## Buyers and places

### `list_institutions`

List the Swiss public institutions that publish tenders. Their IDs work in `issuedByOrganizations`.

| Parameter | Type   | Description                                      |
| --------- | ------ | ------------------------------------------------ |
| `search`  | string | Filter by name (min 3 characters, optional)      |
| `lang`    | string | Language: `de`, `fr`, `it`, `en` (default: `en`) |

### `search_proc_offices`

Search procurement offices. Give at least one of the two parameters. Their IDs work in `issuedByOrganizations`.

| Parameter       | Type   | Description                             |
| --------------- | ------ | --------------------------------------- |
| `search`        | string | Name to search (min 3 characters)       |
| `institutionId` | uuid   | Filter by parent institution (optional) |

### `list_cantons`

List the Swiss cantons and their codes. No parameters.

## Classification codes

| Nomenclature | Covers                                                       | Filter in `search_tenders` |
| ------------ | ------------------------------------------------------------ | -------------------------- |
| CPV          | Every kind of contract (Common Procurement Vocabulary)       | `cpvCodes`                 |
| BKP          | Construction costs (Baukostenplan)                           | `bkpCodes`                 |
| NPK          | Standardized construction positions (Normpositionen-Katalog) | none                       |
| OAG          | Types of construction object (Objektartengliederung)         | none                       |

### `search_cpv_codes`, `search_bkp_codes`, `search_npk_codes`, `search_oag_codes`

Find codes by keyword or number.

| Parameter | Type   | Description                                      |
| --------- | ------ | ------------------------------------------------ |
| `query`   | string | Keyword (min 3 characters) or code prefix        |
| `lang`    | string | Language: `de`, `fr`, `it`, `en` (default: `en`) |

### `browse_cpv_tree`, `browse_bkp_tree`, `browse_npk_tree`, `browse_oag_tree`

List the subcategories of a code.

| Parameter    | Type   | Description                                      |
| ------------ | ------ | ------------------------------------------------ |
| `parentCode` | string | Parent code (optional, omit for root categories) |
| `lang`       | string | Language: `de`, `fr`, `it`, `en` (default: `en`) |

## Prompts

### `analyze_tender`

Asks for a structured bid/no-bid analysis of one tender in eight sections: overview, scope, key dates, eligibility, award criteria, submission requirements, risks, and a bid/no-bid summary.

| Argument | Required | Description                                                                                                        |
| -------- | -------- | ------------------------------------------------------------------------------------------------------------------ |
| `url`    | yes      | simap.ch link to the tender (`https://www.simap.ch/fr/project-detail/<projectId>`), or its project number or title |

The language of the link (`/fr/`, `/de/`…) sets the language of the tender's details; the default is `en`.

### `brief_buyer`

Asks for a briefing on one public buyer: what it buys, who wins, at what prices, how many offers it gets, and what is open now.

| Argument | Required | Description                                                                                  |
| -------- | -------- | -------------------------------------------------------------------------------------------- |
| `buyer`  | yes      | Name of the buyer, or the simap.ch link of one of its tenders                                |
| `focus`  | no       | Line of business to look at, in plain words, such as `IT` or `heating` (default: everything) |

- **A name** covers a whole city, canton or organization, or one department if you name it. **A link** covers only the office that published the tender, and the briefing then compares that tender with the closest past awards.
- It reads the awards of the last two years, 60 projects at most, newest first. For a large buyer, that can be a few months: give a `focus` to go further back.
- simap does not hold every purchase, and some awards give no price or an hourly one. The briefing says what it left out.

## Skills

### `simap-workflow`

Teaches the assistant to chain the tools: choose the filters, search, open the results, check their history, then analyze a tender with the same eight sections as `analyze_tender`.

### `simap-buyer-brief`

Teaches the assistant to write the same briefing on a public buyer as `brief_buyer`, from a question in plain words, such as "what does the City of Lausanne buy, and who wins?". It starts from the buyer's name or from one of its tenders, and looks at one line of business if you name it.

### Using a Skill

- **Clients that load Skills from MCP servers** (through the [MCP Skills extension](https://github.com/modelcontextprotocol/ext-skills)) can use it on their own when you ask about Swiss tenders or a public buyer. Check your client's documentation for support; [Claude Code's](https://code.claude.com/docs/en/mcp#use-skills-from-mcp-servers) lists its requirements.
- **Clients that support MCP resources** can read the same text at `skill://simap-workflow/SKILL.md` and `skill://simap-buyer-brief/SKILL.md`.

If Claude Code does not pick them up, the first `npx` start may be too slow. Use the [global install](../README.md#other-clients) and reconnect.
