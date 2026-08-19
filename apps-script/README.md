# Apps Script — content API

`Code.gs` turns the content spreadsheet into read-only JSON for the website.

```
Google Sheet  →  Code.gs (this)  →  JSON at /exec  →  assets/js/main.js
```

---

## Setup

**1. Attach the script to the sheet**

Open the spreadsheet → **Extensions → Apps Script**. Delete the placeholder
`function myFunction() {}`, paste the whole of `Code.gs`, and save.

Attaching it this way (rather than creating a standalone script) means
`SPREADSHEET_ID` can stay blank — the script simply reads the sheet it lives in.

**2. Test before deploying**

In the editor, pick `testPayload` from the function dropdown and press **Run**.

The first run asks for authorisation. Because the script is unverified — it's
yours, not published — Google shows a warning screen: click **Advanced → Go to
project (unsafe)**. It is asking for access to your own spreadsheet.

The execution log should read something like:

```
services:        25
categories:      5
bikes:           12
promotions:      5  (marquee 4, popup 1)
team:            6
locations:       1
business keys:   26
payload size:    41 KB
No warnings. Every row parsed cleanly.
```

If a count is wrong or a warning appears, the message names the tab and the row.
Fix the sheet and run it again — nothing is deployed yet.

Then run `testIntegrity`. This checks the things that are easy to get wrong when
filling the sheet in by hand and that would otherwise show up as a quiet gap on
the website: a service pointing at a category that doesn't exist, a blank
`duration` silently removing the "Time available" filter, a promotion that ends
before it starts, nobody marked `lead`.

**3. Deploy**

**Deploy → New deployment → ⚙ → Web app**, then:

| Field | Value |
|---|---|
| Description | `v1` |
| Execute as | **Me** |
| Who has access | **Anyone** |

Press **Deploy** and copy the `/exec` URL.

> **"Anyone" does not share your spreadsheet.** The script runs as you and
> returns only the JSON it has built. Visitors never touch the sheet, never see
> its ID, and cannot request anything other than that one payload. The sheet
> itself stays private.

**4. Check it**

Paste the `/exec` URL into a browser. You should get JSON starting with
`{"ok":true,"generated":"…`. That URL is what the website needs.

---

## After you change `Code.gs`

Editing the code is not enough — the `/exec` URL keeps serving the last deployed
version. **Deploy → Manage deployments → ✏️ → Version: New version → Deploy.**
The URL stays the same.

This catches everyone at least once.

## After you change the sheet

Nothing to do. The change appears within:

- up to **5 minutes** — this script's server-side cache (`CACHE_SECONDS`)
- plus up to **15 minutes** — the website's browser cache

To see it immediately, run `clearCache` from the editor and hard-reload the page.

---

## What is exposed

Everything in the **whitelisted columns of the whitelisted tabs, for `active`
rows only**. That is: `Services`, `Categories`, `Bikes`, `Promotions`, `Team`,
`Locations`, `Business`, and within them only the columns listed in `TABS` at
the top of `Code.gs`.

Consequences worth knowing:

- **Rows with `active = FALSE` never leave the server.** Drafts and retired
  prices aren't sitting in the page source.
- **A column not in the whitelist is never published.** Add `cost`,
  `supplier`, `margin` or `notes` to any tab and it stays private.
- **A tab not in `TABS` is unreachable.** Keep working notes in their own tab.
- **Anyone with the `/exec` URL can read the JSON.** It is a public endpoint by
  design — it's the same content the website shows. Don't put anything in a
  whitelisted column that you wouldn't print on the shop wall.

## Security properties

- **Read-only.** There is no `doPost`. Nothing here can write to the sheet.
- **No parameters.** `doGet` ignores the query string entirely, so the endpoint
  cannot be talked into reading a different tab, range or spreadsheet.
- **No credentials in the browser.** No API key, no OAuth token, no sheet ID.
- **Scheme whitelist on URLs.** Any URL cell that isn't plainly `http(s)` — or
  the `book:<service-id>` form used by promotion buttons — is dropped and
  logged. A `javascript:` value typed into the sheet cannot reach an `href`.
- **Control characters stripped**, so an invisible character pasted in from
  elsewhere can't break the JSON.

## Behaviour under failure

| Situation | Result |
|---|---|
| A tab is missing or renamed | That section returns `[]` with a warning; every other section still loads |
| Required columns missing | That tab is skipped, warning logged |
| A row is blank | Ignored |
| A row is missing a required value | That row is skipped, warning logged, rest of the tab loads |
| Duplicate `id` | Second row skipped, warning logged |
| The script throws | Returns valid JSON with `ok: false` and empty arrays, so the website falls back cleanly instead of choking on an HTML error page |

Warnings are returned in the payload's `warnings` array **and** written to the
execution log. They are never shown to a visitor.

## Payload shape

```json
{
  "ok": true,
  "generated": "2026-08-18T09:15:00.000Z",
  "schema_version": 1,
  "warnings": [],
  "services":   [ { "id": "...", "name": "...", "price": 45, "price_type": "from", "features": ["..."], ... } ],
  "categories": [ { "id": "...", "name": "...", "slug": "...", "blurb": "...", "sort_order": 10 } ],
  "bikes":      [ { "id": "...", "name": "...", "price": 285, "sold": false, ... } ],
  "promotions": [ { "id": "...", "type": "marquee", "text": "...", "start_date": "", "end_date": "" } ],
  "team":       [ { "id": "...", "name": "...", "specialisms": ["..."], "lead": true, ... } ],
  "locations":  [ { "id": "...", "name": "...", "address": "...", "postcode": "..." } ],
  "business":   { "business_name": "...", "phone": "...", "whatsapp": "447700900123", ... }
}
```

Type guarantees the website relies on:

- `price` is a **number or `null`** — never a string, never `"£45"`. `0` stays
  `0` (the free safety check) and only a genuinely empty cell becomes `null`
  ("on quote"). Collapsing those two would turn every priceless row into £0.
- `features`, `prep`, `specialisms` are **arrays**, split on `|` or `·`.
- Booleans are **real booleans**, whether the sheet used a checkbox, `TRUE`,
  `yes` or `1`.
- Dates are **`YYYY-MM-DD` or `""`**, in the spreadsheet's timezone.
- `whatsapp` is **digits only**, so the site can build a `wa.me` link from it.

`schema_version` is stored by the website next to its cached copy; bumping it in
`SETTINGS` makes every browser discard its cache rather than waiting the 15
minutes out.
