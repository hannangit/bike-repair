# Spoke &amp; Sprocket — website

Static site (no framework, no npm) for a bike repair workshop in Central Milton
Keynes. Three business lines: **repairs and servicing**, **pre-loved bikes for
sale**, and **buying bikes and parts** from the public. Workshop menu with
labour prices, a booking flow, a maintenance hub, and a used-bike sale floor.

## Running it locally

Assets and links use **relative paths**, so you can open `index.html` directly
from disk. To view it exactly as it will be served:

```bash
bash serve.sh
```

Then open <http://localhost:8761>.

## Editing content

**Business content lives in Google Sheets, not in this repository.** The owner
never touches HTML, CSS or JavaScript.

| What you want to change | Where |
| --- | --- |
| Jobs, prices, durations, categories | **Google Sheet** → `Services` / `Categories` |
| Used bike stock on the sale floor | **Google Sheet** → `Bikes` |
| Announcement bar and the offer popup | **Google Sheet** → `Promotions` |
| Reviews shown on the homepage | JotForm widget IDs in `index.html` (not sheet-driven) |
| Mechanics | **Google Sheet** → `Team` |
| Phone, email, WhatsApp, address, opening hours | **Google Sheet** → `Business` / `Locations` |
| Header / nav, footer, booking modal | `partials/` — then run `bash build.sh` |
| Colours, spacing, components | `assets/css/style.css` |
| Icons | `assets/js/icons.js` |
| Page titles, meta descriptions, long-form advice copy | the `.html` files (developer task, deliberately) |

---

## The content system

```
Google Sheet  →  Apps Script web app  →  JSON  →  data-layer.js  →  existing globals  →  existing UI
```

Nothing in the UI knows the data came from a spreadsheet. `data-layer.js`
overwrites the same globals the site has always read — `SERVICES`,
`CATEGORIES`, `USED_BIKES`, `TICKER_MESSAGES`, `OPENING_HOURS`, `TEAM`,
`LOCATIONS`, `CONFIG`, `SERVICE_DEFAULTS` — so every component kept working
without being rewritten.

### How the business owner updates the website

1. Open the Google Sheet.
2. Find the relevant tab.
3. Change the value.
4. That's it — Sheets saves automatically.
5. The website picks it up within about 15 minutes.

To see a change immediately: run `clearCache` in the Apps Script editor, then
hard-reload the page.

### Where things are

| Piece | Location |
| --- | --- |
| Endpoint URL | `CONTENT_API` at the top of `assets/js/config.js` |
| Apps Script source | `apps-script/Code.gs` |
| Sheet spec and seed data | `sheets/` (one CSV per tab, plus `sheets/README.md`) |
| Sample payload / test fixture | `apps-script/sample-payload.json` |

### Caching

Two caches, deliberately:

| Layer | Duration | Why |
| --- | --- | --- |
| Apps Script (`CACHE_SECONDS`) | 5 minutes | Keeps the sheet read count inside Google's quota however busy the site gets |
| Browser (`CACHE_MS` in `data-layer.js`) | 12 minutes | Makes repeat visits instant and survives a flaky connection |

The browser cache lives in `localStorage` under `sns-content`, stamped with a
`schema` number. Bumping `SCHEMA_VERSION` in `Code.gs` and `SCHEMA` in
`data-layer.js` together makes every browser discard its copy immediately
rather than waiting the 12 minutes out.

**The site does not depend on `localStorage`.** If it is blocked — private
mode, locked-down browser, quota exceeded — every read and write is caught and
the site carries on. This is tested.

### Fallback

Three tiers, in order:

1. **Live sheet data** — fetched once per page load.
2. **Cached data** — the last successful fetch, if under 12 minutes old.
3. **Built-in fallback** — the hard-coded set in `config.js` and
   `services-data.js`, which is the site's original content.

The fallback is applied *synchronously before first paint*, so **there is no
loading state and no skeleton** — there is never a moment when the page has no
data. A visitor whose network fails sees a complete, correct website; the only
trace is a `console.warn`. Customers are never shown a technical error.

If Google is unreachable, the last thing to change is the *content*, not the
website.

### Data validation

Both ends validate. The Apps Script drops `active = FALSE` rows, rows missing a
required column, duplicate ids and blank rows before they ever leave the server.
`data-layer.js` then re-checks everything, because a cached payload may have
been written by an older build:

- A row missing `name` or `category` is skipped — the rest of the sheet loads.
- `"£42.50"` becomes `42.5`; `"ninety"` becomes `null`.
- `price: 0` stays `0` (renders **Free**); only a genuinely empty cell becomes
  "On quote". These must never collapse into each other.
- Unknown values for `price_type` and `parts` fall back to their defaults
  rather than rendering as nonsense.
- **Any URL that isn't plainly `http(s)` is dropped**, at both ends. A
  `javascript:` value typed into the sheet cannot reach an `href`.
- Everything interpolated into card markup goes through `esc()`; plain-text
  values are written with `textContent`. A spreadsheet cell cannot contribute
  markup to the page.

### What the sheet does *not* control

Deliberately static, for SEO and for sanity:

- **Page `<title>`, meta descriptions, canonical structure and headings.**
  Rendering these client-side would hand crawlers an empty page.
- **Long-form advice copy** — the maintenance guide, workshop terms, complaints
  procedure. Prose belongs in HTML, not in a spreadsheet cell.
- **Illustrative figures inside that prose** — "a £5 chain gauge", "a £20 chain
  saves a £90 drivetrain". Examples, not the price list.
- **Navigation, layout, colours.**

### Two things worth knowing

1. **A service added in the sheet has no detail page.** The 25 files in
   `services/` are real files on disk; the sheet cannot create one. Cards for
   sheet-only services therefore drop their "Details" link and lead straight to
   booking, rather than linking to a URL that would 404. To give a new service a
   full page, copy any file in `services/`, change the `<title>`, the meta
   description and `<body data-service="…">`, and run `bash build.sh`.
2. **`featured` and promotion type `banner` are read and validated but not
   rendered.** This site has no featured-service row and no banner component,
   and inventing one would have been a redesign. Both are ready for the day a
   component exists.

## Design

Two themes, switchable from the header (and from the drawer on a phone).
**Light is the default**; dark is opt-in and remembered in `localStorage` under
`sns-theme`. Each page carries a one-line script in its `<head>` that applies the
saved choice *before first paint* — without it, a dark-theme visitor gets a white
flash on every page load.

To swap which one is the default: move the values between the two blocks at the
top of `style.css`, then flip the check in the head script and in
`applyTheme()`/`initTheme()` in `main.js`. Those four places are the whole
mechanism.

### The palette — the dual theme engine

**To change a colour, edit one of the two blocks at the very top of
`style.css` and nothing else.** They are the source of truth:

```css
:root, [data-theme="light"] { --bg-canvas: …; --brand-accent: …; }
[data-theme="dark"]         { --bg-canvas: …; --brand-accent: …; }
```

**Bold Energy** — four colours, high contrast, no pinks:

| Colour | Hex | Role |
| --- | --- | --- |
| **Blaze Orange** | `#FA5122` | The loud one. CTAs, the primary accent |
| **Volt Yellow** | `#F7FA61` | Highlights, badges, warnings |
| **Sky** | `#8ED0FB` | The cool counterweight. Links, active states |
| **Field Green** | `#5AA079` | Success |
| *Amber* | `#FFA733` | Derived fifth, for the last category accent |

Orange leads because it is the most energetic of the four and the only one that
holds up on a white ground as well as a black one. Yellow and Sky are brilliant
on dark and near-invisible on light, so both have deepened forms.

**Type on an orange or yellow fill is always near-black, never white.** White on
`#FA5122` is 3.3:1 and fails; `#0A0E16` on the same orange is 5.7:1. Dark type
on a hot fill is also what makes the palette look deliberate rather than
default — and it means `--text-on-accent` is the same idea in both themes.

| Token | Light | Dark |
| --- | --- | --- |
| `--bg-canvas` | `#F7F8FA` | `#0A0E16` |
| `--bg-surface` | `#FFFFFF` | `#131A26` |
| `--bg-surface-subtle` | `#ECEFF3` | `#1C2432` |
| `--text-primary` | `#0B0F17` | `#F4F7FB` |
| `--text-secondary` | `#4A5568` | `#9AA7B8` |
| `--text-on-accent` | `#0B0F17` | `#0A0E16` |
| `--brand-accent` | `#FA5122` | `#FA5122` |
| `--brand-accent-hover` | `#C2340B` | `#FF7A4D` |
| `--brand-secondary` | `#0B6FA8` † | `#8ED0FB` |
| `--brand-highlight` | `#7A6B00` † | `#F7FA61` |
| `--border-color` | `#D5DBE3` | `#1C2432` |
| `--border-focus` | `#FA5122` | `#8ED0FB` |

† Sky and Volt deepened for the light canvas. Raw `#8ED0FB` is 1.6:1 on white
and raw `#F7FA61` is 1.0:1 — both invisible. The deepened forms measure 5.1:1
and still read as the same hue. **Blaze needs no deepening in either theme**,
which is why it carries the brand.

**Everything below those two blocks is a bridge**, mapping the site's older
semantic names onto them (`--color-canvas: var(--bg-canvas)` and so on). Custom
properties resolve at the point of use and both blocks sit on the root element,
so one set of aliases automatically follows whichever theme is active. That
indirection is what let the entire palette be replaced without touching the ~200
component rules that consume it. **No value in the bridge should ever be a
literal colour** — if you find yourself typing a hex there, it belongs in one of
the two theme blocks instead.

Also token-driven, and not straight aliases because they have to be authored per
theme: `--tint-1`, `--scrim`, `--header-bg`, `--panel-grad`, `--hero-bg`,
`--media-filter`, `--tile-glow`.

**Some tokens are deliberately deepened for text.** Saturated colour fails as
small type on a light canvas, so the text-carrying alias differs from the raw
brand token:

| Alias | Light | Dark | Use for |
| --- | --- | --- | --- |
| `--color-brand` | `#FA5122` | `#FA5122` | Blaze at headline size |
| `--color-brand-strong` | `#C2340B` | `#FF7A4D` | Blaze at **small** size — the wordmark |
| `--color-accent` | `#0B6FA8` | `#8ED0FB` | Sky carrying text (chat chips, links) |
| `--color-warning` | `#7A6B00` | `#F7FA61` | Volt carrying text |

If a rule puts colour on text under ~18px, reach for `--color-brand-strong` or
`--color-accent`. Blaze at 14px on the light canvas is 3.1:1 and just misses.

Every text/background pair in both themes measures at or above **4.71:1** —
verified in the browser on fresh loads, worst case being the deepened Field
Green category label on light.

Each category carries its own palette colour (`body[data-category="…"]`), used
for small labels and the artwork tint. The ground and the orange CTAs never move,
so the site still reads as one brand.

> **Measuring contrast in DevTools:** the header sits behind a `backdrop-filter`,
> and calling `applyTheme()` then reading computed styles *in the same script*
> returns stale colours. Reload with the theme already set before trusting a
> reading.

> **Careful measuring contrast in DevTools:** the header sits behind a
> `backdrop-filter`, and toggling the theme with `applyTheme()` *inside a single
> script frame* returns stale computed colours for anything inside it. Reload the
> page with the theme already set before you trust a reading on the wordmark or
> the nav links.

### Ticker, chat assistant, floating icons and free-check widget

Three pieces of chrome live in the shared partials, so every page gets them:

| Piece | Markup | Styles | Behaviour |
| --- | --- | --- | --- |
| Announcement ticker | `partials/header.html` | `.ticker*` | `initTicker()` |
| Floating contact icons | `partials/footer.html` | `.floating-social-bar`, `.social-icon` | markup only |
| Free safety check offer | `partials/footer.html` | `.consult*` | `initConsult()` |
| WhatsApp assistant | `partials/footer.html` | `.chat*` | `initChat()` |

**Nothing offsets the page.** All four float over the content, so the hero
background runs to the viewport edge at every width. There is no solid sidebar
and no `body { padding-left }` — if you find yourself adding one, something has
gone wrong.

- **Ticker** messages are edited in `config.js` (`TICKER_MESSAGES`). The track
  holds the list twice and the keyframe translates `-50%`, so the loop wraps with
  no seam — if you build the content by hand, keep the duplicate. It pauses on
  hover *and* focus.
- **Floating icons** are contact only — WhatsApp, phone, book, plus Instagram
  once `CONFIG.instagram` is set. Navigation text stays in the header; do not
  duplicate menu links here. The column itself is transparent with no border;
  each icon is its own glass pill. Hidden at **≤768px**.
- **Free-check widget** sits bottom-**left** because the chat assistant owns the
  bottom-right corner. It defaults to collapsed and remembers the choice in
  `localStorage` (`sns-consult`).
- **WhatsApp assistant** owns bottom-**right** at every width, with the
  back-to-top button stacked above it. See its own section below.

### The WhatsApp assistant

A chat-shaped front door to WhatsApp. **It is not a language model and does not
claim to be** — the greeting says "automated assistant", and every reply is
written in `chatTopics()` in `main.js` and chosen from a fixed list. Presenting
canned answers as AI would be a lie the first time somebody typed a real
question at it.

What it genuinely does:

- Answers the handful of questions people actually ask — hours, address,
  servicing prices, whether we buy bikes, what to do about a fault — **built
  from live sheet data at click time**, so the answers cannot go stale. The
  price list sorts itself from the real menu rather than from ids typed here.
- Hands everything else to a human, with the topic already written into the
  WhatsApp message so nobody explains themselves twice.

To add a question, add one entry to `chatTopics()`: `label` for the chip,
`answer()` returning a string (compute it from live data, don't hardcode), and
`wa` for the prefilled handoff. Nothing else needs touching — the chips render
themselves.

The launcher replaced the old plain green WhatsApp button, which is why `.wa` no
longer exists. Bubbles are written with `textContent`, so nothing in a reply is
ever parsed as markup.

Two things worth knowing if you port this to another project:

1. The floating column carries WhatsApp above 768px, so the labelled green
   `.wa` button is hidden there and returns below 769px. That keeps exactly one
   WhatsApp affordance at every width. To show both, delete the `.wa` rule in
   the `@media(min-width:769px)` block.
2. `z-index` is **180**/**210**, not the 999 in the generic reference — this
   project's modal is 300, and a 999 float would sit on top of it. The full
   stack is listed next to `--z-social` in `style.css`.

### Swapping in real photography

Two places are built to be replaced with real images:

1. **Hero** — the `.hero-veil` block in `index.html` is a decorative SVG (two
   wheels and a frame line). Replace the whole `<div class="hero-veil">…</div>`
   with an `<img>` or a CSS background on `.ghero`.
2. **Job and bike cards** — `placeholderImage()` in `services-data.js` generates
   the tinted artwork. Set `images: ['/path/to/photo.jpg', …]` on a service to
   override it; the first image is the card thumbnail, the next two fill the
   gallery on the job page. Used bikes call `placeholderImage()` directly from
   `BikeCard()` in `main.js` — give `USED_BIKES` entries a real photo field and
   read it there when you have the photographs.

### Shared header / footer / modal

These live once in `partials/` and are injected into every page by `build.sh`
between `<!-- @header -->` … `<!-- @/header -->` marker comments. A page may
leave the markers empty; the build fills them in.

**After editing anything in `partials/`, run:**

```bash
bash build.sh
```

The build is idempotent — re-running is always safe. It also normalises every
internal path, so it is the single place that owns link resolution. If you add a
new top-level page, add its filename to the path-normalising regex **and** to the
`ACTIVE` case statement in `build.sh`, or its nav item will never highlight.

### Deployment paths

```bash
bash build.sh                    # relative paths (default) — works from disk,
                                 # from any server, and in a subfolder
bash build.sh --base=/           # root-relative, for a domain root
bash build.sh --base=/my-repo/   # fixed base, e.g. a GitHub Pages project site
```

If you deploy to GitHub Pages as a *project* site (`user.github.io/repo/`), use
the third form with your repository name, or leave the default relative paths.

## Workshop data (fallback set)

> Live values come from the Google Sheet. What follows describes the built-in
> fallback in `assets/js/services-data.js`, which is also the shape the sheet is
> normalised into.


`assets/js/services-data.js` holds all 25 jobs across five categories
(Servicing, Wheels &amp; Tyres, Gears &amp; Brakes, E-Bikes, Bikes &amp; Parts).
Each entry carries its labour price, duration, whether parts are included or
quoted separately, whether parts usually need ordering, a description, a drop-off
list and an aftercare line — and the job pages, the menu grid and the booking
modal all read from it.

Field notes:

- **`price: 0` is a real price** — the free safety check. Never test `s.price`
  for truthiness; use `priceOf()` / `priceLabel()`, which distinguish £0 ("Free")
  from `null` ("On quote").
- **`parts`** is `'included'` | `'customer'` (quoted separately) | `null`
  (labour only, nothing to fit).
- **`partsOrder: true`** flags jobs where parts usually have to be ordered in,
  which adds 2–3 working days. It drives the warning badge on the card.
- **`sameDay: true`** flags jobs normally done the same day, often while you wait.

Adding a job takes two steps:

1. Add a `service(...)` entry to `SERVICES`.
2. Create `services/<id>.html` by copying any existing file in that folder and
   changing the `<title>`, the meta description and `<body data-service="…">`.
   Then run `bash build.sh`.

## Used bike stock (fallback set)

> Live stock comes from the `Bikes` tab. `USED_BIKES` here is the fallback.


`USED_BIKES` in `services-data.js` drives `bikes-for-sale.html`. Each entry is a
plain object — type, size, price, year, gears, condition and a one-line note.

- `BikeCard()` in `main.js` renders them with the **same `.prop` card** as the
  workshop menu, so the sale floor cannot drift away from the rest of the site.
- The **Type** filter is built from the stock itself, so a category that sells
  out disappears from the dropdown instead of sitting there returning nothing.
- `sold: true` keeps a bike listed behind a Sold badge rather than removing it.
  An empty-looking floor reads as "closed"; stock that has just gone is evidence
  that it moves. Clear them out after about a week.

## Booking

Every `[data-book]` button opens **Calendly** as a popup, and
`book-appointment.html` shows the same scheduler inline. The buttons themselves
are ordinary site buttons — nothing about their markup or styling is
Calendly-specific, so the booking provider can be swapped without touching them.

- The link lives in `CONFIG.bookingUrl`. Blank it out and every button falls
  back to the built-in enquiry form, which still works end to end.
- `calendlyUrl()` in `main.js` builds the URL: it passes the workshop's colours so
  the scheduler follows Dark/Light, and appends the chosen job as
  `utm_content` so that context reaches the Calendly booking record.
- The fallback also fires automatically if Calendly is blocked or has not
  finished loading, so a button never does nothing.
- The in-page form is still the *only* path for **sell-to-us valuations**
  (`data-action="open-sell"`) — that is not a booking and does not go through
  Calendly. The modal swaps its fields between the two audiences via
  `data-audience="client"` / `data-audience="seller"`.
- `assets.calendly.com` is loaded on every page (`widget.css` + `widget.js`).
  To avoid the third-party request on pages nobody books from, load it lazily on
  first click instead.

## Layout

```
index.html            Home — categories, booking steps, used bikes, reviews, contact
services.html         Full workshop menu with category / price / duration filters
services/             One page per job (25, generated from services-data.js)
bikes-for-sale.html   Pre-loved bike stock, filterable, with the warranty terms
sell-to-us.html       We buy bikes and parts — how it works, free valuation form
booking.html          How booking works — drop-off, deposits, parts and quotes
book-appointment.html Booking request page (holds the booking-widget embed)
bike-care-hub.html    Maintenance entry point, tool advice, when to bring it in
care/                 Maintenance guide + workshop terms, feedback & complaints
visit-us.html         Address, hours, getting here, accessibility
team.html             The mechanics
partials/             Shared header, footer, booking modal
assets/               CSS, JS, icons
```

## ⚠ Everything below is placeholder — confirm before go-live

This site was built as a working shell. None of the following is real:

- [ ] **Business name** — "Spoke &amp; Sprocket" is invented. It appears in the
      wordmark, every `<title>`, the footer legal block and `service()`'s `alt`
      text in `services-data.js`
- [ ] **Address** — Unit 4, Silbury Arcade, Central Milton Keynes, MK9 3AG
- [ ] **Phone and WhatsApp** — uses Ofcom's reserved 07700 900xxx fictional range
- [ ] **Email addresses** — `@spokeandsprocket.co.uk` is not a registered domain
- [ ] **Opening hours** in `config.js`
- [ ] **All labour prices and durations** in `services-data.js`
- [ ] **Every used bike in `USED_BIKES`** — twelve invented listings
- [ ] **Mechanic names, roles and contact details** in `team.html`
- [ ] **Customer reviews** on the homepage
- [ ] **Deposit amount** (£20) and cancellation window (48 hours)
- [ ] **Warranty terms** — three months on used bikes, seven-day workmanship fix
- [ ] **Company number and Cytech accreditation number** in `partials/footer.html`
- [ ] **Workshop photography** — every listing uses a generated placeholder
- [ ] **Calendly account** — `bookingUrl` in `config.js` points at a personal
      scheduling link (`calendly.com/hannanahmad12-i4z0`). Swap it for the
      workshop's own, and set the event name, duration and availability there.
- [ ] **Formspree endpoint** in `config.js` — used by the sell-to-us valuation
      form and the booking fallback; both show a demo confirmation until it is set
- [ ] **JotForm reviews widget** on the homepage still points at the original
      account's widget ID
