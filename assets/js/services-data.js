/* Single source of truth for the workshop menu.
   Used by the services grid, the individual service pages, and the booking modal.

   ─────────────────────────────────────────────────────────────────────────────
   STATUS: placeholder pricing and timings.
   Every price, duration and description below is a plausible stand-in so the
   site can be seen working end to end. Confirm each one with the workshop
   before go-live — see the checklist in README.md.
   ───────────────────────────────────────────────────────────────────────────── */

const SERVICE_DEFAULTS = {
  deposit: 20,              // booking deposit, comes off the final bill
  consultation: true,       // a free safety check and quote comes before every job
  cancellationHours: 48     // notice needed to move or cancel without losing the deposit
};

/* ─── Categories ──────────────────────────────────────────────────────────
   The slug drives the colour accent (see `body[data-category]` in style.css)
   and the placeholder artwork below. */
const CATEGORIES = [
  { name: 'Servicing',      slug: 'servicing',         blurb: 'Safety checks, tune-ups, full services and rebuilds.' },
  { name: 'Wheels & Tyres', slug: 'wheels-tyres',      blurb: 'Punctures, tubeless, truing, hubs and hand-built wheels.' },
  { name: 'Gears & Brakes', slug: 'drivetrain-brakes', blurb: 'Indexing, cables, chains, cassettes and hydraulic bleeds.' },
  { name: 'E-Bikes',        slug: 'ebikes',            blurb: 'Motor diagnostics, battery health, lights and wiring.' },
  { name: 'Bikes & Parts',  slug: 'bikes-parts',       blurb: 'Pre-loved bikes for sale, part-exchange and custom builds.' }
];

/* Deep, desaturated grounds so the generated artwork sits inside the dark
   palette rather than fighting it. Every one runs from near-black into its
   own category colour, and the blaze overlay is shared. */
const CATEGORY_ART = {
  'servicing':         ['#0A0E16', '#4A1C0A'],   /* near-black → blaze */
  'wheels-tyres':      ['#0A0E16', '#123A52'],   /* near-black → sky */
  'drivetrain-brakes': ['#0A0E16', '#4A4410'],   /* near-black → volt */
  'ebikes':            ['#0A0E16', '#123A2A'],   /* near-black → green */
  'bikes-parts':       ['#0A0E16', '#4A3308']    /* near-black → amber */
};

function categorySlug(name) {
  const found = CATEGORIES.find(c => c.name === name);
  return found ? found.slug : String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-');
}
function escapeXml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* Self-contained artwork so no listing ever shows a broken image before the real
   workshop photography arrives. Two wheels and a frame line, abstracted — set
   `images` on a service to use real photographs instead. */
function placeholderImage(categoryName, label, variant) {
  const [from, to] = CATEGORY_ART[categorySlug(categoryName)] || ['#0A0E16', '#1C2432'];
  const v = variant || 0;
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width="1200" height="800">' +
      '<defs>' +
        '<linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0" stop-color="' + from + '"/><stop offset="1" stop-color="' + to + '"/>' +
        '</linearGradient>' +
        '<linearGradient id="s" x1="0" y1="0" x2="1" y2="0">' +
          '<stop offset="0" stop-color="#F7FA61" stop-opacity="0"/>' +
          '<stop offset=".5" stop-color="#FA5122" stop-opacity=".7"/>' +
          '<stop offset="1" stop-color="#8ED0FB" stop-opacity="0"/>' +
        '</linearGradient>' +
        '<radialGradient id="glow" cx="50%" cy="50%">' +
          '<stop offset="0" stop-color="#FA5122" stop-opacity=".3"/>' +
          '<stop offset="1" stop-color="#FA5122" stop-opacity="0"/>' +
        '</radialGradient>' +
      '</defs>' +
      '<rect width="1200" height="800" fill="url(#g)"/>' +
      '<circle cx="' + (940 - v * 150) + '" cy="' + (200 + v * 110) + '" r="330" fill="url(#glow)"/>' +
      /* Two wheels and the frame between them — the outline of a bike, not a bike. */
      '<g fill="none" stroke="url(#s)" stroke-linecap="round" stroke-linejoin="round">' +
        '<circle cx="' + (330 + v * 18) + '" cy="565" r="150" stroke-width="3"/>' +
        '<circle cx="' + (890 + v * 18) + '" cy="565" r="150" stroke-width="3"/>' +
        '<path d="M' + (330 + v * 18) + ' 565 L570 565 L680 350 L' + (890 + v * 18) + ' 565" stroke-width="2"/>' +
        '<path d="M570 565 L650 350 L790 350" stroke-width="2"/>' +
        '<circle cx="570" cy="565" r="48" stroke-width="2"/>' +
      '</g>' +
      '<text x="600" y="190" text-anchor="middle" font-family="Bitter, Roboto Slab, Georgia, serif" ' +
        'font-size="60" font-weight="600" fill="#F4F7FB">' + escapeXml(label) + '</text>' +
      '<text x="600" y="242" text-anchor="middle" font-family="Inter, Segoe UI, sans-serif" ' +
        'font-size="20" letter-spacing="4" fill="#F7FA61" fill-opacity=".85">PHOTOGRAPHY COMING SOON</text>' +
    '</svg>';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function service(id, name, category, overrides) {
  return Object.assign({
    id, name, title: name, category,
    price: null,              // "from" labour price in £. 0 is a real price (the free check).
    priceType: 'from',        // 'fixed' | 'from' | 'contact' — sheet column price_type
    duration: null,           // minutes on the workstand
    parts: null,              // 'included' | 'customer' | null (labour only, nothing to fit)
    partsOrder: false,        // parts usually have to be ordered — allow 2–3 working days
    sameDay: false,           // normally back the same day, often while you wait
    featured: false,          // read from the sheet; no featured component on this site yet
    // Every service in this fallback set has a services/<id>.html page on disk.
    // A service added in the sheet does not, so its card links to booking
    // instead — see ServiceCard() in main.js.
    hasPage: true,
    description: null,
    feats: [],
    prep: [],
    aftercare: null,
    images: [
      placeholderImage(category, name, 0),
      placeholderImage(category, name, 1),
      placeholderImage(category, name, 2)
    ],
    alt: name + ' at Spoke & Sprocket'
  }, overrides || {});
}

const SERVICES = [

  /* ─── Servicing ──────────────────────────────────────────────────────── */
  service('safety-check', 'Free Safety Check', 'Servicing', {
    price: 0, duration: 20, parts: null, sameDay: true,
    description: 'A free thirty-point look over the whole bike — brakes, tyres, bearings, chain wear, frame and wheels. You leave with a written list of what needs doing, what can wait, and what each job costs. No appointment needed and no obligation to book any of it.',
    feats: ['No appointment needed', 'Written report', 'Itemised, priced quote', 'About 20 minutes'],
    prep: ['Just bring the bike in — you are welcome to wait with it', 'Tell us about any noise or bad habit you have noticed', 'Bring it as you ride it, mud and all'],
    aftercare: 'Keep the report. Anything we quote on it is held at that price for 30 days.'
  }),
  service('essential-service', 'Essential Service', 'Servicing', {
    price: 45, duration: 60, parts: 'customer', sameDay: true,
    description: 'The one most bikes actually need. Gears indexed, brakes adjusted, wheels trued in the frame, every bolt torqued, tyres checked and the drivetrain cleaned and re-lubed. Everything that can be put right without replacing anything.',
    feats: ['Gears and brakes set up', 'Wheels trued', 'Torque check throughout', 'Usually same day'],
    prep: ['Drop off before 10am for a same-day return', 'Take off panniers, lights and computers if you can', 'Tell us what has been creaking'],
    aftercare: 'Ride it for a week, then bring it back for a free re-adjustment — cables always bed in.'
  }),
  service('full-service', 'Full Service', 'Servicing', {
    price: 85, duration: 150, parts: 'customer',
    description: 'Everything in the Essential Service, plus wheels out, hubs and bottom bracket checked for play, headset adjusted, drivetrain degreased off the bike and the frame cleaned properly. What to book if the bike has been through a winter without help.',
    feats: ['Drivetrain degreased off the bike', 'Bearings checked and adjusted', 'Headset and hubs serviced', 'Frame cleaned and polished'],
    prep: ['Allow us the bike for a full day', 'Tell us if you need it back by a fixed time', 'Take off anything you would rather we did not handle'],
    aftercare: 'Worth doing once a year, or twice if you ride through the winter.'
  }),
  service('premium-rebuild', 'Strip & Rebuild', 'Servicing', {
    price: 180, duration: 360, parts: 'customer', partsOrder: true,
    description: 'The bike comes apart down to the bare frame. Every bearing cleaned or replaced, every thread chased and greased, cables and housing renewed, then built back up and set up from scratch. The right call before a long trip, or on a good frame that has been neglected.',
    feats: ['Down to the bare frame', 'All bearings renewed', 'New cables and housing', 'Two to three days with us'],
    prep: ['Book this one ahead — we hold a bench for it', 'We quote every part before we order it', 'Expect two to three working days'],
    aftercare: 'Come back at 100 miles for a free check-over while everything settles.'
  }),
  service('new-bike-build', 'Boxed Bike Build', 'Servicing', {
    price: 40, duration: 60, parts: null, sameDay: true,
    description: 'Bought a bike online? We build it out of the box properly — bars aligned, brakes bedded in, gears indexed, everything torqued to spec and safety checked before you ride it. About half of the boxed bikes we see arrive with something wrong.',
    feats: ['Torqued to manufacturer spec', 'Gears and brakes set up', 'Safety checked and signed off', 'Packaging taken away'],
    prep: ['Bring the box and every small parts bag', 'Bring the manual if there is one'],
    aftercare: 'Free re-adjustment at 100 miles. A new bike always needs one.'
  }),
  /* No services/collection-delivery.html on disk, so this card links to booking
     rather than a detail page — see hasPage in ServiceCard(). */
  service('collection-delivery', 'Collection & Delivery', 'Servicing', {
    price: 10, duration: 45, parts: null, sameDay: true, hasPage: false,
    description: 'We\'ll collect the bike from you, do the work and bring it back. Priced by distance and agreed before we set off — free within two miles on any job over £50.',
    feats: ['Free within 2 miles on jobs over £50', 'Priced by distance', 'Agreed before we set off', 'Evening drop-backs available'],
    prep: ['Tell us your postcode and we will quote the trip', 'Be in for a 1-hour window, or leave it somewhere safe we can reach'],
    aftercare: 'Same service either way — the bike comes back with the same written job sheet.'
  }),
  service('bike-fit', 'Bike Fit & Position Setup', 'Servicing', {
    price: 60, duration: 90, parts: null,
    description: 'Saddle height, setback, reach and bar position measured and set to you rather than to the shop floor. For anyone with sore knees, numb hands or a neck that aches after an hour.',
    feats: ['Measured, not guessed', 'Cleat alignment included', 'Written record of your numbers', 'Free follow-up tweak'],
    prep: ['Bring the shoes and shorts you actually ride in', 'Allow the full 90 minutes'],
    aftercare: 'Give it two weeks before you judge it, then come back for a free adjustment.'
  }),

  /* ─── Wheels & Tyres ─────────────────────────────────────────────────── */
  service('puncture-repair', 'Puncture Repair', 'Wheels & Tyres', {
    price: 12, duration: 20, parts: 'customer', sameDay: true,
    description: 'Wheel off, tube patched or replaced, and — the bit most people skip — the inside of the tyre checked for whatever caused it. Otherwise the new tube goes the same way inside a mile.',
    feats: ['Cause found, not just the hole', 'Tubes from £6 if you need one', 'While you wait', 'Both wheels checked over'],
    prep: ['Bring the whole bike rather than just the wheel if you can', 'Tell us if it keeps happening in the same spot'],
    aftercare: 'Check your pressures weekly. Most punctures are an underinflated tyre pinching.'
  }),
  service('tyre-tube-fitting', 'Tyre & Tube Fitting', 'Wheels & Tyres', {
    price: 15, duration: 25, parts: 'customer', sameDay: true,
    description: 'New tyres fitted, seated evenly and inflated to the right pressure for your weight and the surface you ride on. Bring your own or buy from our stock.',
    feats: ['Bring your own or buy here', 'Pressure set to you, not to the sidewall', 'Rim tape checked', 'While you wait'],
    prep: ['Tell us where you ride — road, canal path, commute', 'Bring the old tyre if you want the same again'],
    aftercare: 'Re-check the pressure after the first ride, then weekly.'
  }),
  service('wheel-truing', 'Wheel Truing', 'Wheels & Tyres', {
    price: 20, duration: 40, parts: null, sameDay: true,
    description: 'Buckles and hops taken out on the truing stand, with spoke tension evened up across the whole wheel so it stays straight rather than drifting back inside a fortnight.',
    feats: ['On the stand, not in the frame', 'Tension evened all round', 'Lateral and radial', 'Price is per wheel'],
    prep: ['Bring the bike, or just the wheel', 'Tell us if the wheel has taken a hard hit'],
    aftercare: 'A newly trued wheel sometimes wants one small follow-up. That one is free.'
  }),
  service('wheel-build', 'Hand-built Wheel', 'Wheels & Tyres', {
    price: 70, duration: 120, parts: 'customer', partsOrder: true,
    description: 'A wheel laced, tensioned and stress-relieved by hand around your choice of hub and rim. Stronger than a machine-built wheel at the same money, and rebuildable for years afterwards.',
    feats: ['Laced and tensioned by hand', 'Your choice of hub and rim', 'Tension logged for you', 'Labour per wheel'],
    prep: ['Talk to us before you buy parts — we will spec it with you', 'Allow three to five working days for parts'],
    aftercare: 'Bring it back at 200 miles for a free re-tension.'
  }),
  service('hub-service', 'Hub Service & Bearings', 'Wheels & Tyres', {
    price: 35, duration: 75, parts: 'customer',
    description: 'Hubs stripped, old grease cleaned out, bearings inspected or replaced, then re-greased and set with no play and no drag. This is the fix for the rumble you can feel through the bars.',
    feats: ['Cup-and-cone or cartridge', 'Freehub cleaned and greased', 'Play and drag set properly', 'Price is per wheel'],
    prep: ['Bring the bike, or the wheels on their own', 'Cartridge bearings may need ordering — we will check first'],
    aftercare: 'Never jet-wash the hubs. It drives water straight past the seals.'
  }),
  service('tubeless-setup', 'Tubeless Conversion', 'Wheels & Tyres', {
    price: 35, duration: 45, parts: 'customer',
    description: 'Rims taped, valves fitted, tyres seated and sealant added, then left overnight to prove it holds pressure before we hand it back. Fewer punctures, and a noticeably better ride at lower pressures.',
    feats: ['Tape, valves and sealant', 'Held overnight to check the seal', 'Both wheels', 'Old tubes returned to you'],
    prep: ['Check your rims and tyres are tubeless-ready — ask us and we will tell you', 'Leave the bike with us overnight'],
    aftercare: 'Top the sealant up every six months. It dries out whether you ride or not.'
  }),

  /* ─── Gears & Brakes ─────────────────────────────────────────────────── */
  service('gear-adjustment', 'Gear Adjustment & Indexing', 'Gears & Brakes', {
    price: 18, duration: 30, parts: null, sameDay: true,
    description: 'Cable tension, limit screws and hanger alignment set so every shift lands first time. If the chain drops, hesitates, or ghost-shifts under load, this is the fix.',
    feats: ['Derailleur hanger checked', 'Front and rear indexed', 'Limit screws set', 'While you wait'],
    prep: ['Ride it in so we can hear the problem', 'Tell us which gears misbehave'],
    aftercare: 'New cables stretch. Bring it back inside a month for a free re-index.'
  }),
  service('drivetrain-replacement', 'Chain, Cassette & Chainring', 'Gears & Brakes', {
    price: 40, duration: 90, parts: 'customer', partsOrder: true,
    description: 'A worn chain quietly eats the cassette and the chainrings, so we measure all three and replace only what has actually gone. Fitted, sized and indexed, with the old parts put in front of you.',
    feats: ['Chain wear measured first', 'Only what is worn gets replaced', 'Old parts shown to you', 'Labour price; parts quoted'],
    prep: ['Bring the bike in for a free measurement first', 'Common parts are in stock; the rest take 2–3 days'],
    aftercare: 'Change the chain every 2,000 miles or so and one cassette will last three chains.'
  }),
  service('brake-adjustment', 'Brake Adjustment & Pads', 'Gears & Brakes', {
    price: 18, duration: 30, parts: 'customer', sameDay: true,
    description: 'Pads renewed if they are down, rotors or rims trued and cleaned, levers set to your hand, and everything bedded in before you leave. Rim and disc brakes both.',
    feats: ['Rim or disc', 'Rotors trued and cleaned', 'Lever reach set to you', 'Bedded in before you go'],
    prep: ['Tell us whether they squeal, rub or feel spongy', 'Do not spray anything on the rotors before you come in'],
    aftercare: 'Never touch the braking surface with your fingers. The oil on your skin is what makes them squeal.'
  }),
  service('hydraulic-bleed', 'Hydraulic Brake Bleed', 'Gears & Brakes', {
    price: 35, duration: 45, parts: null, sameDay: true,
    description: 'Air out, fresh fluid in, bite point set where you want it. Fixes a lever that pulls to the bar, or a brake that feels vague at the top of the stroke.',
    feats: ['Both brakes, one price', 'Correct fluid for your system', 'Bite point set to you', 'While you wait'],
    prep: ['Tell us the brake make and model if you know it', 'Say whether you like the bite early or late'],
    aftercare: 'Worth doing yearly. Brake fluid absorbs water even on a bike that lives indoors.'
  }),
  service('cable-replacement', 'Gear & Brake Cables', 'Gears & Brakes', {
    price: 30, duration: 60, parts: 'customer', sameDay: true,
    description: 'Inner cables and outer housing renewed, routed cleanly, cut to length, and then everything set up from scratch. The cheapest job on the menu that makes an old bike feel new.',
    feats: ['Inners and outers', 'Cut and routed properly', 'Full re-index included', 'Internal routing welcome'],
    prep: ['Tell us if the cables run inside the frame — it takes longer', 'Allow half a day for internally routed bikes'],
    aftercare: 'Free re-adjustment inside the first month, once the cables have settled.'
  }),
  service('bottom-bracket', 'Bottom Bracket Replacement', 'Gears & Brakes', {
    price: 35, duration: 60, parts: 'customer', partsOrder: true,
    description: 'The creak under load, usually. Cranks off, shell faced and cleaned, new bottom bracket fitted with the right grease or retaining compound, cranks torqued back on.',
    feats: ['Shell cleaned and chased', 'Threaded or press-fit', 'Cranks torqued to spec', 'Labour price; parts quoted'],
    prep: ['Let us diagnose the creak first — it is free, and it is not always the bottom bracket', 'Press-fit parts may need ordering'],
    aftercare: 'If the creak comes back inside a month, bring it in. That one is on us.'
  }),

  /* ─── E-Bikes ────────────────────────────────────────────────────────── */
  service('ebike-service', 'E-Bike Full Service', 'E-Bikes', {
    price: 95, duration: 180, parts: 'customer', partsOrder: true,
    description: 'A full mechanical service built around the extra weight and torque an e-bike puts through its drivetrain and brakes, plus a diagnostic read of the motor and a written battery health report.',
    feats: ['Motor diagnostics included', 'Battery health report', 'Drivetrain wear measured', 'Torque-rated brake check'],
    prep: ['Bring the battery, the key and the charger', 'Charge it to at least 50% so we can test under load', 'Tell us the motor system — Bosch, Shimano, Bafang…'],
    aftercare: 'Service an e-bike twice a year. The motor roughly doubles the wear on everything behind it.'
  }),
  service('ebike-diagnostics', 'E-Bike Diagnostics', 'E-Bikes', {
    price: 30, duration: 45, parts: null, sameDay: true,
    description: 'Error codes read, firmware checked, connectors, sensors and wiring tested to work out why the assist has stopped or keeps cutting in and out. The fee comes off the repair if you go ahead with it.',
    feats: ['Error codes read', 'Firmware checked', 'Fee comes off the repair', 'Most major systems'],
    prep: ['Bring the battery, the key and the display', 'Write down exactly when the fault happens'],
    aftercare: 'Note any error code and when it appeared. It halves the diagnosis next time.'
  }),
  service('battery-health-check', 'Battery Health Check', 'E-Bikes', {
    price: 25, duration: 30, parts: null, sameDay: true,
    description: 'Capacity measured against the original spec, cell balance and charge cycles read off, contacts and casing inspected. Tells you whether the range you have lost is the battery or the rider.',
    feats: ['Real capacity measured', 'Cycle count and cell balance', 'Written report', 'While you wait'],
    prep: ['Bring the battery and its charger', 'Charge it fully the night before'],
    aftercare: 'Store a battery at about 60%, somewhere dry and above freezing. Never at empty.'
  }),
  service('lights-electrics', 'Lights, Dynamo & Wiring', 'E-Bikes', {
    price: 25, duration: 45, parts: 'customer', sameDay: true,
    description: 'Dynamo hubs, hub-powered lights, USB chargers and battery lights fitted and wired tidily, with the cabling routed so it cannot catch or rub through.',
    feats: ['Dynamo or battery', 'Cabling routed and secured', 'Front and rear', 'Legal for road use'],
    prep: ['Bring the lights if you already have them', 'Say whether you want a USB charge port too'],
    aftercare: 'Check the connectors after the first wet ride, and tell us if anything flickers.'
  }),

  /* ─── Bikes & Parts ──────────────────────────────────────────────────── */
  service('preloved-bikes', 'Pre-loved Bikes for Sale', 'Bikes & Parts', {
    price: 120, duration: null, parts: 'included', sameDay: true,
    description: 'Every used bike we sell has been through a full service, had its worn parts replaced and been signed off on the workstand before it reaches the floor. Prices start at £120, and each one comes with a three-month warranty and a free first service.',
    feats: ['Fully serviced before sale', '3-month warranty', 'Free first service', 'Part-exchange welcome'],
    prep: ['Come in and ride them — we would much rather you did', 'Bring your old bike if you want it valued against the price'],
    aftercare: 'Book the free first service at about six weeks. It is already paid for.'
  }),
  service('we-buy-parts', 'We Buy Bikes & Parts', 'Bikes & Parts', {
    price: null, duration: 30, parts: null, sameDay: true,
    description: 'We buy complete bikes, wheelsets, groupsets, forks and boxes of good used parts. Bring them in and you get a cash or part-exchange offer the same day, whatever condition they are in. Nothing usable ever goes in the skip.',
    feats: ['Cash or part-exchange', 'Same-day offer', 'Any condition considered', 'Free valuation'],
    prep: ['Bring the parts in, or send photos first and we will give you a range', 'Bring proof of purchase for anything high-value'],
    aftercare: 'A part-exchange valuation is held for 14 days if you want to think about it.'
  }),
  service('custom-build', 'Custom Build', 'Bikes & Parts', {
    price: 120, duration: 240, parts: 'customer', partsOrder: true,
    description: 'A frame and a pile of parts turned into a finished bike — or a whole build specced with you from scratch. The labour price covers the build; parts are quoted separately and itemised.',
    feats: ['Your frame or ours', 'Parts specced with you', 'Open, itemised quote', 'Bike fit at half price'],
    prep: ['Come in and talk it through before buying anything', 'Allow a week or two for parts to land'],
    aftercare: 'The first service at 100 miles is included in the build price.'
  })
];

/* ─── Used bike stock (bikes-for-sale.html) ────────────────────────────
   ⚠ PLACEHOLDER STOCK — none of these bikes exist. Replace with the real floor.
   `sold: true` keeps a bike listed behind a Sold badge, which is what stops the
   page looking empty midweek. */
const USED_BIKES = [
  { id: 'ub-01', name: 'Trek FX 2 Hybrid',             type: 'Hybrid',   size: 'M · 54cm',    price: 285, year: 2021, gears: '3x8',  condition: 'Excellent', note: 'A commuter that has barely been used. New chain, cassette and tyres fitted here.' },
  { id: 'ub-02', name: 'Specialized Allez Road',       type: 'Road',     size: 'L · 58cm',    price: 420, year: 2019, gears: '2x9',  condition: 'Very good', note: 'Alloy frame, carbon fork. New bar tape and a full drivetrain replacement.' },
  { id: 'ub-03', name: 'Carrera Vengeance Hardtail',   type: 'Mountain', size: 'S · 16in',    price: 165, year: 2020, gears: '3x8',  condition: 'Good',      note: 'Fresh disc pads and a serviced fork. Honest scuffs along the top tube.' },
  { id: 'ub-04', name: 'Raleigh Pioneer Step-through', type: 'Hybrid',   size: 'M · 19in',    price: 145, year: 2018, gears: '1x7',  condition: 'Good',      note: 'Mudguards, rack and hub dynamo already fitted. An ideal short-hop town bike.' },
  { id: 'ub-05', name: 'Apollo Junior 24"',            type: 'Kids',     size: '24in wheel',  price: 95,  year: 2022, gears: '1x6',  condition: 'Very good', note: 'Outgrown rather than worn out. New tyres and grips, brakes set light for small hands.' },
  { id: 'ub-06', name: 'Frog 52 Kids Bike',            type: 'Kids',     size: '20in wheel',  price: 120, year: 2021, gears: '1x8',  condition: 'Excellent', note: 'The one to buy if you want it to hold its value. Fully serviced and ready to go.' },
  { id: 'ub-07', name: 'Cube Touring Hybrid E-Bike',   type: 'E-Bike',   size: 'L · 58cm',    price: 940, year: 2020, gears: '1x10', condition: 'Very good', note: 'Bosch motor. Battery tested at 87% of original capacity and the report comes with it.' },
  { id: 'ub-08', name: 'Ribble CGR Gravel',            type: 'Gravel',   size: 'M · 54cm',    price: 680, year: 2021, gears: '1x11', condition: 'Excellent', note: 'Hydraulic discs, set up tubeless here and holding pressure. One owner from new.' },
  { id: 'ub-09', name: 'Brompton M3L Folding',         type: 'Folding',  size: 'One size',    price: 620, year: 2017, gears: '1x3',  condition: 'Good',      note: 'Hinges serviced and a new rear suspension block. Marks on the folding clamps.' },
  { id: 'ub-10', name: 'Giant Escape 3 Hybrid',        type: 'Hybrid',   size: 'S · 47cm',    price: 175, year: 2019, gears: '3x7',  condition: 'Good',      note: 'A small frame and a good first grown-up bike. New brake pads and cables.' },
  { id: 'ub-11', name: 'Boardman Team Carbon',         type: 'Road',     size: 'M · 54cm',    price: 780, year: 2018, gears: '2x11', condition: 'Very good', note: 'Carbon frame, checked for damage before we put it out on the floor.', sold: true },
  { id: 'ub-12', name: 'Voodoo Bizango Hardtail',      type: 'Mountain', size: 'L · 20in',    price: 340, year: 2020, gears: '1x11', condition: 'Very good', note: 'Trail hardtail. Fork serviced, new grips and pads throughout.', sold: true }
];

/* ─── Derived helpers ─────────────────────────────────────────────────── */
function money(n) { return '£' + n.toLocaleString(); }
function serviceById(id) { return SERVICES.find(s => s.id === id); }
/* Zero is a real price here — the free safety check — so it has to survive the
   check that turns a missing price into "on quote". Never test `s.price` for
   truthiness; use this. */
function priceOf(s) { return s.price !== null && s.price !== undefined ? s.price : null; }

/* price_type from the sheet: 'fixed' → £50, 'from' → From £50, 'contact' →
   On quote. A missing price always means 'contact' whatever the column says,
   because there is no figure to print. */
function priceKind(s) {
  if (priceOf(s) === null) return 'contact';
  const t = String(s.priceType || '').toLowerCase();
  return (t === 'fixed' || t === 'contact') ? t : 'from';
}
function priceText(s) {
  const kind = priceKind(s), p = priceOf(s);
  if (kind === 'contact') return 'Price on quote';
  if (p === 0) return 'Free';
  return kind === 'fixed' ? money(p) : 'from ' + money(p);
}
function priceLabel(s) {
  const kind = priceKind(s), p = priceOf(s);
  if (kind === 'contact') return 'On quote';
  return p === 0 ? 'Free' : money(p);
}
/* The small "from" caption next to a price — shown only when the price really
   is a starting price, so a fixed £12 puncture repair does not read "from £12". */
function showsFromCaption(s) { return priceKind(s) === 'from' && priceOf(s) > 0; }

/* Durations read as "2 hrs 30 mins" rather than "150 minutes", which is how
   people actually think about how long the bike will be away. */
function durationText(s) {
  if (!s.duration) return 'Time on quote';
  const h = Math.floor(s.duration / 60), m = s.duration % 60;
  if (!h) return m + ' mins';
  return h + (h > 1 ? ' hrs' : ' hr') + (m ? ' ' + m + ' mins' : '');
}
function partsText(s) {
  if (s.parts === 'included') return 'Included';
  if (s.parts === 'customer') return 'Quoted separately';
  return 'None needed';
}
function serviceValue(s, key) { return s[key] !== undefined && s[key] !== null ? s[key] : SERVICE_DEFAULTS[key]; }

/* ─── Category tiles (homepage) ───────────────────────────────────────── */
function categoryList() {
  return CATEGORIES.filter(c => SERVICES.some(s => s.category === c.name));
}
function categoryCount(name) { return SERVICES.filter(s => s.category === name).length; }

/* A filter is only shown once EVERY service has that field. Filtering on a
   partially-populated field would silently hide services whose value is merely
   unknown, which reads to the visitor as "they don't do that". */
function hasFilterableData(field) { return SERVICES.every(s => s[field] !== null && s[field] !== undefined); }

/* Base path for links built in JavaScript. */
const SITE_BASE = (function () {
  const el = document.querySelector('link[rel="stylesheet"][href*="assets/css/style.css"]');
  const href = el ? el.getAttribute('href') : '';
  return href.replace(/assets\/css\/style\.css.*$/, '');
})();
function rootPath(rel) { return SITE_BASE + rel; }

function specCell(label, value, on, iconName) {
  return `<div class="spec-cell"><span class="spec-label">${icon(iconName, 14)}${label}</span><span class="spec-value${on ? ' on' : ''}">${value}</span></div>`;
}
function specGrid(s) {
  return `<div class="spec-grid">
    ${specCell('Time in the workshop', durationText(s), false, 'clock')}
    ${specCell('Labour from', priceLabel(s), priceOf(s) === 0, 'price')}
    ${specCell('Parts', partsText(s), s.parts === 'included', 'cog')}
    ${specCell('Deposit', money(SERVICE_DEFAULTS.deposit), false, 'card')}
  </div>`;
}
