/* ===========================================================================
   CMS — the single data layer.
   ===========================================================================
   Google Sheet → Apps Script JSON → here → the existing globals → existing UI.

   There is exactly one network request per page load, made by this file. No
   other file fetches anything. Everything downstream keeps reading the same
   globals it always read (SERVICES, CATEGORIES, USED_BIKES, TICKER_MESSAGES,
   OPENING_HOURS, TEAM, LOCATIONS, CONFIG, SERVICE_DEFAULTS) — this layer
   overwrites those in place, so no component had to learn where data comes
   from.

   ── Why the globals are mutated rather than reassigned ───────────────────
   They are declared `const` in config.js / services-data.js. Arrays and objects
   declared `const` can still have their contents replaced, and doing it that
   way keeps every existing reference alive. Reassigning would have meant
   changing those declarations and hunting down every closure that captured the
   old value. Mutation is the smaller, safer change.

   ── Order of events ──────────────────────────────────────────────────────
   1. config.js and services-data.js define the FALLBACK content.
   2. This file runs synchronously and, if a fresh cached copy exists, applies
      it over the fallback — before any rendering happens.
   3. main.js renders on DOMContentLoaded. It is therefore always rendering
      real content: cache if we have it, fallback if we don't. There is never
      a blank or skeleton state, because there is never a moment with no data.
   4. This file then fetches the live sheet in the background. If it succeeds
      and differs, main.js quietly re-renders. If it fails, nothing happens and
      the visitor never learns there was a network request at all.
   =========================================================================== */

var CMS = (function () {
  'use strict';

  var CACHE_KEY     = 'sns-content';
  var CACHE_MS      = 12 * 60 * 1000;   // 12 minutes
  var SCHEMA        = 1;                // must match SCHEMA_VERSION in Code.gs
  var FETCH_TIMEOUT = 8000;

  /* Which service ids have a real services/<id>.html page. Snapshotted from the
     fallback set before anything overwrites it, because that set IS the list of
     pages that exist on disk. A service added in the sheet has no page, so its
     card links to booking instead of a URL that would 404. */
  var PAGE_IDS = (function () {
    var set = {};
    if (typeof SERVICES !== 'undefined') {
      SERVICES.forEach(function (s) { set[s.id] = true; });
    }
    return set;
  })();

  var state = { source: 'fallback', generated: null, warnings: [] };

  /* ---------- small helpers, shared with main.js ---------- */

  function text(v) { return v === null || v === undefined ? '' : String(v).trim(); }

  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    var n = Number(String(v).replace(/[£$€,\s]/g, ''));
    return isFinite(n) ? n : null;
  }

  function bool(v) {
    if (v === true) return true;
    if (typeof v === 'number') return v === 1;
    var s = text(v).toLowerCase();
    return s === 'true' || s === 'yes' || s === 'y' || s === '1';
  }

  function list(v) {
    if (Array.isArray(v)) return v.map(text).filter(Boolean);
    var s = text(v);
    return s ? s.split(/\s*[|·]\s*/).map(text).filter(Boolean) : [];
  }

  /* The server already rejects non-http(s) URLs. This repeats the check because
     a cached payload could have been written by an older, laxer server build,
     and because these values go straight into href and src attributes. */
  function url(v) {
    var s = text(v);
    return /^https?:\/\/[^\s]+$/i.test(s) ? s : '';
  }

  /* "+44 (0)7700 900123" is how a UK number is commonly written, and the
     bracketed trunk zero must not survive into a dialable or wa.me number —
     +44 0 7700… is not a real number. Dropping a parenthesised 0 is safe
     because it never carries meaning; no other digit is touched. */
  function dropTrunkZero(s) { return String(s).replace(/\(\s*0\s*\)/g, ''); }

  function telHref(phone) {
    var s = dropTrunkZero(text(phone)).replace(/[^\d+]/g, '');
    return s ? 'tel:' + s : '';
  }
  function mailHref(email) {
    var s = text(email);
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? 'mailto:' + s : '';
  }
  function waHref(v) {
    var s = text(v);
    if (/^https?:\/\//i.test(s)) return s;          // a full link was supplied
    var digits = dropTrunkZero(s).replace(/[^0-9]/g, '');
    return digits ? 'https://wa.me/' + digits : '';
  }

  /* Local calendar date, not UTC. A promotion that ends "today" should run to
     the end of the visitor's today, not to whenever UTC midnight lands. */
  function todayISO() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function withinDates(row) {
    var today = todayISO();
    var from = text(row.start_date), to = text(row.end_date);
    if (from && today < from) return false;
    if (to && today > to) return false;
    return true;
  }

  /* ---------- normalise: sheet shapes → the shapes the UI already speaks ---------- */

  function normService(r) {
    var name = text(r.name);
    var category = text(r.category);
    if (!name || !category) return null;               // the two the UI cannot do without
    var id = text(r.id) || name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    var image = url(r.image);
    var priceType = text(r.price_type).toLowerCase();
    if (['fixed', 'from', 'contact'].indexOf(priceType) === -1) priceType = '';

    var parts = text(r.parts).toLowerCase();
    if (['included', 'customer', 'none'].indexOf(parts) === -1) parts = 'none';

    return {
      id: id,
      name: name,
      title: name,
      category: category,
      price: num(r.price),
      priceType: priceType,
      duration: num(r.duration),
      // The UI's third state for parts is null, not the string 'none'.
      parts: parts === 'none' ? null : parts,
      partsOrder: bool(r.parts_order),
      sameDay: bool(r.same_day),
      featured: bool(r.featured),
      description: text(r.description),
      feats: list(r.features),
      prep: list(r.prep),
      aftercare: text(r.aftercare),
      images: image
        ? [image, image, image]
        : [placeholderImage(category, name, 0), placeholderImage(category, name, 1), placeholderImage(category, name, 2)],
      alt: name + ' at ' + (CONFIG.businessName || 'the workshop'),
      sortOrder: num(r.sort_order),
      hasPage: !!PAGE_IDS[id]
    };
  }

  function normCategory(r) {
    var name = text(r.name);
    if (!name) return null;
    return {
      name: name,
      slug: text(r.slug) || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      sortOrder: num(r.sort_order),
      blurb: text(r.blurb)
    };
  }

  function normBike(r) {
    var name = text(r.name);
    var price = num(r.price);
    if (!name || price === null) return null;          // the card formats price unconditionally
    return {
      id: text(r.id) || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      name: name,
      type: text(r.type) || 'Bike',
      size: text(r.size),
      price: price,
      year: num(r.year),
      gears: text(r.gears),
      condition: text(r.condition),
      note: text(r.note),
      image: url(r.image),
      sold: bool(r.sold),
      sortOrder: num(r.sort_order)
    };
  }

  function normTeam(r) {
    var name = text(r.name);
    if (!name) return null;
    return {
      id: text(r.id) || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      name: name,
      role: text(r.role),
      specialisms: list(r.specialisms),
      bio: text(r.bio),
      image: url(r.image),
      phone: text(r.phone),
      email: text(r.email),
      whatsapp: text(r.whatsapp),
      lead: bool(r.lead),
      sortOrder: num(r.sort_order)
    };
  }

  function normLocation(r) {
    var name = text(r.name), address = text(r.address);
    if (!name || !address) return null;
    return {
      id: text(r.id) || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      name: name,
      address: address,
      postcode: text(r.postcode),
      phone: text(r.phone),
      mapsQuery: text(r.maps_query) || (address + (text(r.postcode) ? ', ' + text(r.postcode) : ''))
    };
  }

  /* The Apps Script already sorts by sort_order, but the website must not
     depend on that: a payload could come from a cache written by an older
     build, or from a hand-made fixture. Sorting here makes display order a
     property of the data rather than of the transport. Blank sorts last, and
     ties keep sheet order because sort() is stable. */
  function bySortOrder(a, b) {
    var x = a.sortOrder === null || a.sortOrder === undefined ? Infinity : a.sortOrder;
    var y = b.sortOrder === null || b.sortOrder === undefined ? Infinity : b.sortOrder;
    return x - y;
  }

  /* A malformed row is dropped on its own. One bad line in a spreadsheet must
     never cost the visitor the whole page. */
  function mapRows(rows, fn) {
    if (!Array.isArray(rows)) return [];
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (!row || typeof row !== 'object') continue;
      // active is filtered server-side, but a cached payload from an older
      // build might still carry it, so honour it when present.
      if (row.hasOwnProperty('active') && !bool(row.active)) continue;
      try {
        var mapped = fn(row);
        if (mapped) out.push(mapped);
      } catch (err) {
        console.warn('[CMS] Skipped a malformed row:', err, row);
      }
    }
    return out;
  }

  function normalise(payload) {
    if (!payload || typeof payload !== 'object') return null;

    var promos = Array.isArray(payload.promotions) ? payload.promotions : [];
    var live = promos.filter(function (p) {
      return p && (!p.hasOwnProperty('active') || bool(p.active)) && withinDates(p);
    });

    var popupRow = live.filter(function (p) { return text(p.type).toLowerCase() === 'popup'; })[0];

    return {
      services:   mapRows(payload.services, normService).sort(bySortOrder),
      categories: mapRows(payload.categories, normCategory).sort(bySortOrder),
      bikes:      mapRows(payload.bikes, normBike).sort(bySortOrder),
      team:       mapRows(payload.team, normTeam).sort(bySortOrder),
      locations:  mapRows(payload.locations, normLocation),
      marquee:    live.filter(function (p) { return text(p.type).toLowerCase() === 'marquee'; })
                      .map(function (p) { return text(p.text); })
                      .filter(Boolean),
      popup: popupRow ? {
        title: text(popupRow.title),
        text: text(popupRow.text),
        buttonText: text(popupRow.button_text),
        // book:<id> is an action, not a destination; anything else must be a
        // real http(s) link or it is dropped.
        action: /^book:[a-z0-9-]+$/i.test(text(popupRow.button_url))
          ? text(popupRow.button_url).toLowerCase()
          : url(popupRow.button_url)
      } : null,
      business: (payload.business && typeof payload.business === 'object') ? payload.business : {}
    };
  }

  /* ---------- apply: overwrite the globals in place ---------- */

  function replaceArray(target, items) {
    if (!Array.isArray(target) || !items || !items.length) return false;
    target.length = 0;
    for (var i = 0; i < items.length; i++) target.push(items[i]);
    return true;
  }

  function applyBusiness(biz) {
    if (!biz) return;
    var set = function (key, value) { if (text(value)) CONFIG[key] = text(value); };

    set('businessName', biz.business_name);
    set('legalName', biz.legal_name);
    set('companyNumber', biz.company_number);
    set('accreditationNumber', biz.accreditation_number);
    set('insurer', biz.insurer);
    set('email', biz.email);
    set('emailFeedback', biz.email_feedback);
    set('mapsQuery', biz.maps_query);
    set('introText', biz.intro_text);

    if (text(biz.phone)) {
      CONFIG.phone = text(biz.phone);                 // as the owner wants it shown
      CONFIG.phoneHref = telHref(biz.phone);          // dialable form, derived
    }
    if (text(biz.whatsapp)) CONFIG.whatsapp = waHref(biz.whatsapp);

    // Social links are opt-in: a blank cell means "render no icon", so an empty
    // value must be able to clear a previously set one.
    if (biz.hasOwnProperty('instagram')) CONFIG.instagram = url(biz.instagram);
    if (biz.hasOwnProperty('facebook'))  CONFIG.facebook  = url(biz.facebook);
    if (text(biz.booking_url)) CONFIG.bookingUrl = url(biz.booking_url);

    if (text(biz.address)) {
      var street = text(biz.address);
      var pc = text(biz.postcode);
      CONFIG.address = pc ? street + ', ' + pc : street;
      CONFIG.postcode = pc;

      // Stacked address: everything up to the town on one line, the town on
      // the next, the postcode on the last. Splitting on every comma instead
      // would break "Unit 4, Silbury Arcade" across two lines, which is not
      // how the page reads today.
      var parts = street.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
      var lines = [];
      if (parts.length > 2)      lines.push(parts.slice(0, -1).join(', '));
      else if (parts.length)     lines.push(parts[0]);
      if (parts.length > 1)      lines.push(parts[parts.length - 1]);
      if (pc)                    lines.push(pc);
      CONFIG.addressLines = lines;
      if (!text(biz.maps_query)) CONFIG.mapsQuery = CONFIG.address;
    }

    var deposit = num(biz.deposit);
    if (deposit !== null && typeof SERVICE_DEFAULTS !== 'undefined') SERVICE_DEFAULTS.deposit = deposit;
    var hours = num(biz.cancellation_hours);
    if (hours !== null && typeof SERVICE_DEFAULTS !== 'undefined') SERVICE_DEFAULTS.cancellationHours = hours;
    var warranty = num(biz.used_bike_warranty_months);
    if (warranty !== null) CONFIG.usedBikeWarrantyMonths = warranty;

    // Opening hours only move as a complete set. A partial overwrite would
    // leave some days from the sheet and some from the fallback, which is worse
    // than either on its own.
    var days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
    var supplied = days.filter(function (d) { return text(biz['opening_' + d]); });
    if (supplied.length === 7 && typeof OPENING_HOURS !== 'undefined') {
      OPENING_HOURS.forEach(function (row, i) { row.hours = text(biz['opening_' + days[i]]); });
    } else if (supplied.length) {
      console.warn('[CMS] Opening hours ignored: ' + supplied.length + '/7 days set in the Business tab.');
    }
  }

  function apply(model) {
    if (!model) return;

    applyBusiness(model.business);   // first: services read CONFIG.businessName for alt text

    replaceArray(typeof SERVICES !== 'undefined' ? SERVICES : null, model.services);
    replaceArray(typeof USED_BIKES !== 'undefined' ? USED_BIKES : null, model.bikes);
    replaceArray(typeof TEAM !== 'undefined' ? TEAM : null, model.team);
    replaceArray(typeof LOCATIONS !== 'undefined' ? LOCATIONS : null, model.locations);
    replaceArray(typeof TICKER_MESSAGES !== 'undefined' ? TICKER_MESSAGES : null, model.marquee);

    // Categories the menu has no services for would render an empty tile, so
    // only keep the ones actually in use — the same rule categoryList() applies.
    if (typeof CATEGORIES !== 'undefined' && model.categories.length) {
      var used = {};
      (model.services.length ? model.services : SERVICES).forEach(function (s) { used[s.category] = true; });
      var keep = model.categories.filter(function (c) { return used[c.name]; });
      replaceArray(CATEGORIES, keep.length ? keep : model.categories);
    }

    if (model.popup && typeof PROMO_POPUP !== 'undefined') {
      PROMO_POPUP.title = model.popup.title || PROMO_POPUP.title;
      PROMO_POPUP.text = model.popup.text || PROMO_POPUP.text;
      PROMO_POPUP.buttonText = model.popup.buttonText || PROMO_POPUP.buttonText;
      PROMO_POPUP.action = model.popup.action || '';
      PROMO_POPUP.hidden = false;
    } else if (typeof PROMO_POPUP !== 'undefined' && model.popup === null) {
      // Every popup row switched off, or dated out. Hide the widget rather than
      // falling back to a promotion the owner deliberately retired.
      PROMO_POPUP.hidden = true;
    }
  }

  /* ---------- cache ---------- */

  function readCache() {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var entry = JSON.parse(raw);
      if (!entry || entry.schema !== SCHEMA) return null;         // payload shape changed
      if (Date.now() - entry.at > CACHE_MS) return null;          // stale
      return entry.payload;
    } catch (err) {
      // Private mode, disabled storage, quota, corrupt JSON — all the same to
      // us: there is no usable cache. Never fatal.
      console.warn('[CMS] Cache unavailable:', err && err.message ? err.message : err);
      return null;
    }
  }

  function writeCache(payload) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ schema: SCHEMA, at: Date.now(), payload: payload }));
    } catch (err) {
      console.warn('[CMS] Could not write cache:', err && err.message ? err.message : err);
    }
  }

  function clearCache() {
    try { localStorage.removeItem(CACHE_KEY); } catch (err) { /* nothing to do */ }
  }

  /* ---------- network ---------- */

  function fetchContent() {
    if (!CONTENT_API) return Promise.reject(new Error('No CONTENT_API configured'));

    // AbortController keeps a hanging request from leaving the page on stale
    // data indefinitely. Older browsers just wait; they still get the fallback.
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, FETCH_TIMEOUT) : null;

    return fetch(CONTENT_API, {
      method: 'GET',
      // Apps Script answers /exec with a 302 to googleusercontent; following it
      // is required, and is the default.
      redirect: 'follow',
      cache: 'no-store',
      signal: controller ? controller.signal : undefined
    }).then(function (res) {
      if (timer) clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var type = res.headers.get('content-type') || '';
      // A restricted or undeployed web app answers 200 with a Google sign-in
      // page. Catching it here turns a confusing JSON.parse error into a clear
      // one, and the site still falls back cleanly.
      if (type.indexOf('json') === -1) {
        return res.text().then(function (body) {
          if (/<!doctype html|<html/i.test(body.slice(0, 200))) {
            throw new Error('Endpoint returned HTML, not JSON — the web app is probably not deployed with access set to "Anyone".');
          }
          return JSON.parse(body);
        });
      }
      return res.json();
    }).catch(function (err) {
      if (timer) clearTimeout(timer);
      throw err;
    });
  }

  /* ---------- public API ---------- */

  /* Runs synchronously at script load, before anything renders, so the first
     paint already uses cached content. */
  function boot() {
    var cached = readCache();
    if (!cached) return;
    var model = normalise(cached);
    if (!model || !model.services.length) return;   // unusable cache; keep fallback
    apply(model);
    state.source = 'cache';
    state.generated = cached.generated || null;
  }

  /* Fetches the live sheet and calls onUpdate() if anything was applied.
     Always resolves — a failure here is not the visitor's problem. */
  function refresh(onUpdate) {
    return fetchContent().then(function (payload) {
      if (!payload || payload.ok === false) {
        throw new Error('Endpoint reported ' + (payload && payload.error ? payload.error : 'no usable content'));
      }
      var model = normalise(payload);
      if (!model || !model.services.length) throw new Error('Payload contained no usable services');

      apply(model);
      writeCache(payload);
      state.source = 'network';
      state.generated = payload.generated || null;
      state.warnings = Array.isArray(payload.warnings) ? payload.warnings : [];

      if (state.warnings.length) {
        console.warn('[CMS] Sheet warnings (' + state.warnings.length + '):');
        state.warnings.forEach(function (w) { console.warn('  • ' + w); });
      }
      console.info('[CMS] Live content loaded — ' + model.services.length + ' services, ' +
        model.bikes.length + ' bikes, ' + model.team.length + ' team, generated ' + state.generated);

      if (typeof onUpdate === 'function') onUpdate(state);
      return state;
    }).catch(function (err) {
      // The visitor sees nothing. They are already looking at cached or
      // fallback content, which is real content, not an error state.
      console.warn('[CMS] Live content unavailable, using ' + state.source + ' data. Reason: ' +
        (err && err.message ? err.message : err));
      return state;
    });
  }

  return {
    boot: boot,
    refresh: refresh,
    clearCache: clearCache,
    state: state,
    // shared helpers, so main.js builds links the same way this file does
    telHref: telHref,
    mailHref: mailHref,
    waHref: waHref,
    url: url,
    text: text
  };
})();

/* Apply cached content immediately — before DOMContentLoaded, before any
   render. This is what removes the need for a loading state. */
CMS.boot();
