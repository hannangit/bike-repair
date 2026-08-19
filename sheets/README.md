# Google Sheet specification

Seed CSVs for the Spoke & Sprocket content sheet. Each file is one tab.
Import them into a single Google Spreadsheet, then the Apps Script Web App
serves them to the website as JSON.

**Import:** File → Import → Upload → *Insert new sheet(s)* → repeat per file.
Then rename each tab to match the filename exactly (`Services`, `Bikes`,
`Promotions`, `Team`, `Locations`, `Categories`, `Business`) — the Apps Script
reads tabs **by name**, and a renamed tab is a missing tab.

The values in these files are the site's current content, so importing them
gives you a sheet that reproduces the live site exactly. They are also compiled
into the website as the built-in fallback dataset.

---

## Universal rules

| Rule | Detail |
|---|---|
| **Header row** | Row 1 must stay exactly as supplied. Column *order* may change; column *names* may not. |
| **`active`** | `TRUE` shows the row on the website. `FALSE` hides it. Anything else is treated as `FALSE`. Never delete a row to hide it — set `active` to `FALSE` so you can bring it back. |
| **`sort_order`** | Ascending. Gaps of 10 are deliberate: they let you insert a row between two others without renumbering. Blank sorts last. |
| **`id`** | Must be unique within its tab and must not change once set — links and bookings point at it. |
| **Blank cells** | Always safe. A blank optional field falls back to the site's built-in value. |
| **Blank rows** | Ignored. |
| **Broken rows** | A row missing a required field is skipped; the rest of the sheet still loads. |
| **Multi-value cells** | Separated by a pipe `|`. Spaces around the pipe are trimmed. |
| **Dates** | `YYYY-MM-DD`. |

---

## Services

Drives the workshop menu (`services.html`), the homepage category tiles, the 25
job detail pages, and the job picker in the booking form.

| Column | Required | Notes |
|---|---|---|
| `id` | ✅ | Lowercase, hyphens, no spaces. Must match the `services/<id>.html` filename for a job that has a detail page. |
| `name` | ✅ | Card and page heading. |
| `category` | ✅ | Must match a `name` in the **Categories** tab. A category not listed there still displays, but gets the default accent colour. |
| `active` | ✅ | |
| `description` | | First sentence is used as the card summary; the full text appears on the detail page. |
| `price` | | Number only — no `£`, no commas. Blank = no price. `0` is valid and renders as **Free**. |
| `price_type` | | `fixed` → `£50`  ·  `from` → `From £50`  ·  `contact` → `On quote`. Blank defaults to `from`. |
| `duration` | | Minutes, as a plain number. Rendered as "2 hrs 30 mins". **Leave populated** — if any active row is blank the "Time available" filter hides itself. |
| `parts` | | `included` · `customer` (quoted separately) · `none` (labour only). |
| `same_day` | | `TRUE` shows the "Same day" badge. |
| `parts_order` | | `TRUE` shows the "Parts may need ordering" warning badge. |
| `features` | | Up to 4, pipe-separated. The chips on the detail page. |
| `prep` | | Pipe-separated. The "Before you drop it off" list. |
| `aftercare` | | One sentence. |
| `image` | | Full `https://` URL. Blank = the generated placeholder artwork. |
| `featured` | | **Read and validated, but not displayed** — this site has no featured-service component. Set it now and it will be there if you add one later. |
| `sort_order` | | |

**Adding a new service:** it appears on the menu immediately and its card links
to the booking form rather than a detail page, because no `services/<id>.html`
file exists for it. To give it a full detail page, a developer copies an existing
file in `services/` and changes three lines. Everything else is spreadsheet-only.

---

## Categories

Drives the homepage category tiles and the category filter dropdown.

| Column | Required | Notes |
|---|---|---|
| `id`, `name`, `active` | ✅ | `name` must match the `category` column in Services exactly, including the `&`. |
| `slug` | | Selects the accent colour. Only these five have colours defined: `servicing`, `wheels-tyres`, `drivetrain-brakes`, `ebikes`, `bikes-parts`. A new slug gets the default orange — not an error, just no bespoke colour. |
| `blurb` | | One line, shown under the category name on the homepage tile. |
| `sort_order` | | Tile and dropdown order. |

---

## Bikes

Drives the used-bike sale floor (`bikes-for-sale.html`). *This tab was added
beyond the original spec — the sale floor is the fastest-changing content on the
site and needs to be owner-editable.*

| Column | Required | Notes |
|---|---|---|
| `id`, `name`, `price`, `active` | ✅ | `price` is a plain number. |
| `type` | | Builds the Type filter dropdown automatically. A type that sells out disappears from the filter on its own. |
| `size`, `year`, `gears`, `condition` | | Shown on the card. Free text. |
| `note` | | One or two sentences. The honest bit — what's been done, what's scuffed. |
| `image` | | Full `https://` URL. Blank = generated placeholder. |
| `sold` | | `TRUE` keeps the bike listed behind a **Sold** badge with its buttons disabled. Clear sold bikes out after about a week — a couple of them make the floor look busy, a dozen make it look stale. |
| `sort_order` | | |

---

## Promotions

| Column | Required | Notes |
|---|---|---|
| `id`, `type`, `active` | ✅ | |
| `type` | ✅ | `marquee` → the scrolling announcement bar. `popup` → the floating offer card, bottom-left. `banner` → **accepted but not displayed**; there is no banner component on this site. |
| `text` | ✅ | For `marquee`, this is the whole message — keep it short, the bar is thin. |
| `title` | | `popup` only — used for both the collapsed pill label and the card heading. |
| `button_text`, `button_url` | | `popup` only. `button_url` accepts a normal `https://` link, **or** `book:<service-id>` to open the booking form pre-set to that job (e.g. `book:safety-check`), **or** blank for a general booking. |
| `start_date`, `end_date` | | Both blank = always on. Either one may be used alone. Inclusive of both days, evaluated in the visitor's local time. |

**Marquee:** add as many active rows as you like; they scroll in `id` order.
Set every marquee row to `FALSE` and the bar hides itself cleanly.

**Popup:** only the **first** active `popup` row is used. It defaults to
collapsed and remembers the visitor's choice, so it can't nag on every page.

---

## Team

Drives `team.html`. The first row with `lead = TRUE` renders in the large owner
card; everyone else fills the grid below.

| Column | Required | Notes |
|---|---|---|
| `id`, `name`, `active` | ✅ | |
| `role` | | e.g. "Wheel Builder". |
| `specialisms` | | The `·`-separated line under the role. Type it with `·` or with `|` — both work. |
| `bio` | | **Lead card only.** Rendered as the pull quote. Ignored on grid cards, which have no space for it. |
| `image` | | Full `https://` URL. Blank = the initials avatar the site uses today. |
| `phone`, `email` | | Per-person Call / Email links. Blank = that link is not rendered. |
| `whatsapp` | | Digits only, international format. Blank = no WhatsApp link. |
| `lead` | | `TRUE` for the owner card. If several are `TRUE`, the lowest `sort_order` wins. |
| `location` | | A `Locations.id`. Stored but **not displayed** while there is one location. |
| `booking_url` | | Stored but **not displayed** — team cards don't have a book button today. |
| `sort_order` | | |

---

## Locations

| Column | Required | Notes |
|---|---|---|
| `id`, `name`, `address`, `active` | ✅ | |
| `postcode` | | Kept separate so the map lookup stays accurate. |
| `phone` | | Falls back to the `Business` phone if blank. |
| `maps_query` | | What gets sent to Google Maps for the embedded map and the "Open in Maps" link. Blank = built from `address` + `postcode`. Fill this in if the map lands in the wrong place. |
| `booking_url` | | Stored but not displayed while there is one location. |

The **first active** location supplies the address shown in the footer, on the
homepage contact panel and on `visit-us.html`.

---

## Business

Two columns: `key` and `value`. Keys are fixed — the website looks for these
exact names. Add your own keys freely; unknown keys are ignored, not an error.

| Key | Used for |
|---|---|
| `business_name` | Wordmark, footer, image alt text, page titles set by JavaScript |
| `legal_name`, `company_number`, `accreditation_number`, `insurer` | Footer legal block |
| `phone` | Every `Call` link and printed number. Write it how you want it **displayed** (`+44 7700 900123`); the dialable `tel:` link is generated from it. |
| `email` | General enquiries — every `mailto:` except feedback |
| `email_feedback` | The complaints and feedback links |
| `whatsapp` | Digits only, international format, no `+` or spaces (`447700900123`). The `https://wa.me/…` links are generated from it. |
| `address`, `postcode`, `maps_query` | Fallback if the Locations tab is empty |
| `instagram`, `facebook` | Social icons. **Blank = the icon is not rendered at all**, rather than linking somewhere that doesn't exist. |
| `booking_url` | The Calendly link behind every Book button |
| `deposit` | The `£20` figure, wherever it appears |
| `cancellation_hours` | The `48 hours` figure |
| `used_bike_warranty_months` | The `3-month warranty` figure |
| `intro_text` | The line on the homepage entry animation |
| `opening_monday` … `opening_sunday` | The opening-hours table. Type `Closed` for a closed day — the word is styled differently. |

---

## What stays in the website, not the sheet

Deliberately **not** editable from Google Sheets:

- **Page titles, meta descriptions and headings** — these are the site's SEO
  backbone. Rendering them from JavaScript would hand search engines a blank
  page. A developer edits these.
- **Long-form advice copy** — the maintenance guide, workshop terms, complaints
  procedure, travel and accessibility panels. This is prose, and a spreadsheet
  cell is a miserable place to write prose.
- **Illustrative figures inside that prose** — "a £5 chain gauge", "a £20 chain
  saves a £90 drivetrain". These are examples, not your price list.
- **Navigation, page structure, colours, layout.**

If you need any of the above changed, that's a developer task — but it should be
rare. Everything a business changes week to week is in the sheet.
