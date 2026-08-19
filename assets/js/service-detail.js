/* Renders an individual service page from SERVICES. Called as renderServicePage('full-service'). */
function renderServicePage(id) {
  const s = serviceById(id);
  if (!s) {
    document.querySelector('main .wrap').innerHTML =
      '<p>Sorry, we couldn\'t find that service. <a href="' + rootPath('services.html') + '">Back to the full menu &rarr;</a></p>';
    return;
  }

  setCategory(categorySlug(s.category));
  document.title = s.title + ' | ' + CONFIG.businessName + ', Milton Keynes';
  document.getElementById('bc-title').textContent = s.title;

  /* ---- Gallery ---- */
  const imgs = s.images;
  document.getElementById('gallery').innerHTML = `
    <div class="main-img"><img src="${imgs[0]}" alt="${s.alt}"></div>
    <div class="thumbs">${imgs.slice(1, 3).map(src => `<div class="th"><img src="${src}" alt="${s.alt}"></div>`).join('')}</div>
  `;

  /* ---- Above the fold: price, duration, booking CTAs ---- */
  document.getElementById('sidebar').innerHTML = `
    <div class="price-row"><span class="amount${priceOf(s) === null ? ' amount--tbc' : ''}">${priceLabel(s)}</span>${showsFromCaption(s) ? '<span class="per">from</span>' : ''}</div>
    <div class="price-sub">Labour only. Anything that needs replacing is quoted to you before we fit it — never after.</div>
    <div class="avail sidebar-avail">${icon('clock', 14)}${durationText(s)} on the stand</div>
    <div class="sidebar-included">${s.parts === 'included' ? 'Parts are included in this price.' : s.parts === 'customer' ? 'Parts quoted separately — bring your own if you prefer.' : 'Labour only. Nothing to fit.'}</div>
    <button class="btn btn-black" type="button" data-book="${s.id}">Book this in</button>
    <!-- Deliberately NOT data-booking-link. This button goes to WhatsApp, so it
         is labelled as an enquiry — the old "Book online" label promised a
         scheduler and then opened a chat, which is the wrong way round. The
         message arrives with the job already named. -->
    <a class="btn btn-outline" href="${esc(chatWaLink('Hi — I\'d like to ask about ' + s.title + '.'))}" target="_blank" rel="noopener">${icon('chat', 18)} Enquire about this</a>
    <p class="sidebar-note">${icon('verified', 13)} £${SERVICE_DEFAULTS.deposit} deposit, taken when we confirm your slot.</p>
  `;

  /* ---- Main information column ---- */
  const specRows = [
    ['Category', s.category],
    ['Labour from', priceLabel(s)],
    ['Time in the workshop', durationText(s)],
    ['Parts', partsText(s)],
    ['Ordering', s.partsOrder ? 'Parts may need ordering — allow 2–3 working days' : 'No ordering needed'],
    ['Turnaround', s.sameDay ? 'Usually same day, often while you wait' : 'Booked in — we agree a collection time'],
    ['Quote', 'Free, before any work starts'],
    ['Deposit', money(SERVICE_DEFAULTS.deposit) + ' — comes off the final bill'],
    ['Changes & cancellations', SERVICE_DEFAULTS.cancellationHours + ' hours\' notice']
  ].filter(([, v]) => v !== null && v !== undefined && v !== '');

  document.getElementById('info').innerHTML = `
    <div class="chip-row">
      <span class="chip chip-available">Booking now</span>
      ${s.partsOrder ? '<span class="chip chip-urgent">Parts may need ordering</span>' : ''}
      ${s.sameDay ? '<span class="chip chip-neutral">Same day</span>' : ''}
    </div>
    <span class="eyebrow">${esc(s.category)}</span>
    <h1>${esc(s.title)}</h1>
    <div class="detail-meta detail-meta--icon">${icon('location', 15)} ${esc(CONFIG.address)}</div>

    <div class="rule-labeled">At a glance</div>
    ${specGrid(s)}

    <div class="rule-labeled">About this job</div>
    <p class="detail-desc">${esc(s.description) || 'Full details for this job are available on request — send us a message and we will come back to you with pricing and timings.'}</p>

    ${s.feats.length ? `<div class="detail-feats">${s.feats.map(f => `<span>${esc(f)}</span>`).join('')}</div>` : ''}

    ${s.prep.length ? `<div class="rule-labeled">Before you drop it off</div>
    <ul class="bullets-check">${s.prep.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}

    ${s.aftercare ? `<div class="rule-labeled">Afterwards</div>
    <p class="detail-desc">${esc(s.aftercare)}</p>
    <p class="nearby-links"><a href="${rootPath('care/maintenance.html')}">Full maintenance guide &rarr;</a></p>` : ''}

    <div class="rule-labeled">Job information</div>
    <div class="spec-table"><dl>
      ${specRows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}
    </dl></div>

    <div class="rule-labeled">Good to know</div>
    <div class="nearby-list">
      <div class="n-item">${icon('chat', 18)}<span>Free safety check and quote first</span></div>
      <div class="n-item">${icon('card', 18)}<span>Card, cash or bank transfer</span></div>
      <div class="n-item">${icon('parking', 18)}<span>Parking a 2-minute walk away</span></div>
      <div class="n-item">${icon('transport', 18)}<span>5 minutes from MK Central</span></div>
      <div class="n-item">${icon('access', 18)}<span>Step-free access</span></div>
      <div class="n-item">${icon('bike', 18)}<span>Secure overnight storage for your bike</span></div>
      <div class="n-item">${icon('transport', 18)}<span>Collection &amp; delivery available locally</span></div>
    </div>
    <p class="nearby-links">
      <a href="${rootPath('visit-us.html')}">Getting here &amp; opening hours &rarr;</a>
      &nbsp;·&nbsp; <a href="${rootPath('booking.html')}">How booking works &rarr;</a>
    </p>
  `;

  /* ---- Repeated CTA after the detail content ---- */
  const band = document.getElementById('detail-cta');
  if (band) {
    band.innerHTML = `
      <div class="detail-cta-band">
        <div>
          <h3>Ready to book ${s.title.toLowerCase()}?</h3>
          <p>${[priceText(s), durationText(s), '£' + SERVICE_DEFAULTS.deposit + ' deposit to hold the slot'].join(' · ')}</p>
        </div>
        <button class="btn btn-accent" type="button" data-book="${s.id}">Book this in</button>
      </div>`;
  }

  /* ---- Similar services (same ServiceCard component as the menu) ---- */
  const similar = SERVICES
    .filter(x => x.id !== s.id)
    .sort((a, b) => (b.category === s.category) - (a.category === s.category))
    .slice(0, 3);
  document.getElementById('similar').innerHTML = similar.map(ServiceCard).join('');
}
