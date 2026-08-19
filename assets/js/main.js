/* Shared site behaviour: navigation, the service menu search, the ServiceCard
   component, the booking / sell-to-us modal, tabs and the entry transition.
   All event listeners are bound here — no inline handlers in the HTML. */

/* ---------- Escaping ----------
   Card markup is assembled as HTML strings, and the values in it now come from
   a spreadsheet rather than from this repository. Anything interpolated into
   that markup goes through here first, so a stray `<` in a service description
   renders as a `<` instead of opening a tag — and a deliberate one cannot
   inject anything. Plain-text updates elsewhere use textContent and need no
   escaping at all; this is only for the string-built components. */
function esc(v) {
  return String(v === null || v === undefined ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/* ---------- Category mood theming ----------
   Servicing, wheels, gears, e-bikes and the used-bike floor each carry their own accent.
   Set on <body> so a filtered menu or a service page picks up its own colour. */
function setCategory(slug) {
  if (slug) document.body.setAttribute('data-category', slug);
  else document.body.removeAttribute('data-category');
}

/* ---------- Entry transition ---------- */
function initIntro() {
  const overlay = document.getElementById('intro-loader');
  const root = document.documentElement;
  if (!overlay || !root.classList.contains('intro-active')) return;

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hold = reduce ? 300 : 2000;
  const fade = reduce ? 0 : 800;      // matches the CSS transition duration

  setTimeout(() => {
    overlay.classList.add('fade-out');
    try { sessionStorage.setItem('introShown', 'true'); } catch (e) { /* private mode */ }
    setTimeout(() => { root.classList.remove('intro-active'); overlay.remove(); }, fade);
  }, hold);
}

/* ---------- Colour theme (Light / Dark) ----------
   LIGHT is the default and lives in the bare :root, so only "dark" ever sets
   the attribute. A script in each page head applies the saved choice before
   first paint, otherwise a dark-theme visitor gets a white flash on every
   load. */
function applyTheme(name) {
  const root = document.documentElement;
  if (name === "dark") root.dataset.theme = "dark";
  else delete root.dataset.theme;
  try { localStorage.setItem("sns-theme", name); } catch (e) { /* private mode */ }
  document.querySelectorAll('[data-theme-set]').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.themeSet === name));
  });
}
function initTheme() {
  const current = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  document.querySelectorAll('[data-theme-set]').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.themeSet === current));
    b.addEventListener('click', () => applyTheme(b.dataset.themeSet));
  });
}

/* ---------- Tabs ----------
   Markup: .tabs > .tablist > button[data-tab="id"] , then .tab-panel[data-panel="id"].
   Honours a #hash matching a tab key so other pages can deep-link into a panel. */
function initTabs() {
  document.querySelectorAll('.tabs').forEach(group => {
    const btns = [...group.querySelectorAll('[data-tab]')];
    const panels = [...group.querySelectorAll('[data-panel]')];
    if (!btns.length) return;

    const select = key => {
      btns.forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === key)));
      panels.forEach(p => { p.hidden = p.dataset.panel !== key; });
    };
    btns.forEach((b, i) => {
      b.addEventListener('click', () => select(b.dataset.tab));
      b.addEventListener('keydown', e => {
        const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!dir) return;
        e.preventDefault();
        const next = btns[(i + dir + btns.length) % btns.length];
        next.focus(); select(next.dataset.tab);
      });
    });
    const hash = decodeURIComponent(location.hash.replace('#', ''));
    const wanted = btns.find(b => b.dataset.tab === hash);
    select(wanted ? hash : btns[0].dataset.tab);
  });
}

/* ---------- Navigation ---------- */
/* Mobile drawer. Class-driven so it can animate, with the page behind it
   locked from scrolling while it is open. */
function setMenu(open) {
  const m = document.getElementById('mmenu');
  if (!m) return;
  const backdrop = document.getElementById('menu-backdrop');
  const burger = document.querySelector('.burger');
  m.classList.toggle('open', open);
  if (backdrop) backdrop.classList.toggle('open', open);
  if (burger) burger.setAttribute('aria-expanded', String(open));
  document.body.style.overflow = open ? 'hidden' : '';
  if (open) {
    const first = m.querySelector('.menu-close');
    if (first) first.focus();
  } else if (burger) {
    burger.focus();
  }
}
function menuIsOpen() {
  const m = document.getElementById('mmenu');
  return !!m && m.classList.contains('open');
}
function toggleMenu() { setMenu(!menuIsOpen()); }
function initMobileMenu() {
  const m = document.getElementById('mmenu');
  if (!m) return;
  // Any link tap inside the drawer should close it, including same-page anchors.
  m.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && menuIsOpen()) setMenu(false); });
  // Returning to desktop width must not leave the drawer stuck open.
  window.addEventListener('resize', () => { if (window.innerWidth > 992 && menuIsOpen()) setMenu(false); });
}
function closeAllDropdowns() {
  document.querySelectorAll('.nav-item.open').forEach(i => {
    i.classList.remove('open');
    const b = i.querySelector('.nav-toggle');
    if (b) b.setAttribute('aria-expanded', 'false');
  });
}
function initNav() {
  document.querySelectorAll('.nav-item .nav-toggle').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const item = btn.closest('.nav-item');
      const wasOpen = item.classList.contains('open');
      closeAllDropdowns();
      if (!wasOpen) { item.classList.add('open'); btn.setAttribute('aria-expanded', 'true'); }
    });
  });
  document.addEventListener('click', closeAllDropdowns);
}

/* ---------- Inline SVG icon injection (replaces per-page inline scripts) ---------- */
function initIcons() {
  document.querySelectorAll('[data-icon]').forEach(el => {
    if (el.dataset.iconDone) return;
    el.innerHTML = icon(el.dataset.icon, +el.dataset.iconSize || undefined);
    el.dataset.iconDone = '1';
  });
}

/* ---------- Opening hours (rendered wherever [data-hours] appears) ---------- */
function initHours() {
  const targets = document.querySelectorAll('[data-hours]');
  if (!targets.length) return;
  // getDay() is Sunday-first; OPENING_HOURS is Monday-first.
  const todayIndex = (new Date().getDay() + 6) % 7;
  const rows = OPENING_HOURS.map((h, i) => `<div class="hours-row${i === todayIndex ? ' is-today' : ''}">
      <span class="hours-day">${h.day}${i === todayIndex ? ' <span class="hours-today">Today</span>' : ''}</span>
      <span class="hours-time${h.hours === 'Closed' ? ' is-closed' : ''}">${h.hours}</span>
    </div>`).join('');
  targets.forEach(el => { el.innerHTML = rows; });
}

/* ---------- Announcement ticker ----------
   The track holds the message list twice: the keyframe translates -50%, which
   lands exactly on the start of the second copy, so the loop has no visible
   seam. The duplicate is aria-hidden so it isn't read out twice. */
function initTicker() {
  const track = document.getElementById('ticker-track');
  if (!track || typeof TICKER_MESSAGES === 'undefined') return;

  // Switching every marquee row off in the sheet should remove the bar, not
  // leave an empty strip scrolling nothing.
  const bar = document.getElementById('ticker');
  if (!TICKER_MESSAGES.length) {
    track.innerHTML = '';
    if (bar) bar.hidden = true;
    return;
  }

  // Offers only. Opening hours live on Find Us and in the footer, where someone
  // looking for them can actually read them rather than wait for a loop.
  const group = TICKER_MESSAGES.map(m => '<span class="ticker-item">' + esc(m) + '</span>').join('');

  track.innerHTML = group + '<span aria-hidden="true">' + group + '</span>';
  if (bar) bar.hidden = false;

  // A short list on a wide screen would leave a gap before the wrap, so pace the
  // animation by content width rather than a fixed duration.
  const width = track.scrollWidth / 2;
  if (width) track.style.animationDuration = Math.max(30, Math.round(width / 45)) + 's';
}

/* ---------- Floating consultation offer ----------
   Collapsed state is remembered, so the card doesn't re-open on every page. */
function setConsult(collapsed) {
  const el = document.getElementById('consult');
  if (!el) return;
  el.classList.toggle('is-collapsed', collapsed);
  const pill = el.querySelector('.consult-pill');
  if (pill) pill.setAttribute('aria-expanded', String(!collapsed));
  try { localStorage.setItem("sns-consult", collapsed ? 'collapsed' : 'open'); } catch (e) { /* private mode */ }
}
function initConsult() {
  const el = document.getElementById('consult');
  if (!el) return;
  let stored = null;
  try { stored = localStorage.getItem("sns-consult"); } catch (e) { /* private mode */ }
  // Default to collapsed: an offer that covers content unasked is an annoyance.
  setConsult(stored !== 'open');
}

/* ---------- Back to top ----------
   Only appears once there is something to scroll back from. */
function initToTop() {
  const btn = document.querySelector('.to-top');
  if (!btn) return;
  const toggle = () => btn.classList.toggle('is-visible', window.scrollY > 600);
  toggle();
  window.addEventListener('scroll', toggle, { passive: true });
  // A page opened at an #anchor, or restored mid-page on a back navigation,
  // is already scrolled before any scroll event fires.
  window.addEventListener('load', toggle);
}
function scrollToTop() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  // Send focus back to the top of the document, or a keyboard user is left
  // stranded at the bottom of the tab order.
  const first = document.querySelector('.skip-link');
  if (first) first.focus({ preventScroll: true });
}

/* ---------- ServiceCard — the single card component used everywhere ---------- */
function ServiceCard(s) {
  // A service that came from the sheet has no services/<id>.html on disk, so
  // linking to one would 404. Those cards drop the Details link and lead
  // straight to booking instead — the card is otherwise identical.
  const hasPage = s.hasPage !== false;
  const href = hasPage ? rootPath('services/' + s.id + '.html') : '';

  // Only facts that vary between services. "Free quote first" is true of
  // everything on the menu, so putting it on every card carries no signal.
  const badges = [
    { on: s.parts === 'included', label: 'Parts included' },
    { on: s.parts === 'customer', label: 'Parts quoted separately' },
    { on: s.parts === null, label: 'Labour only' },
    { on: s.sameDay, label: 'Same day' },
    { on: s.partsOrder, label: 'Parts may need ordering', warn: true }
  ].filter(b => b.on);

  const media = `<div class="ph">
        <img src="${s.images[0]}" alt="${esc(s.alt)}" loading="lazy">
        <span class="roomtype">${esc(s.category)}</span>
      </div>`;

  return `<article class="prop">
    ${hasPage ? `<a href="${href}" tabindex="-1" aria-hidden="true">${media}</a>` : media}
    <div class="body">
      <h4>${hasPage ? `<a href="${href}">${esc(s.title)}</a>` : esc(s.title)}</h4>
      <div class="meta">${esc(s.description ? s.description.split('. ')[0] + '.' : s.category)}</div>
      <div class="price-row">
        <span class="amount${priceOf(s) === null ? ' amount--tbc' : ''}">${priceLabel(s)}</span>
        ${showsFromCaption(s) ? '<span class="per">from</span>' : ''}
      </div>
      <div class="avail">${icon('clock', 14)}${durationText(s)}</div>
      ${badges.length ? `<ul class="amenity-list">
        ${badges.map(b => `<li${b.warn ? ' class="warn"' : ''}>${b.label}</li>`).join('')}
      </ul>` : ''}
      <div class="actions">
        ${hasPage ? `<a class="btn btn-outline btn-sm" href="${href}">Details</a>` : ''}
        <button class="btn btn-accent btn-sm" type="button" data-book="${esc(s.id)}">Book</button>
      </div>
    </div>
  </article>`;
}

/* ---------- Category tiles (homepage) ----------
   The homepage advertises the kinds of work we do, not individual line items;
   each tile deep-links into the menu with the Category filter already applied. */
function initCategories() {
  const el = document.getElementById('categories');
  if (!el) return;
  el.innerHTML = categoryList().map(c => {
    const n = categoryCount(c.name);
    return `<a class="cat-tile" href="${rootPath('services.html')}?category=${encodeURIComponent(c.name)}">
      <span class="cat-tile-name">${esc(c.name)}</span>
      <span class="cat-tile-blurb">${esc(c.blurb)}</span>
      <span class="cat-tile-foot">
        <span class="cat-tile-sub">${n} ${n === 1 ? 'service' : 'services'}</span>
        <span class="cat-tile-go" aria-hidden="true">→</span>
      </span>
    </a>`;
  }).join('');
}

/* ---------- Service menu search ---------- */
function renderGrid(list) {
  const g = document.getElementById('grid');
  if (!g) return;
  const count = document.getElementById('count');
  if (count) count.textContent = list.length + (list.length === 1 ? ' service' : ' services');

  if (!list.length) {
    g.innerHTML = `<div class="noresults">
      <h3>No services match your current filters.</h3>
      <p>Try widening your search, or clear the filters to see the whole menu.</p>
      <button class="btn btn-black" type="button" data-action="clear-filters">Clear filters</button>
    </div>`;
    return;
  }
  g.innerHTML = list.map(ServiceCard).join('');
}
function filterValue(id) { const el = document.getElementById(id); return el ? el.value : ''; }
function applyFilters() {
  const category = filterValue('f-category');
  const price = +(filterValue('f-price') || 99999);
  const duration = +(filterValue('f-duration') || 99999);
  const extra = filterValue('f-extra');

  renderGrid(SERVICES.filter(s => {
    if (category && s.category !== category) return false;
    if (priceOf(s) !== null && priceOf(s) > price) return false;
    if (s.duration !== null && s.duration > duration) return false;
    if (extra === 'same-day' && !s.sameDay) return false;
    if (extra === 'parts-included' && s.parts !== 'included') return false;
    if (extra === 'no-parts-order' && s.partsOrder) return false;
    return true;
  }));
  setCategory(category ? categorySlug(category) : null);
}
function clearFilters() {
  document.getElementById('f-category').value = '';
  document.getElementById('f-price').value = '99999';
  document.getElementById('f-duration').value = '99999';
  document.getElementById('f-extra').value = '';
  applyFilters();
}
/* The category list is data now, so the dropdown has to be built from it — a
   category added in the sheet must appear here or it can never be filtered on.
   Split out from initSearch() so it can run again after live data arrives
   without re-binding the change listeners. */
function syncSearchControls() {
  const catEl = document.getElementById('f-category');
  if (catEl) {
    const wanted = catEl.value;
    const names = categoryList().map(c => c.name);
    catEl.innerHTML = '<option value="">All jobs</option>' +
      names.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
    // Keep the visitor's choice if it still exists; drop it silently if the
    // category has gone, rather than leaving a filter that matches nothing.
    catEl.value = names.indexOf(wanted) !== -1 ? wanted : '';
  }

  // A filter with no data behind it can only ever return nothing, so hide it
  // until the corresponding field is populated for every service.
  const filterFields = { 'f-category': 'category', 'f-price': 'price', 'f-duration': 'duration' };
  Object.entries(filterFields).forEach(([id, field]) => {
    const el = document.getElementById(id);
    if (!el) return;
    const group = el.closest('.control-group');
    if (group) group.hidden = !hasFilterableData(field);
  });
}

function initSearch() {
  const grid = document.getElementById('grid');
  if (!grid) return;

  syncSearchControls();

  document.querySelectorAll('[data-filter]').forEach(el => el.addEventListener('change', applyFilters));
  const searchBtn = document.querySelector('[data-action="search"]');
  if (searchBtn) searchBtn.addEventListener('click', applyFilters);

  // Deep link from a homepage category tile: /services.html?category=Servicing
  const category = new URLSearchParams(location.search).get('category');
  const catEl = document.getElementById('f-category');
  if (category && catEl && [...catEl.options].some(o => o.value === category)) {
    catEl.value = category;
    applyFilters();
    return;
  }
  renderGrid(SERVICES);
}

/* Re-render after live data lands. Rebuilds the controls, then re-runs the
   visitor's current filters against the new data rather than resetting them. */
function refreshSearch() {
  if (!document.getElementById('grid')) return;
  syncSearchControls();
  applyFilters();
}

/* ---------- Used bike stock (bikes-for-sale.html) ----------
   Deliberately the same .prop card as the service menu: one card component,
   one set of styles, so the sale floor can never drift away from the rest of
   the site. Stock lives in USED_BIKES in services-data.js. */
function BikeCard(b) {
  const art = b.image || placeholderImage('Bikes & Parts', b.name, (parseInt(String(b.id).slice(-2), 10) || 0) % 3);
  const specs = [b.size, b.gears ? b.gears + ' gears' : '', b.year].filter(Boolean);

  return `<article class="prop${b.sold ? ' is-sold' : ''}">
    <div class="ph">
      <img src="${esc(art)}" alt="${esc(b.name)} — used bike for sale at ${esc(CONFIG.businessName)}" loading="lazy">
      <span class="roomtype">${esc(b.type)}</span>
      ${b.sold ? '<span class="sold-flag">Sold</span>' : ''}
    </div>
    <div class="body">
      <h4>${esc(b.name)}</h4>
      <div class="meta">${esc(b.note)}</div>
      <div class="price-row">
        <span class="amount">${money(b.price)}</span>
      </div>
      ${b.condition ? `<div class="avail">${icon('bike', 14)}${esc(b.condition)} condition</div>` : ''}
      ${specs.length ? `<ul class="amenity-list">${specs.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      <div class="actions">
        ${b.sold
          ? '<span class="btn btn-outline btn-sm is-disabled" aria-disabled="true">No longer available</span>'
          : `<a class="btn btn-outline btn-sm" href="${esc(CONFIG.whatsapp)}" target="_blank" rel="noopener">Ask about it</a>
             <button class="btn btn-accent btn-sm" type="button" data-book="preloved-bikes">Book a test ride</button>`}
      </div>
    </div>
  </article>`;
}

function bikeTypes() { return [...new Set(USED_BIKES.map(b => b.type))].sort(); }

function renderBikeGrid(list) {
  const g = document.getElementById('bike-grid');
  if (!g) return;
  const count = document.getElementById('bike-count');
  if (count) count.textContent = list.length + (list.length === 1 ? ' bike' : ' bikes');

  if (!list.length) {
    g.innerHTML = `<div class="noresults">
      <h3>Nothing in stock matches that right now.</h3>
      <p>Stock turns over every week. Tell us what you are after and we will call you when one lands.</p>
      <button class="btn btn-black" type="button" data-action="clear-bike-filters">Clear filters</button>
    </div>`;
    return;
  }
  g.innerHTML = list.map(BikeCard).join('');
}
function applyBikeFilters() {
  const type = filterValue('f-bike-type');
  const price = +(filterValue('f-bike-price') || 99999);
  const avail = filterValue('f-bike-avail');

  renderBikeGrid(USED_BIKES.filter(b => {
    if (type && b.type !== type) return false;
    if (b.price > price) return false;
    if (avail === 'available' && b.sold) return false;
    return true;
  }));
}
function clearBikeFilters() {
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  set('f-bike-type', '');
  set('f-bike-price', '99999');
  set('f-bike-avail', '');
  applyBikeFilters();
}
/* The type list is built from the stock, so a category that sells out empties
   itself out of the filter rather than sitting there returning nothing. */
function syncBikeControls() {
  const typeEl = document.getElementById('f-bike-type');
  if (!typeEl) return;
  const wanted = typeEl.value;
  const types = bikeTypes();
  typeEl.innerHTML = '<option value="">All types</option>' +
    types.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
  typeEl.value = types.indexOf(wanted) !== -1 ? wanted : '';
}

function initUsedBikes() {
  const grid = document.getElementById('bike-grid');
  if (!grid || typeof USED_BIKES === 'undefined') return;
  syncBikeControls();
  document.querySelectorAll('[data-bike-filter]').forEach(el => el.addEventListener('change', applyBikeFilters));
  applyBikeFilters();
}

function refreshUsedBikes() {
  if (!document.getElementById('bike-grid')) return;
  syncBikeControls();
  applyBikeFilters();
}

/* ---------- Modal: booking a job in, and selling a bike or parts to us ---------- */
let lastFocusedEl = null;

function modalEl() { return document.getElementById('modal'); }
function focusableInModal() {
  return [...modalEl().querySelectorAll('a[href], button:not([disabled]), input, textarea, select')]
    .filter(el => el.offsetParent !== null);
}
function openModal() {
  const m = modalEl();
  lastFocusedEl = document.activeElement;
  m.hidden = false;
  m.classList.add('show');
  document.body.style.overflow = 'hidden';
  const first = focusableInModal().find(el => el.id !== 'm-close') || document.getElementById('m-close');
  if (first) first.focus();
}
function closeModal() {
  const m = modalEl();
  m.classList.remove('show');
  m.hidden = true;
  document.body.style.overflow = '';
  if (lastFocusedEl) { lastFocusedEl.focus(); lastFocusedEl = null; }
}

/* Show only the fields relevant to the current audience. */
function setModalAudience(kind) {
  document.querySelectorAll('#m-form [data-audience]').forEach(el => {
    el.hidden = el.getAttribute('data-audience') !== kind;
  });
  const isSeller = kind === 'seller';
  document.getElementById('m-submit').textContent = isSeller ? 'Get my valuation' : 'Request this booking';
  document.getElementById('m-message-label').innerHTML = isSeller
    ? 'Tell us about it <span class="opt">(optional)</span>'
    : 'Anything we should know? <span class="opt">(optional)</span>';
  document.getElementById('m-message').placeholder = isSeller
    ? 'Make, model, age, what works, what doesn\'t, how long you have had it…'
    : 'The noise it makes, when it started, anything you have already tried…';
  document.getElementById('m-note').innerHTML = isSeller
    ? '<b>A valuation costs you nothing.</b><br>We\'ll come back with a cash figure and a part-exchange figure, and you decide.'
    : '<b>This is a request, not a confirmed slot.</b><br>We\'ll come back with times that work and take the £' + SERVICE_DEFAULTS.deposit + ' deposit then.';
}
function resetModalForm(kind) {
  document.getElementById('m-form').style.display = 'block';
  document.getElementById('m-success').style.display = 'none';
  const err = document.getElementById('m-error');
  err.style.display = 'none';
  err.textContent = '';
  document.querySelectorAll('#m-form .field').forEach(f => f.classList.remove('invalid'));
  document.getElementById('m-submit').disabled = false;
  setModalAudience(kind);
}
/* ---------- Calendly ----------
   Booking runs through Calendly. The buttons are unchanged — every [data-book]
   still opens "a booking thing", it is just Calendly's popup now instead of the
   built-in form. The form stays in the page as the fallback for when Calendly
   is blocked or unconfigured, and it is still what sell-to-us enquiries use. */
function calendlyUrl(service) {
  let url = CONFIG.bookingUrl;
  if (!url) return '';

  const p = new URLSearchParams();
  // Calendly themes the scheduler from the URL, so it can follow Dark/Light
  // instead of dropping a bright white panel onto the dark site.
  const light = document.documentElement.dataset.theme !== "dark";
  p.set('background_color', light ? 'F7F8FA' : '131A26');
  p.set('text_color',       light ? '0B0F17' : 'F4F7FB');
  p.set('primary_color',    light ? 'C2340B' : 'FA5122');
  p.set('hide_gdpr_banner', '1');
  // Carries the requested service through to the Calendly booking record —
  // otherwise that context is lost, which the old form used to capture.
  if (service) p.set('utm_content', service.title);

  return url + (url.includes('?') ? '&' : '?') + p.toString();
}

function openBooking(id) {
  const s = serviceById(id);

  if (window.Calendly && CONFIG.bookingUrl) {
    Calendly.initPopupWidget({ url: calendlyUrl(s) });
    return;
  }
  // Calendly blocked, still loading, or no link configured — use the built-in
  // enquiry form rather than leaving the button doing nothing.
  openEnquiryForm(s);
}

/* The original in-page booking form, now the fallback path. */
function openEnquiryForm(s) {
  const known = !!s;
  document.getElementById('m-title').textContent = known ? 'Book ' + s.title : 'Book your bike in';
  document.getElementById('m-sub').textContent = known
    ? [s.category, priceText(s), durationText(s)].filter(Boolean).join(' · ')
    : 'Tell us what the bike needs and we will find you a slot.';
  document.getElementById('m-service').value = known ? s.id : 'general-booking';
  resetModalForm('client');

  // Pre-select the service so the enquiry arrives with it already filled in.
  const pick = document.getElementById('m-service-pick');
  if (pick) pick.value = known ? s.id : '';

  const d = new Date(); d.setDate(d.getDate() + 3);
  const dateEl = document.getElementById('m-date');
  dateEl.min = new Date().toISOString().split('T')[0];
  dateEl.value = d.toISOString().split('T')[0];
  openModal();
}
function openSell() {
  document.getElementById('m-title').textContent = 'Sell it to us';
  document.getElementById('m-sub').textContent = 'Bikes · wheels · groupsets · parts — free valuation, cash or part-exchange';
  document.getElementById('m-service').value = 'sell-enquiry';
  resetModalForm('seller');
  openModal();
}

/* Populate the service picker from the menu, so it can never drift out of date. */
function renderServicePickerOptions() {
  const pick = document.getElementById('m-service-pick');
  if (!pick) return;
  const wanted = pick.value;
  pick.innerHTML = '<option value="">Not sure yet — take a look for me</option>' +
    categoryList().map(c => `<optgroup label="${esc(c.name)}">` +
      SERVICES.filter(s => s.category === c.name)
        .map(s => `<option value="${esc(s.id)}">${esc(s.title)} — ${esc(priceText(s))}</option>`).join('') +
      '</optgroup>').join('');
  // Re-rendering must not silently clear a choice the visitor already made.
  if (wanted && [...pick.options].some(o => o.value === wanted)) pick.value = wanted;
}

function initServicePicker() {
  const pick = document.getElementById('m-service-pick');
  if (!pick) return;
  renderServicePickerOptions();
  // Keep the hidden field (used for the payload) in step with the visible picker.
  pick.addEventListener('change', () => {
    document.getElementById('m-service').value = pick.value || 'general-booking';
  });
}

function setFieldError(inputId, message) {
  const input = document.getElementById(inputId);
  const field = input.closest('.field');
  const errEl = document.getElementById(inputId + '-err');
  if (message) {
    field.classList.add('invalid');
    input.setAttribute('aria-invalid', 'true');
    if (errEl) errEl.textContent = message;
  } else {
    field.classList.remove('invalid');
    input.removeAttribute('aria-invalid');
    if (errEl) errEl.textContent = '';
  }
  return !message;
}
function validateForm(isSeller) {
  const name = document.getElementById('m-fname').value.trim();
  const email = document.getElementById('m-email').value.trim();
  let ok = setFieldError('m-fname', name ? '' : 'Please enter your first name.');

  let emailMsg = '';
  if (!email) emailMsg = 'Please enter your email address.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) emailMsg = 'Please enter a valid email address, like jane@example.com.';
  ok = setFieldError('m-email', emailMsg) && ok;

  if (isSeller) {
    const item = document.getElementById('m-item').value.trim();
    ok = setFieldError('m-item', item ? '' : 'Please tell us what you are selling.') && ok;
  }
  return ok;
}

async function submitForm(e) {
  if (e) e.preventDefault();
  const serviceId = document.getElementById('m-service').value;
  const isSeller = serviceId === 'sell-enquiry';
  const btn = document.getElementById('m-submit');
  const err = document.getElementById('m-error');
  err.style.display = 'none';

  if (!validateForm(isSeller)) {
    const firstInvalid = document.querySelector('#m-form .field.invalid input, #m-form .field.invalid select');
    if (firstInvalid) firstInvalid.focus();
    return;
  }

  const payload = {
    enquiryType: isSeller ? 'Sell to us enquiry' : 'Workshop booking request',
    service: serviceId,
    firstName: document.getElementById('m-fname').value,
    lastName: document.getElementById('m-lname').value,
    email: document.getElementById('m-email').value,
    phone: document.getElementById('m-phone').value,
    message: document.getElementById('m-message').value
  };
  if (isSeller) {
    payload.item = document.getElementById('m-item').value;
    payload.condition = document.getElementById('m-condition').value;
    payload.photos = document.getElementById('m-photos').value;
  } else {
    payload.preferredDate = document.getElementById('m-date').value;
    payload.preferredTime = document.getElementById('m-time').value;
  }

  if (!CONFIG.formspreeEndpoint || CONFIG.formspreeEndpoint.includes('YOUR_FORM_ID')) {
    showSuccess(isSeller); // no live backend configured yet
    return;
  }

  const original = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Sending…';
  try {
    const res = await fetch(CONFIG.formspreeEndpoint, {
      method: 'POST',
      headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error('Form submission failed');
    showSuccess(isSeller);
  } catch (_) {
    err.innerHTML = 'Something went wrong sending that. Please try again, or message us on <a href="' + CONFIG.whatsapp + '" target="_blank" rel="noopener">WhatsApp</a>.';
    err.style.display = 'block';
    btn.disabled = false;
    btn.textContent = original;
  }
}
function showSuccess(isSeller) {
  document.getElementById('m-form').style.display = 'none';
  document.getElementById('m-success').style.display = 'block';
  document.getElementById('m-success-title').textContent = isSeller ? 'Valuation requested' : 'Request sent';
  document.getElementById('m-success-txt').textContent = isSeller
    ? 'Thanks — the details of what you are selling are on their way to us.'
    : 'Thanks — your booking request is on its way.';
  document.getElementById('m-success-next').innerHTML = isSeller
    ? 'We\'ll come back within one working day with a cash figure and a part-exchange figure. No obligation either way.'
    : 'We\'ll confirm a time with you and take the <b>£' + SERVICE_DEFAULTS.deposit + ' deposit</b> then. Nothing is charged now.';
  const cta = document.getElementById('m-success-cta');
  cta.textContent = isSeller ? 'Read how selling to us works →' : 'See how booking works →';
  cta.href = rootPath(isSeller ? 'sell-to-us.html' : 'booking.html');
  document.getElementById('m-close').focus();
}

/* ==========================================================================
   CONTENT APPLIERS
   Everything below writes sheet-controlled content into markup that already
   exists. Nothing here creates a component or changes a layout — each function
   fills in a value that used to be typed into the HTML by hand.
   ========================================================================== */

/* ---------- Business details ----------
   One phone number, one email, one WhatsApp link, resolved once and written to
   every element that asks for them. The markup carries data-biz / data-biz-href
   rather than a literal, so changing the number in the sheet changes all ~30
   places it appears. Plain values go in with textContent — never innerHTML —
   so a spreadsheet cell can never contribute markup. */
function bizText(key) {
  switch (key) {
    case 'business_name':        return CONFIG.businessName;
    case 'legal_name':           return CONFIG.legalName;
    case 'company_number':       return CONFIG.companyNumber;
    case 'accreditation_number': return CONFIG.accreditationNumber;
    case 'insurer':              return CONFIG.insurer;
    case 'phone':                return CONFIG.phone;
    case 'email':                return CONFIG.email;
    case 'email_feedback':       return CONFIG.emailFeedback;
    case 'address':              return CONFIG.address;
    case 'postcode':             return CONFIG.postcode;
    case 'deposit':              return '£' + SERVICE_DEFAULTS.deposit;
    case 'cancellation_hours':   return String(SERVICE_DEFAULTS.cancellationHours);
    case 'warranty_months':      return String(CONFIG.usedBikeWarrantyMonths);
    default:                     return '';
  }
}
function bizHref(key) {
  switch (key) {
    case 'phone':          return CONFIG.phoneHref;
    case 'email':          return CMS.mailHref(CONFIG.email);
    case 'email_feedback': return CMS.mailHref(CONFIG.emailFeedback);
    case 'whatsapp':       return CONFIG.whatsapp;
    case 'booking_url':    return CONFIG.bookingUrl;
    case 'maps':           return mapsLinkUrl();
    default:               return '';
  }
}

/* Social links appear only once a real handle is configured — an icon that
   links to "#" is worse than no icon. Clearing the cell in the sheet takes the
   icon away again, so this has to be able to hide as well as show. */
function applySocialLinks() {
  document.querySelectorAll('[data-social]').forEach(el => {
    const url = CONFIG[el.dataset.social];
    if (url) { el.href = url; el.hidden = false; }
    else { el.removeAttribute('href'); el.hidden = true; }
  });
}

function applyBusinessToDom() {
  document.querySelectorAll('[data-biz]').forEach(el => {
    const v = bizText(el.dataset.biz);
    if (v) el.textContent = v;
  });

  document.querySelectorAll('[data-biz-href]').forEach(el => {
    const href = bizHref(el.dataset.bizHref);
    if (href) el.setAttribute('href', href);
  });

  // The address is the one value that is sometimes stacked over several lines.
  // Built from text nodes and <br> elements rather than an innerHTML string,
  // so the sheet cannot smuggle markup into it.
  document.querySelectorAll('[data-biz-lines]').forEach(el => {
    const lines = CONFIG.addressLines || [];
    if (!lines.length) return;
    el.textContent = '';
    lines.forEach((line, i) => {
      if (i) el.appendChild(document.createElement('br'));
      el.appendChild(document.createTextNode(line));
    });
  });

  // The map follows the address, so the pin moves when the shop does.
  document.querySelectorAll('[data-biz-map]').forEach(el => {
    const src = mapEmbedUrl();
    if (src && el.getAttribute('src') !== src) el.setAttribute('src', src);
  });

  // Only the WhatsApp buttons name the business in their accessible label.
  document.querySelectorAll('[data-biz-wa-label]').forEach(el => {
    el.setAttribute('aria-label', 'Message ' + CONFIG.businessName + ' on WhatsApp');
  });

  const intro = document.querySelector('.intro-text');
  if (intro && CONFIG.introText) intro.textContent = CONFIG.introText;
}

/* ---------- Team ----------
   Renders into the existing .team-card markup and classes. The lead card and
   the grid card are the two layouts the page already had. */
function teamInitials(name) {
  return String(name).trim().split(/\s+/).slice(0, 2)
    .map(w => w.charAt(0).toUpperCase()).join('');
}
function teamLinks(m) {
  const out = [];
  if (m.phone) out.push(`<a href="${esc(CMS.telHref(m.phone))}" aria-label="Call ${esc(m.name)}">Call</a>`);
  if (m.email) out.push(`<a href="${esc(CMS.mailHref(m.email))}" aria-label="Email ${esc(m.name)}">Email</a>`);
  if (m.whatsapp) out.push(`<a href="${esc(CMS.waHref(m.whatsapp))}" target="_blank" rel="noopener" aria-label="WhatsApp ${esc(m.name)}">WhatsApp</a>`);
  return out.length ? `<div class="team-links">${out.join('')}</div>` : '';
}
function teamAvatar(m) {
  return m.image
    ? `<div class="team-avatar"><img src="${esc(m.image)}" alt="${esc(m.name)}" loading="lazy"></div>`
    : `<div class="team-avatar" aria-hidden="true">${esc(teamInitials(m.name))}</div>`;
}
function renderTeam() {
  const leadEl = document.getElementById('team-lead');
  const gridEl = document.getElementById('team-grid');
  if (!leadEl && !gridEl) return;
  if (typeof TEAM === 'undefined' || !TEAM.length) return;

  const lead = TEAM.filter(m => m.lead)[0] || null;
  const rest = TEAM.filter(m => m !== lead);

  if (leadEl) {
    leadEl.innerHTML = lead ? `<div class="team-card team-card--lead">
      ${teamAvatar(lead)}
      <div class="team-lead-body">
        <h4>${esc(lead.name)}</h4>
        ${lead.role ? `<div class="team-role">${esc(lead.role)}</div>` : ''}
        ${lead.specialisms.length ? `<div class="team-area">${esc(lead.specialisms.join(' · '))}</div>` : ''}
        ${lead.bio ? `<p class="team-quote">&ldquo;${esc(lead.bio)}&rdquo;</p>` : ''}
        ${teamLinks(lead)}
      </div>
    </div>` : '';
    // With nobody marked lead there is no owner card, so its heading would
    // introduce an empty space. Hide the whole section instead.
    const section = leadEl.closest('section');
    if (section) section.hidden = !lead;
  }

  if (gridEl) {
    gridEl.innerHTML = rest.map(m => `<div class="team-card">
      ${teamAvatar(m)}
      <h4>${esc(m.name)}</h4>
      ${m.role ? `<div class="team-role">${esc(m.role)}</div>` : ''}
      ${m.specialisms.length ? `<div class="team-area">${esc(m.specialisms.join(' · '))}</div>` : ''}
      ${teamLinks(m)}
    </div>`).join('');
    const section = gridEl.closest('section');
    if (section) section.hidden = !rest.length;
  }
}

/* ---------- Promotion popup ----------
   Fills the existing floating offer card. Its collapsed/expanded state is
   owned by initConsult() and deliberately untouched here — re-rendering the
   text must not pop a card open that the visitor closed. */
function renderPromoPopup() {
  const el = document.getElementById('consult');
  if (!el || typeof PROMO_POPUP === 'undefined') return;

  if (PROMO_POPUP.hidden) { el.hidden = true; return; }
  el.hidden = false;

  const pillLabel = el.querySelector('.consult-pill span:last-child');
  const heading = el.querySelector('.consult-body h3');
  const body = el.querySelector('.consult-body p');
  const cta = el.querySelector('.consult-cta');

  if (pillLabel && PROMO_POPUP.title) pillLabel.textContent = PROMO_POPUP.title;
  if (heading && PROMO_POPUP.title) heading.textContent = PROMO_POPUP.title;
  if (body && PROMO_POPUP.text) body.textContent = PROMO_POPUP.text;
  if (cta && PROMO_POPUP.buttonText) cta.textContent = PROMO_POPUP.buttonText;
  el.setAttribute('aria-label', (PROMO_POPUP.title || 'Special') + ' offer');

  if (!cta) return;
  const action = String(PROMO_POPUP.action || '');
  if (/^book:/.test(action)) {
    cta.dataset.book = action.slice(5);
    delete cta.dataset.promoUrl;
  } else if (action) {
    cta.removeAttribute('data-book');
    cta.dataset.promoUrl = action;
  } else {
    cta.dataset.book = '';                 // general booking
    delete cta.dataset.promoUrl;
  }
}

/* ---------- WhatsApp assistant ----------
   A chat-shaped front door to WhatsApp. It is NOT a language model and does not
   claim to be: every answer below is written here and chosen from a fixed list.
   What it does do is answer the five questions people actually ask — hours,
   address, prices, whether we buy bikes, what to do about a fault — from the
   same live sheet data the rest of the site uses, so the answers cannot go
   stale. Anything outside that list goes to a human, with the topic already
   typed into WhatsApp so nobody has to explain themselves twice.

   Answers are built at click time rather than at load, which is what keeps them
   in step when the Google Sheet updates mid-session. */

function chatTodayHours() {
  const i = (new Date().getDay() + 6) % 7;          // OPENING_HOURS is Monday-first
  const today = OPENING_HOURS[i];
  if (!today) return '';
  return today.hours === 'Closed'
    ? 'We\'re closed today (' + today.day + ').'
    : 'Today (' + today.day + ') we\'re open ' + today.hours + '.';
}

function chatTopics() {
  const money0 = s => priceText(s);

  return [
    {
      id: 'fault',
      label: 'Something\'s not right',
      answer: () => 'Tell me what it\'s doing and I\'ll point you the right way.\n\n' +
        'Whatever it is, the safety check is free — thirty points, about twenty minutes, and you leave with a written quote. No appointment needed.\n\n' +
        'If a brake pulls to the bar, a wheel rocks side to side, or there\'s a crack anywhere in the frame, please walk the bike in rather than riding it.',
      wa: 'Hi — something\'s not right with my bike and I\'d like to get it looked at.'
    },
    {
      id: 'price',
      label: 'What does a service cost?',
      answer: () => {
        // Taken from the live menu and genuinely sorted, rather than from a
        // list of ids typed in here — otherwise renaming or repricing a job in
        // the sheet would quietly leave this answer wrong, and "cheapest first"
        // would stop being true.
        const jobs = SERVICES
          .filter(s => s.category === 'Servicing' && priceOf(s) !== null)
          .sort((a, b) => priceOf(a) - priceOf(b))
          .slice(0, 4)
          .map(s => '• ' + s.title + ' — ' + money0(s));

        if (!jobs.length) return 'Prices depend on the bike, so we quote after a free check. Tap below and tell me what you ride.';
        return 'Our servicing, cheapest first:\n\n' + jobs.join('\n') +
          '\n\nThose are labour prices. Parts are quoted separately and you see the figure before we fit anything.';
      },
      wa: 'Hi — could I get a quote for a service?'
    },
    {
      id: 'book',
      label: 'Book my bike in',
      answer: () => 'Happy to get you booked.\n\n' +
        'Quick jobs — punctures, gears, brakes — need no appointment at all. Just walk in and we\'ll usually do them while you wait.\n\n' +
        'For anything longer we hold a bench for you, and a £' + SERVICE_DEFAULTS.deposit +
        ' deposit secures it once you\'ve seen the quote.',
      wa: 'Hi — I\'d like to book my bike in, please.'
    },
    {
      id: 'sell',
      label: 'Do you buy bikes?',
      answer: () => 'We do — complete bikes, wheels, groupsets, forks and boxes of used parts, in any condition.\n\n' +
        'Valuations are free and you get a cash figure and a part-exchange figure the same day. Send photos and we\'ll give you a range before you travel.',
      wa: 'Hi — I\'ve got a bike/parts to sell. Could I get a valuation?'
    },
    {
      id: 'hours',
      label: 'Opening hours',
      answer: () => chatTodayHours() + '\n\n' +
        OPENING_HOURS.map(h => h.day + ' — ' + h.hours).join('\n'),
      wa: 'Hi — are you open at the moment?'
    },
    {
      id: 'where',
      label: 'Where are you?',
      answer: () => 'We\'re at ' + CONFIG.address + '.\n\n' +
        'A few minutes off Redway 5, and about ten minutes\' walk from Milton Keynes Central. Step-free throughout, and there are stands right outside.',
      wa: 'Hi — could you tell me how to find the workshop?'
    }
  ];
}

let chatUsedTopics = [];

function chatEl(id) { return document.getElementById(id); }

function chatWaLink(message) {
  const base = CONFIG.whatsapp || '';
  if (!base) return '';
  return base + (base.indexOf('?') === -1 ? '?' : '&') + 'text=' + encodeURIComponent(message);
}

/* textContent throughout: these are plain sentences, so nothing here needs to
   be — or is allowed to be — parsed as markup. */
function chatSay(text, who) {
  const log = chatEl('chat-log');
  if (!log) return null;
  const el = document.createElement('div');
  el.className = 'chat-msg chat-msg--' + who;
  el.textContent = text;
  log.appendChild(el);
  log.scrollTop = log.scrollHeight;
  return el;
}

function chatTyping() {
  const log = chatEl('chat-log');
  if (!log) return null;
  const el = document.createElement('div');
  el.className = 'chat-typing';
  el.innerHTML = '<span></span><span></span><span></span>';
  log.appendChild(el);
  log.scrollTop = log.scrollHeight;
  return el;
}

function chatRenderReplies() {
  const box = chatEl('chat-replies');
  if (!box) return;
  box.innerHTML = '';
  chatTopics()
    .filter(t => chatUsedTopics.indexOf(t.id) === -1)
    .forEach(t => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chat-reply';
      b.dataset.chatTopic = t.id;
      b.textContent = t.label;
      box.appendChild(b);
    });
}

function chatAnswer(topicId) {
  const topic = chatTopics().filter(t => t.id === topicId)[0];
  if (!topic) return;

  chatSay(topic.label, 'user');
  if (chatUsedTopics.indexOf(topicId) === -1) chatUsedTopics.push(topicId);
  chatRenderReplies();

  const dots = chatTyping();
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  setTimeout(() => {
    if (dots) dots.remove();
    chatSay(topic.answer(), 'bot');
    // The handoff carries the topic across, so the visitor doesn't have to
    // retype what they already told us.
    const wa = chatEl('chat-wa');
    if (wa && topic.wa) wa.setAttribute('href', chatWaLink(topic.wa));
    if (!chatEl('chat-replies').children.length) {
      chatSay('That\'s everything I can answer on my own — tap below and one of the mechanics will pick it up.', 'bot');
    }
  }, reduce ? 120 : 620);
}

function chatSetOpen(open) {
  const wrap = chatEl('chat');
  const panel = chatEl('chat-panel');
  const launcher = chatEl('chat-launcher');
  if (!wrap || !panel || !launcher) return;

  wrap.classList.toggle('is-open', open);
  panel.hidden = !open;
  launcher.setAttribute('aria-expanded', String(open));

  if (open) {
    if (!chatEl('chat-log').children.length) {
      chatSay('Hi — I\'m the workshop\'s automated assistant. I can answer the common questions, or put you straight through to a mechanic on WhatsApp.\n\n' +
              chatTodayHours(), 'bot');
      chatRenderReplies();
    }
    const first = panel.querySelector('.chat-reply') || panel.querySelector('.chat-close');
    if (first) first.focus();
  } else {
    launcher.focus();
  }
}

function initChat() {
  const wrap = chatEl('chat');
  if (!wrap) return;

  const wa = chatEl('chat-wa');
  if (wa) wa.setAttribute('href', chatWaLink('Hi — I have a question about my bike.'));

  // One delegated listener rather than one per chip, because the chips are
  // re-rendered after every answer.
  wrap.addEventListener('click', e => {
    const chip = e.target.closest('[data-chat-topic]');
    if (chip) chatAnswer(chip.dataset.chatTopic);
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && wrap.classList.contains('is-open')) chatSetOpen(false);
  });
}

/* Keeps the handoff link pointing at the right number after live data lands. */
function refreshChatLink() {
  const wa = chatEl('chat-wa');
  if (wa) wa.setAttribute('href', chatWaLink('Hi — I have a question about my bike.'));
}

/* ---------- One place that re-renders everything ----------
   Called after live sheet data replaces the cached or fallback data. Each of
   these is the page's own existing renderer; none of them is new UI. */
function applyContent() {
  applyBusinessToDom();
  applySocialLinks();
  initHours();
  initTicker();
  renderPromoPopup();
  initCategories();
  refreshSearch();
  refreshUsedBikes();
  renderServicePickerOptions();
  renderTeam();
  refreshChatLink();
  initIcons();                              // any icon in freshly written markup

  const sid = document.body.dataset.service;
  if (sid && typeof renderServicePage === 'function') renderServicePage(sid);
}

/* ---------- Page init ---------- */
document.addEventListener('DOMContentLoaded', () => {
  // Business details first: the ticker, the cards and the service pages all
  // read CONFIG while they render, so it has to be settled before they run.
  // At this point CONFIG holds either cached sheet values (applied by
  // CMS.boot() before this fired) or the fallback set — real content either
  // way, which is why there is no loading state to show.
  applyBusinessToDom();

  initIntro();
  initTheme();
  initNav();
  initMobileMenu();
  initIcons();
  initTabs();
  initHours();
  initTicker();
  renderPromoPopup();
  initConsult();
  initToTop();
  initCategories();
  initSearch();
  initUsedBikes();
  initServicePicker();
  renderTeam();
  initChat();

  // Global click delegation for declarative actions
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-action], [data-book], [data-promo-url]');
    if (!t) return;
    // A promotion whose button points at a URL rather than at a booking.
    if (t.dataset.promoUrl) {
      window.open(t.dataset.promoUrl, '_blank', 'noopener');
      return;
    }
    if (t.dataset.book !== undefined) {
      // The drawer's own Book button would otherwise leave the drawer open
      // behind the modal, with both trying to own body.style.overflow.
      if (menuIsOpen()) setMenu(false);
      openBooking(t.dataset.book);
      return;
    }
    switch (t.dataset.action) {
      case 'toggle-menu':   toggleMenu(); break;
      case 'close-menu':    setMenu(false); break;
      case "clear-filters": clearFilters(); break;
      case "clear-bike-filters": clearBikeFilters(); break;
      case "open-sell":     openSell(); break;
      case 'consult-collapse': setConsult(true); break;
      case "consult-expand":   setConsult(false); break;
      case "to-top":           scrollToTop(); break;
      case "chat-toggle":      chatSetOpen(!document.getElementById('chat').classList.contains('is-open')); break;
      case "chat-close":       chatSetOpen(false); break;
    }
  });

  // Service detail pages declare their listing on <body data-service="...">
  const sid = document.body.dataset.service;
  if (sid && typeof renderServicePage === 'function') renderServicePage(sid);

  // Modal wiring (markup injected on every page by build.sh)
  const m = modalEl();
  if (m) {
    m.addEventListener('click', e => { if (e.target === m) closeModal(); });
    document.getElementById('m-close').addEventListener('click', closeModal);
    document.getElementById('m-form').addEventListener('submit', submitForm);
    document.addEventListener('keydown', e => {
      if (m.hidden) return;
      if (e.key === 'Escape') { closeModal(); return; }
      if (e.key !== 'Tab') return;
      const f = focusableInModal();
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
  }

  // Inline scheduler on the booking page. Calendly's script picks up
  // .calendly-inline-widget on load, so the container just needs to exist.
  const embed = document.getElementById('booking-embed');
  if (embed && CONFIG.bookingUrl && CONFIG.bookingEmbedInline) {
    embed.innerHTML = '<div class="calendly-inline-widget" data-url="' + calendlyUrl(null) +
                      '" style="min-width:320px;height:700px"></div>';
    embed.hidden = false;
    // The manual contact options stay: some people would rather message than
    // pick a slot, and they are the fallback if Calendly fails to load.
    const heading = document.getElementById('booking-manual-heading');
    if (heading) heading.hidden = false;
  }

  applySocialLinks();

  // "Book online" links open the same Calendly popup rather than navigating
  // away; they keep their WhatsApp href as the no-JS fallback.
  document.querySelectorAll('[data-booking-link]').forEach(el => {
    if (!CONFIG.bookingUrl) return;
    el.href = CONFIG.bookingUrl;
    el.removeAttribute('target');
    el.addEventListener('click', e => {
      if (!window.Calendly) return;   // let the plain link through instead
      e.preventDefault();
      Calendly.initPopupWidget({ url: calendlyUrl(serviceById(document.body.dataset.service)) });
    });
  });
  document.querySelectorAll('[data-complaints]').forEach(el => { if (CONFIG.complaintsFormUrl) el.href = CONFIG.complaintsFormUrl; });

  // The one network request on the page. It happens after everything has
  // already rendered, so it can only ever improve what is on screen — and if it
  // fails, nothing changes and the visitor is none the wiser.
  if (typeof CMS !== 'undefined') {
    CMS.refresh(state => {
      if (state.source === 'network') applyContent();
    });
  }
});
