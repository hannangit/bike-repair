/**
 * ============================================================================
 * Spoke & Sprocket — website content API
 * ============================================================================
 * Serves the content spreadsheet to the website as read-only JSON.
 *
 *   Google Sheet  →  this script  →  JSON  →  assets/js/main.js
 *
 * Design rules this file sticks to, and why:
 *
 *   1. READ-ONLY. There is no doPost(). Nothing here can write to the sheet.
 *   2. NO PARAMETERS. doGet() ignores the query string completely. The frontend
 *      cannot name a tab, a range or a spreadsheet — the tab list below is the
 *      only thing this script will ever read. That is what stops a public
 *      endpoint from becoming an arbitrary spreadsheet reader.
 *   3. NO CREDENTIALS LEAVE THE SERVER. The web app runs as *you*; the
 *      spreadsheet itself stays private. Visitors receive rendered JSON, never
 *      a token, a sheet ID or a Google API key.
 *   4. INACTIVE ROWS NEVER LEAVE THE SERVER. active = FALSE rows are dropped
 *      here, not in the browser, so drafts and retired prices are not sitting
 *      in the page source waiting to be read.
 *   5. ALWAYS VALID JSON. Even a total failure returns a parseable body with
 *      ok:false, so the website's fallback path is a clean decision rather than
 *      a JSON.parse exception.
 *
 * SETUP — see README.md in this folder.
 * ============================================================================
 */

var SETTINGS = {
  // Leave blank when this script is bound to the spreadsheet (Extensions →
  // Apps Script from inside the sheet). Set a spreadsheet ID only if the
  // script lives standalone.
  SPREADSHEET_ID: '',

  // Server-side cache. Keeps us well inside Apps Script's read quota when the
  // site gets busy: the sheet is read at most once every CACHE_SECONDS however
  // many visitors arrive. The browser caches separately, for longer.
  CACHE_SECONDS: 300,

  // Bump this when the payload shape changes. The website stores it alongside
  // its cached copy and throws that copy away when the number moves, which
  // saves waiting out the browser cache after a deploy.
  SCHEMA_VERSION: 1
};

/**
 * The whitelist. A tab not named here is unreachable, and a column not named
 * here is never emitted — so an owner can add a private working column to any
 * tab (costs, supplier notes, reminders) and it will not be published.
 *
 * types:  text · number · bool · list · url · link · date · digits
 */
var TABS = [
  {
    tab: 'Services', key: 'services', required: ['id', 'name', 'category'],
    fields: {
      id: 'text', name: 'text', category: 'text', description: 'text',
      price: 'number', price_type: 'text', duration: 'number', parts: 'text',
      same_day: 'bool', parts_order: 'bool',
      features: 'list', prep: 'list', aftercare: 'text',
      image: 'url', featured: 'bool', sort_order: 'number'
    }
  },
  {
    tab: 'Categories', key: 'categories', required: ['id', 'name'],
    fields: {
      id: 'text', name: 'text', slug: 'text', blurb: 'text',
      sort_order: 'number'
    }
  },
  {
    // price is required: the sale-floor card formats it unconditionally, so a
    // blank would render as "£null" rather than degrading to anything sensible.
    tab: 'Bikes', key: 'bikes', required: ['id', 'name', 'price'],
    fields: {
      id: 'text', name: 'text', type: 'text', size: 'text', price: 'number',
      year: 'number', gears: 'text', condition: 'text', note: 'text',
      image: 'url', sold: 'bool', sort_order: 'number'
    }
  },
  {
    tab: 'Promotions', key: 'promotions', required: ['id', 'type', 'text'],
    fields: {
      id: 'text', type: 'text', title: 'text', text: 'text',
      button_text: 'text', button_url: 'link',
      start_date: 'date', end_date: 'date'
    }
  },
  {
    tab: 'Team', key: 'team', required: ['id', 'name'],
    fields: {
      id: 'text', name: 'text', role: 'text', specialisms: 'list',
      bio: 'text', image: 'url', phone: 'text', email: 'text',
      whatsapp: 'digits', lead: 'bool', location: 'text',
      booking_url: 'url', sort_order: 'number'
    }
  },
  {
    tab: 'Locations', key: 'locations', required: ['id', 'name', 'address'],
    fields: {
      id: 'text', name: 'text', address: 'text', postcode: 'text',
      phone: 'text', maps_query: 'text', booking_url: 'url'
    }
  }
];

/* Business is key/value rather than a row table, so it is handled separately. */
var BUSINESS_TAB = 'Business';

/* Keys whose values are URLs and therefore get scheme-checked. */
var BUSINESS_URL_KEYS = ['booking_url', 'instagram', 'facebook'];
/* Keys reduced to digits, so the site can build a wa.me link from them. */
var BUSINESS_DIGIT_KEYS = ['whatsapp'];


/* ========================================================================
   ENTRY POINT
   ======================================================================== */

/**
 * The only public surface. `e` is deliberately unused: accepting a parameter
 * here would be the first step towards accepting a sheet name.
 */
function doGet(e) {
  try {
    return json_(buildPayloadCached_());
  } catch (err) {
    // Without this catch, Apps Script answers with an HTML error page, the
    // browser's JSON.parse throws, and the failure looks like a network fault
    // instead of what it is. Log the detail server-side; tell the client only
    // that there is nothing usable here.
    console.error('doGet failed: ' + (err && err.stack ? err.stack : err));
    return json_({
      ok: false,
      error: 'content_unavailable',
      generated: new Date().toISOString(),
      schema_version: SETTINGS.SCHEMA_VERSION,
      services: [], categories: [], bikes: [],
      promotions: [], team: [], locations: [], business: {}
    });
  }
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}


/* ========================================================================
   PAYLOAD
   ======================================================================== */

function buildPayloadCached_() {
  var cached = cacheGet_('payload');
  if (cached) {
    try { return JSON.parse(cached); }
    catch (err) { console.warn('Discarding unparseable cache entry.'); }
  }
  var payload = buildPayload_();
  cachePut_('payload', JSON.stringify(payload), SETTINGS.CACHE_SECONDS);
  return payload;
}

function buildPayload_() {
  var ss = SETTINGS.SPREADSHEET_ID
    ? SpreadsheetApp.openById(SETTINGS.SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();

  if (!ss) throw new Error('No spreadsheet. Bind the script to the sheet, or set SPREADSHEET_ID.');

  var payload = {
    ok: true,
    generated: new Date().toISOString(),
    schema_version: SETTINGS.SCHEMA_VERSION,
    warnings: []
  };

  TABS.forEach(function (spec) {
    var result = readTable_(ss, spec);
    payload[spec.key] = result.rows;
    result.warnings.forEach(function (w) { payload.warnings.push(w); });
  });

  var biz = readBusiness_(ss);
  payload.business = biz.values;
  biz.warnings.forEach(function (w) { payload.warnings.push(w); });

  // Warnings are for you, not for customers. They surface a missing tab or a
  // malformed row in the JSON and the execution log without ever reaching the
  // page — the site just carries on with what it did get.
  if (payload.warnings.length) {
    console.warn(payload.warnings.length + ' content warning(s): ' + payload.warnings.join(' | '));
  }
  return payload;
}


/* ========================================================================
   READING
   ======================================================================== */

/**
 * A missing tab is a warning, not an exception. Losing the Team sheet should
 * cost you the team page, not the whole website.
 */
function readTable_(ss, spec) {
  var warnings = [];
  var sheet = ss.getSheetByName(spec.tab);
  if (!sheet) {
    warnings.push('Tab "' + spec.tab + '" not found — skipped.');
    return { rows: [], warnings: warnings };
  }

  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return { rows: [], warnings: warnings };

  var header = values[0].map(normaliseHeader_);
  var missing = spec.required.filter(function (c) { return header.indexOf(c) === -1; });
  if (missing.length) {
    warnings.push('Tab "' + spec.tab + '" is missing required column(s): ' + missing.join(', ') + ' — skipped.');
    return { rows: [], warnings: warnings };
  }
  var activeCol = header.indexOf('active');

  var rows = [];
  var seen = {};

  for (var r = 1; r < values.length; r++) {
    var raw = values[r];
    if (isBlankRow_(raw)) continue;                       // blank spacer rows

    // active is opt-in: a row with no active column at all is treated as live,
    // but an empty active cell is not. Blank means "not ready yet".
    if (activeCol !== -1 && !toBool_(raw[activeCol])) continue;

    var row = {};
    var ok = true;

    Object.keys(spec.fields).forEach(function (field) {
      var i = header.indexOf(field);
      row[field] = i === -1 ? castEmpty_(spec.fields[field])
                            : cast_(raw[i], spec.fields[field]);
    });

    spec.required.forEach(function (field) {
      if (row[field] === '' || row[field] === null || row[field] === undefined) {
        warnings.push(spec.tab + ' row ' + (r + 1) + ': missing "' + field + '" — row skipped.');
        ok = false;
      }
    });
    if (!ok) continue;

    // A duplicate id silently overwrites the first row in most consumers, and
    // the owner would never know which one won. Drop it and say so.
    if (row.id) {
      if (seen[row.id]) {
        warnings.push(spec.tab + ' row ' + (r + 1) + ': duplicate id "' + row.id + '" — row skipped.');
        continue;
      }
      seen[row.id] = true;
    }
    rows.push(row);
  }

  // Sorted here so every consumer gets the owner's intended order without
  // having to re-implement the rule. Blank sort_order sorts last.
  if (Object.keys(spec.fields).indexOf('sort_order') !== -1) {
    rows.sort(function (a, b) {
      var x = a.sort_order === null ? Infinity : a.sort_order;
      var y = b.sort_order === null ? Infinity : b.sort_order;
      return x - y;
    });
  }
  return { rows: rows, warnings: warnings };
}

function readBusiness_(ss) {
  var warnings = [];
  var out = {};
  var sheet = ss.getSheetByName(BUSINESS_TAB);
  if (!sheet) {
    warnings.push('Tab "' + BUSINESS_TAB + '" not found — skipped.');
    return { values: out, warnings: warnings };
  }

  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return { values: out, warnings: warnings };

  var header = values[0].map(normaliseHeader_);
  var keyCol = header.indexOf('key');
  var valCol = header.indexOf('value');
  if (keyCol === -1 || valCol === -1) {
    warnings.push('Tab "' + BUSINESS_TAB + '" needs "key" and "value" columns — skipped.');
    return { values: out, warnings: warnings };
  }

  for (var r = 1; r < values.length; r++) {
    var key = normaliseHeader_(values[r][keyCol]);
    if (!key) continue;                                   // blank row
    if (out.hasOwnProperty(key)) {
      warnings.push(BUSINESS_TAB + ' row ' + (r + 1) + ': duplicate key "' + key + '" — first one wins.');
      continue;
    }
    var value = values[r][valCol];

    if (BUSINESS_DIGIT_KEYS.indexOf(key) !== -1)      value = cast_(value, 'digits');
    else if (BUSINESS_URL_KEYS.indexOf(key) !== -1)   value = cast_(value, 'url');
    else                                              value = cast_(value, 'text');

    // A blank value is a deliberate instruction, not an oversight: the site
    // reads an empty instagram as "render no Instagram icon". Keep the key.
    out[key] = value;
  }
  return { values: out, warnings: warnings };
}


/* ========================================================================
   CASTING
   ======================================================================== */

/** "Sort Order", " sort_order ", "Sort-Order" all become "sort_order". */
function normaliseHeader_(v) {
  return String(v === null || v === undefined ? '' : v)
    .replace(/\u00A0/g, ' ')    // sheets loves a non-breaking space
    .trim().toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '');
}

function isBlankRow_(row) {
  for (var i = 0; i < row.length; i++) {
    if (String(row[i] === null || row[i] === undefined ? '' : row[i]).trim() !== '') return false;
  }
  return true;
}

function castEmpty_(type) {
  if (type === 'number') return null;
  if (type === 'bool')   return false;
  if (type === 'list')   return [];
  return '';
}

function cast_(value, type) {
  switch (type) {
    case 'number': return toNumber_(value);
    case 'bool':   return toBool_(value);
    case 'list':   return toList_(value);
    case 'url':    return toUrl_(value, false);
    case 'link':   return toUrl_(value, true);
    case 'date':   return toDate_(value);
    case 'digits': return toText_(value).replace(/[^0-9]/g, '');
    default:       return toText_(value);
  }
}

function toText_(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return toDate_(v);
  // Strip control characters. They are invisible in the sheet, survive a copy
  // and paste from anywhere, and break JSON consumers in confusing ways.
  return String(v).replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\u00A0/g, ' ').trim();
}

/**
 * Blank stays null rather than becoming 0, because on this site 0 is a real
 * price — the free safety check — and "no price" means "on quote". Collapsing
 * the two would turn every priceless row into a £0 row.
 */
function toNumber_(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  var cleaned = String(v).replace(/[£$€,\s]/g, '');
  if (cleaned === '') return null;
  var n = Number(cleaned);
  return isFinite(n) ? n : null;
}

/** Handles real checkboxes, typed TRUE/FALSE, and the yes/no people type. */
function toBool_(v) {
  if (v === true) return true;
  if (v === false || v === null || v === undefined) return false;
  if (typeof v === 'number') return v === 1;
  var s = String(v).trim().toLowerCase();
  return s === 'true' || s === 'yes' || s === 'y' || s === '1';
}

/** Pipe-separated, and · too, because that is what the team specialisms use. */
function toList_(v) {
  var s = toText_(v);
  if (!s) return [];
  return s.split(/\s*[|·]\s*/)
          .map(function (x) { return x.trim(); })
          .filter(function (x) { return x !== ''; });
}

/**
 * Scheme whitelist. Everything here ends up in an href, so a `javascript:` or
 * `data:` value typed into the sheet — by accident or by someone who should not
 * have edit access — would be a script injection with the owner's own hands on
 * the keyboard. Anything not plainly http(s) is dropped.
 *
 * allowBook lets Promotions use `book:<service-id>`, which the site turns into
 * "open the booking form for that job" rather than a navigation.
 */
function toUrl_(v, allowBook) {
  var s = toText_(v);
  if (!s) return '';
  if (allowBook && /^book:[a-z0-9][a-z0-9-]*$/i.test(s)) return s.toLowerCase();
  if (/^https?:\/\/[^\s]+$/i.test(s)) return s;
  console.warn('Rejected non-http(s) URL from the sheet: ' + s.slice(0, 80));
  return '';
}

/** Always YYYY-MM-DD, read in the spreadsheet's own timezone. */
function toDate_(v) {
  if (!v) return '';
  if (v instanceof Date) {
    if (isNaN(v.getTime())) return '';
    return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  var s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  var d = new Date(s);
  return isNaN(d.getTime()) ? '' : Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}


/* ========================================================================
   CACHE
   A single CacheService entry caps at 100KB and the payload will pass that as
   the menu grows, so it is stored in chunks under a manifest key. Cache misses
   are always safe — worst case we read the sheet again.
   ======================================================================== */

var CACHE_CHUNK = 90 * 1024;

function cacheGet_(name) {
  try {
    var cache = CacheService.getScriptCache();
    var manifest = cache.get(name + ':n');
    if (!manifest) return null;
    var n = Number(manifest);
    if (!isFinite(n) || n < 1) return null;

    var keys = [];
    for (var i = 0; i < n; i++) keys.push(name + ':' + i);
    var parts = cache.getAll(keys);

    var out = '';
    for (var j = 0; j < n; j++) {
      var part = parts[name + ':' + j];
      if (part === null || part === undefined) return null;   // partial expiry
      out += part;
    }
    return out;
  } catch (err) {
    console.warn('Cache read failed, falling through to the sheet: ' + err);
    return null;
  }
}

function cachePut_(name, value, seconds) {
  try {
    var cache = CacheService.getScriptCache();
    var chunks = [];
    for (var i = 0; i < value.length; i += CACHE_CHUNK) {
      chunks.push(value.substring(i, i + CACHE_CHUNK));
    }
    var map = {};
    for (var j = 0; j < chunks.length; j++) map[name + ':' + j] = chunks[j];
    cache.putAll(map, seconds);
    // Written last, so a half-written cache can never be read as complete.
    cache.put(name + ':n', String(chunks.length), seconds);
  } catch (err) {
    console.warn('Cache write failed (harmless): ' + err);
  }
}

/** Run from the editor after editing the sheet if you cannot wait 5 minutes. */
function clearCache() {
  try {
    var cache = CacheService.getScriptCache();
    var manifest = cache.get('payload:n');
    var keys = ['payload:n'];
    var n = Number(manifest || 0);
    for (var i = 0; i < n; i++) keys.push('payload:' + i);
    cache.removeAll(keys);
    console.log('Cache cleared.');
  } catch (err) {
    console.error('Could not clear cache: ' + err);
  }
}


/* ========================================================================
   TESTING — run these from the Apps Script editor before you deploy.
   ======================================================================== */

/**
 * Reads the sheet, bypassing the cache, and prints a summary plus every
 * warning. If this looks right, the website will look right.
 */
function testPayload() {
  var p = buildPayload_();
  console.log('ok:              ' + p.ok);
  console.log('generated:       ' + p.generated);
  console.log('schema_version:  ' + p.schema_version);
  console.log('services:        ' + p.services.length);
  console.log('categories:      ' + p.categories.length);
  console.log('bikes:           ' + p.bikes.length);
  console.log('promotions:      ' + p.promotions.length +
              '  (marquee ' + p.promotions.filter(function (x) { return x.type === 'marquee'; }).length +
              ', popup ' + p.promotions.filter(function (x) { return x.type === 'popup'; }).length + ')');
  console.log('team:            ' + p.team.length);
  console.log('locations:       ' + p.locations.length);
  console.log('business keys:   ' + Object.keys(p.business).length);
  console.log('payload size:    ' + Math.round(JSON.stringify(p).length / 1024) + ' KB');

  if (p.warnings.length) {
    console.warn('--- ' + p.warnings.length + ' warning(s) ---');
    p.warnings.forEach(function (w) { console.warn('  ' + w); });
  } else {
    console.log('No warnings. Every row parsed cleanly.');
  }
  return p;
}

/**
 * Checks the things that are easy to get wrong when filling the sheet in by
 * hand, and that would otherwise only show up as a quiet gap on the website.
 */
function testIntegrity() {
  var p = buildPayload_();
  var problems = [];

  var categoryNames = p.categories.map(function (c) { return c.name; });
  p.services.forEach(function (s) {
    if (categoryNames.indexOf(s.category) === -1) {
      problems.push('Service "' + s.id + '" uses category "' + s.category + '", which is not an active row in Categories.');
    }
    if (['fixed', 'from', 'contact', ''].indexOf(String(s.price_type)) === -1) {
      problems.push('Service "' + s.id + '" has price_type "' + s.price_type + '" (expected fixed, from or contact).');
    }
    if (s.price_type !== 'contact' && s.price === null) {
      problems.push('Service "' + s.id + '" has no price but is not price_type "contact".');
    }
    if (['included', 'customer', 'none', ''].indexOf(String(s.parts)) === -1) {
      problems.push('Service "' + s.id + '" has parts "' + s.parts + '" (expected included, customer or none).');
    }
  });

  // The website hides the duration filter unless every service has one, so a
  // single blank cell here quietly removes a filter from the menu page.
  var noDuration = p.services.filter(function (s) { return s.duration === null; });
  if (noDuration.length) {
    problems.push(noDuration.length + ' service(s) have no duration — the "Time available" filter will hide itself. Missing: ' +
      noDuration.map(function (s) { return s.id; }).join(', '));
  }

  p.promotions.forEach(function (pr) {
    if (['marquee', 'popup', 'banner'].indexOf(pr.type) === -1) {
      problems.push('Promotion "' + pr.id + '" has type "' + pr.type + '" (expected marquee, popup or banner).');
    }
    if (pr.type === 'banner') {
      problems.push('Promotion "' + pr.id + '" is type "banner" — accepted, but this site has no banner component, so it will not appear.');
    }
    if (pr.start_date && pr.end_date && pr.start_date > pr.end_date) {
      problems.push('Promotion "' + pr.id + '" ends before it starts.');
    }
  });
  if (!p.promotions.filter(function (x) { return x.type === 'marquee'; }).length) {
    problems.push('No active marquee promotions — the announcement bar will be hidden.');
  }

  if (!p.team.filter(function (t) { return t.lead; }).length && p.team.length) {
    problems.push('No team member is marked lead — the owner card will be empty.');
  }
  if (!p.locations.length) {
    problems.push('No active locations — the site will fall back to the address in the Business tab.');
  }

  ['business_name', 'phone', 'email', 'whatsapp'].forEach(function (k) {
    if (!p.business[k]) problems.push('Business key "' + k + '" is missing or blank.');
  });
  if (p.business.whatsapp && !/^\d{8,15}$/.test(p.business.whatsapp)) {
    problems.push('Business "whatsapp" should be digits only in international format, e.g. 447700900123.');
  }

  if (problems.length) {
    console.warn('--- ' + problems.length + ' issue(s) ---');
    problems.forEach(function (x) { console.warn('  ' + x); });
  } else {
    console.log('Integrity checks passed.');
  }
  return problems;
}
