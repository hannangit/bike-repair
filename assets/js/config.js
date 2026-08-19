/* Site-wide configuration and the FALLBACK content set.

   ─────────────────────────────────────────────────────────────────────────
   Everything in this file is a fallback. The live values come from Google
   Sheets via data-layer.js, which overwrites these in place on page load.
   They are kept here so the website renders correctly and instantly when the
   sheet is unreachable, when a visitor is offline, and on the very first paint
   before any network request has finished.

   Edit these only to change what the site falls back TO. To change what the
   site actually shows, edit the Google Sheet — see sheets/README.md.

   ⚠ Every contact detail here is a PLACEHOLDER. Phone numbers use Ofcom's
   reserved 07700 900xxx range so nothing can dial a real person by accident.
   ───────────────────────────────────────────────────────────────────────── */

/* The Apps Script web app that publishes the content sheet as JSON.
   Public, read-only, and parameterless — there is no key or token here to
   leak, because the endpoint accepts no input. Blank it out and the site runs
   permanently on the fallback data below. */
const CONTENT_API = 'https://script.google.com/macros/s/AKfycbzPys6xBacyjAnDysiisYfNHEdy0fTN2pYAEhTqvS_JFxdrVoejVK3qCZN0SJ3zD3OF/exec';

const CONFIG = {
  // 1. Sign up free at https://formspree.io, create a form, and paste its endpoint URL here.
  //    Until this is set, the booking form shows a demo confirmation and sends nothing.
  //    Not sheet-controlled: it is plumbing, not business content.
  formspreeEndpoint: 'https://formspree.io/f/YOUR_FORM_ID',

  // 2. Calendly scheduling link. Sheet key: booking_url.
  bookingUrl: 'https://calendly.com/hannanahmad12-i4z0',

  // 3. Show the scheduler inline on book-appointment.html as well as in popups.
  //    Not sheet-controlled: a layout decision, not business content.
  bookingEmbedInline: true,

  // 4. Optional: a form for warranty questions or complaints (Google Forms, Typeform…).
  complaintsFormUrl: '',

  /* ---- Sheet-controlled from here down (tab: Business) ---- */
  businessName: 'Spoke & Sprocket',
  legalName: 'Spoke & Sprocket Cycle Works Ltd',
  companyNumber: '[00000000]',
  accreditationNumber: '[000000]',
  insurer: '[insurer]',

  whatsapp: 'https://wa.me/447700900123',
  phone: '+44 7700 900123',
  phoneHref: 'tel:+447700900123',
  email: 'hello@spokeandsprocket.co.uk',
  emailFeedback: 'feedback@spokeandsprocket.co.uk',

  address: 'Unit 4, Silbury Arcade, Central Milton Keynes, MK9 3AG',
  addressLines: ['Unit 4, Silbury Arcade', 'Central Milton Keynes', 'MK9 3AG'],
  postcode: 'MK9 3AG',
  mapsQuery: 'Silbury Arcade, Central Milton Keynes, MK9 3AG',

  // 5. Social. Leave blank and the icon is simply not rendered, rather than
  //    linking somewhere that doesn't exist.
  instagram: '',
  facebook: '',

  introText: 'Back on the road by Friday',
  usedBikeWarrantyMonths: 3
};

/* Announcement ticker — fallback for Promotions rows of type "marquee".
   The track holds the list twice and the keyframe translates -50%, so the loop
   wraps with no seam. */
const TICKER_MESSAGES = [
  'Free safety check on any bike — no appointment needed',
  'Punctures and gear tweaks fixed while you wait',
  'Serviced pre-loved bikes in stock from £120, all with a 3-month warranty',
  'We buy bikes, wheels and groupsets — bring them in for a same-day cash offer'
];

/* The floating offer card — fallback for the first Promotions row of type
   "popup". `action` mirrors the sheet's button_url: a `book:<id>` value opens
   the booking form for that job, an http(s) value is followed as a link. */
const PROMO_POPUP = {
  title: 'Free Safety Check',
  text: 'A free thirty-point check and a written, priced quote — no appointment, no obligation to book any of the work.',
  buttonText: 'Book my free check',
  action: 'book:safety-check'
};

/* Opening hours, in one place so the header, footer and Visit Us page agree.
   Sheet keys: opening_monday … opening_sunday. */
const OPENING_HOURS = [
  { day: 'Monday',    hours: '9:00 – 18:00' },
  { day: 'Tuesday',   hours: '9:00 – 18:00' },
  { day: 'Wednesday', hours: '9:00 – 18:00' },
  { day: 'Thursday',  hours: '9:00 – 19:00' },
  { day: 'Friday',    hours: '9:00 – 19:00' },
  { day: 'Saturday',  hours: '8:30 – 17:00' },
  { day: 'Sunday',    hours: 'Closed' }
];

/* ⚠ PLACEHOLDER ROSTER — fallback for the Team tab. Names, roles and contact
   details are invented; phone numbers use Ofcom's reserved fictional range.
   `lead: true` renders the large owner card; everyone else fills the grid. */
const TEAM = [
  { id: 'tm-01', name: 'Danny Keane',  role: 'Owner & Head Mechanic',      specialisms: ['Full builds', 'Wheel building', 'Frame work'],
    bio: 'I opened this workshop because I was tired of watching people get sold a whole new drivetrain when the chain was the only thing worn. If I can’t show you the part, I’m not charging you for it.',
    image: '', phone: '+44 7700 900123', email: 'danny@spokeandsprocket.co.uk', whatsapp: '447700900123', lead: true },
  { id: 'tm-02', name: 'Rosa Okonjo',  role: 'E-Bike Technician',          specialisms: ['Motor diagnostics', 'Batteries', 'Wiring'],
    bio: '', image: '', phone: '+44 7700 900124', email: 'rosa@spokeandsprocket.co.uk', whatsapp: '', lead: false },
  { id: 'tm-03', name: 'Sam Bright',   role: 'Wheel Builder',              specialisms: ['Hand-built wheels', 'Truing', 'Hubs'],
    bio: '', image: '', phone: '+44 7700 900125', email: 'sam@spokeandsprocket.co.uk', whatsapp: '', lead: false },
  { id: 'tm-04', name: 'Marek Hruby',  role: 'Servicing & Drivetrain',     specialisms: ['Full services', 'Gears', 'Hydraulics'],
    bio: '', image: '', phone: '+44 7700 900126', email: 'marek@spokeandsprocket.co.uk', whatsapp: '', lead: false },
  { id: 'tm-05', name: 'Jodie Palmer', role: 'Used Bikes & Valuations',    specialisms: ['Part-exchange', 'Refurbishment', 'Bike fit'],
    bio: '', image: '', phone: '+44 7700 900127', email: 'jodie@spokeandsprocket.co.uk', whatsapp: '', lead: false },
  { id: 'tm-06', name: 'Amrit Thandi', role: 'Mechanic & Apprentice Lead', specialisms: ['Punctures', 'Safety checks', 'Kids’ bikes'],
    bio: '', image: '', phone: '+44 7700 900128', email: 'amrit@spokeandsprocket.co.uk', whatsapp: '', lead: false }
];

/* Fallback for the Locations tab. The first active location supplies the
   address shown in the footer, on the homepage and on Find Us. */
const LOCATIONS = [
  { id: 'loc-01', name: 'Central Milton Keynes',
    address: 'Unit 4, Silbury Arcade, Central Milton Keynes', postcode: 'MK9 3AG',
    phone: '+44 7700 900123', mapsQuery: 'Silbury Arcade, Central Milton Keynes, MK9 3AG' }
];

function mapEmbedUrl() { return 'https://www.google.com/maps?q=' + encodeURIComponent(CONFIG.mapsQuery) + '&output=embed'; }
function mapsLinkUrl() { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(CONFIG.mapsQuery); }
