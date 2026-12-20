// Share page for one event: yendidii.com/e/<event-name>-<first 8 characters of the listing id> (rewritten here by vercel.json),
// e.g. yendidii.com/e/chop-play-vibe-5a21d67a. Older links with the full listing id still work.
// Rendered on the server so WhatsApp, iMessage, Instagram and X show the event's photo, title, date and price in the link preview.
// Shows only what the public event page in the app shows: the area (never the street address), the host's kitchen name, the price.

const SUPABASE_URL = 'https://cspyaqpjlvwlrtwtlpmm.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_v9hsHGAAidnXT8m5eGDDdw_FC-saVC-';
const APP_STORE_URL = 'https://apps.apple.com/us/app/yendidii/id6768815620';
const SITE = 'https://yendidii.com';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHORT_CODE = /(?:^|-)([0-9a-f]{8})$/i;

// Same rule as eventShareLink() in the app (lib/shareLink.ts): the title in plain lowercase words joined by dashes.
function slugify(title) {
  const words = String(title || '')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/ɛ/g, 'e').replace(/ɔ/g, 'o').replace(/ŋ/g, 'n').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ')
    .trim().split(/\s+/).filter(Boolean);
  let out = '';
  for (const w of words) {
    if ((out ? out.length + 1 : 0) + w.length > 40) break;
    out = out ? `${out}-${w}` : w;
  }
  return out;
}

const shareUrl = (listing) => {
  const slug = slugify(listing.title);
  const code = String(listing.id).slice(0, 8);
  return `${SITE}/e/${slug ? `${slug}-${code}` : code}`;
};
const SYMBOLS = { USD: '$', GBP: '£', GHS: '₵' };
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function money(amount, currency) {
  const n = Number(amount);
  if (!isFinite(n)) return '';
  const code = (currency || 'GHS').toUpperCase();
  const text = Number.isInteger(n) ? String(n) : n.toFixed(2);
  return `${SYMBOLS[code] || code + ' '}${text}`;
}

// The host's own clock: the session's date and start time, exactly as the host entered them (no time-zone shifting).
function whenText(listing) {
  const day = listing.host_day?.session_date || (listing.order_deadline || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { line: '', day: null };
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  let line = `${DAYS[date.getUTCDay()]}, ${MONTHS[m - 1]} ${d}`;
  const t = listing.host_day?.start_time;
  if (t && /^\d{2}:\d{2}/.test(t)) {
    const [hh, mm] = t.split(':').map(Number);
    line += ` · ${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`;
  }
  return { line, day };
}

// Supabase resizes the photo to the 1200×630 shape link previews use, and keeps it small enough for WhatsApp.
function previewImage(url) {
  const marker = '/storage/v1/object/public/';
  if (typeof url === 'string' && url.startsWith(SUPABASE_URL + marker)) {
    return `${SUPABASE_URL}/storage/v1/render/image/public/${url.slice((SUPABASE_URL + marker).length)}?width=1200&height=630&resize=cover&quality=75`;
  }
  return url || `${SITE}/assets/logo.png`;
}

async function loadListing(param) {
  const select = 'id,title,description,image,price,currency,order_deadline,location_text,is_active,archived,cancelled_at,'
    + 'host_day:cook_sessions(session_date,start_time),profiles(kitchen_name,full_name)';
  let filter;
  if (UUID.test(param)) filter = `id=eq.${param.toLowerCase()}`;
  else {
    const m = param.match(SHORT_CODE);
    if (!m) return null;
    const code = m[1].toLowerCase();
    filter = `id=gte.${code}-0000-0000-0000-000000000000&id=lte.${code}-ffff-ffff-ffff-ffffffffffff`;
  }
  const res = await fetch(`${SUPABASE_URL}/rest/v1/listings?${filter}&select=${encodeURIComponent(select)}`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
  });
  if (!res.ok) throw new Error(`listing lookup ${res.status}`);
  const rows = await res.json();
  if (rows.length <= 1) return rows[0] || null;
  // Two events sharing the first 8 characters is very unlikely; if it happens, the name in the link picks the right one.
  const wanted = param.replace(SHORT_CODE, '');
  return rows.find((r) => slugify(r.title) === wanted) || rows[0];
}

function page({ title, description, image, url, body, status = 200 }) {
  return {
    status,
    html: `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<link rel="icon" type="image/png" href="/assets/logo.png">
<link rel="apple-touch-icon" href="/assets/logo.png">
<meta name="apple-itunes-app" content="app-id=6768815620">
<meta property="og:type" content="website">
<meta property="og:site_name" content="YenDidii">
<meta property="og:url" content="${esc(url)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:secure_url" content="${esc(image)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(title)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(image)}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  :root { --primary:#C25327; --primary-hover:#A9441F; --primary-light:#FFF1EC; --canvas:#F8E4DD; --bg:#FBF5F2; --ink:#3D251E; --muted:#7A5C53; --border:#EBD6CC; }
  * { box-sizing:border-box; margin:0; padding:0; }
  /* One screen, no scrolling: the page is exactly the screen's height and the photo takes whatever room is left. */
  html, body { height:100%; overflow:hidden; }
  body { font-family:'Plus Jakarta Sans',sans-serif; background:var(--canvas); color:var(--ink); display:flex; justify-content:center; height:100vh; height:100dvh;
         padding:max(10px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom)); }
  .wrap { width:100%; max-width:460px; height:100%; display:flex; flex-direction:column; justify-content:center; }
  .brand { flex:none; display:flex; align-items:center; justify-content:center; gap:8px; margin-bottom:10px; text-decoration:none; color:var(--ink); font-family:'Outfit',sans-serif; font-weight:800; font-size:18px; }
  .brand img { width:26px; height:26px; border-radius:7px; }
  .card { flex:0 1 auto; min-height:0; display:flex; flex-direction:column; background:#fff; border-radius:22px; overflow:hidden; box-shadow:0 20px 40px rgba(61,37,30,0.10); }
  .photo { flex:1 1 auto; min-height:0; max-height:46vh; width:100%; object-fit:cover; display:block; background:var(--primary-light); }
  .content { flex:none; padding:14px 16px 16px; }
  .host { font-size:13px; font-weight:600; color:var(--primary); margin-bottom:2px; }
  h1 { font-family:'Outfit',sans-serif; font-weight:800; font-size:23px; line-height:1.15; margin-bottom:10px; }
  .facts { display:grid; gap:6px; margin-bottom:10px; }
  .fact { display:flex; align-items:center; gap:10px; background:var(--bg); border:1px solid var(--border); border-radius:12px; padding:7px 12px; font-size:14px; font-weight:600; line-height:1.3; }
  .fact span.icon { font-size:16px; width:20px; text-align:center; flex:none; }
  .fact small { display:block; font-size:11.5px; font-weight:500; color:var(--muted); }
  .about { font-size:14px; line-height:1.45; color:var(--muted); margin-bottom:12px; }
  .notice { background:var(--primary-light); color:var(--primary-hover); border-radius:12px; padding:8px 12px; font-size:13px; font-weight:600; margin-bottom:10px; }
  .btn { display:block; width:100%; text-align:center; text-decoration:none; font-weight:700; font-size:16px; border-radius:14px; padding:13px; }
  .btn + .btn { margin-top:8px; }
  .btn-main { background:var(--primary); color:#fff; }
  .btn-main:active { background:var(--primary-hover); }
  .btn-alt { background:#fff; color:var(--primary); border:2px solid var(--primary); padding:11px; }
  /* Shorter screens: drop the smaller extras first so the buttons always stay on screen. */
  @media (max-height: 700px) { .fact small { display:none; } }
  @media (max-height: 600px) { .about { display:none; } .brand { display:none; } h1 { font-size:21px; } }
</style>
</head>
<body>
<main class="wrap">
  <a class="brand" href="${SITE}"><img src="/assets/logo.png" alt="">YenDidii</a>
  ${body}
</main>
</body>
</html>`,
  };
}

function eventPage(listing) {
  const url = shareUrl(listing);
  const host = listing.profiles?.kitchen_name || listing.profiles?.full_name || 'A YenDidii host';
  const { line: when, day } = whenText(listing);
  const price = money(listing.price, listing.currency);
  const area = (listing.location_text || '').trim();
  const today = new Date().toISOString().slice(0, 10);
  const cancelled = !!listing.cancelled_at;
  const removed = listing.archived && !cancelled;
  const past = !!day && day < today;
  const paused = listing.is_active === false;

  const title = `${(listing.title || 'Event').trim()} · ${host}`;
  const description = [when, area, price && `${price} a seat`].filter(Boolean).join(' · ')
    + (cancelled || removed ? ' · No longer taking bookings.' : past ? ' · This event has passed.' : ' · Book your seat on YenDidii.');

  const notice = cancelled ? 'This event was cancelled by the host.'
    : removed ? 'This event is no longer listed.'
    : past ? 'This event has already happened. Open YenDidii to find the next one.'
    : paused ? 'The host has paused bookings for now.'
    : '';

  // Only a short description fits on the one-screen page; longer ones stay in the app rather than being cut off mid-sentence.
  const about = (listing.description || '').replace(/\s+/g, ' ').trim();
  const aboutShort = about.length <= 150 ? about : '';
  const appLink = `yendidii://listing/${listing.id}`;

  const body = `
  <article class="card">
    ${listing.image ? `<img class="photo" src="${esc(listing.image)}" alt="${esc(listing.title)}">` : ''}
    <div class="content">
      <p class="host">Hosted by ${esc(host)}</p>
      <h1>${esc((listing.title || 'Event').trim())}</h1>
      ${notice ? `<p class="notice">${esc(notice)}</p>` : ''}
      <div class="facts">
        ${when ? `<div class="fact"><span class="icon">📅</span><div>${esc(when)}<small>Host's local time</small></div></div>` : ''}
        ${area ? `<div class="fact"><span class="icon">📍</span><div>${esc(area)}<small>Exact address shared after booking</small></div></div>` : ''}
        ${price ? `<div class="fact"><span class="icon">🎟️</span><div>${esc(price)} a seat<small>Paid securely in the app</small></div></div>` : ''}
      </div>
      ${aboutShort ? `<p class="about">${esc(aboutShort)}</p>` : ''}
      <a class="btn btn-main" href="${esc(appLink)}">Open in YenDidii</a>
      <a class="btn btn-alt" href="${APP_STORE_URL}">Get YenDidii on the App Store</a>
    </div>
  </article>`;

  return page({ title, description, image: previewImage(listing.image), url, body });
}

function notFoundPage(url) {
  return page({
    status: 404,
    title: 'Event not found · YenDidii',
    description: 'This event is no longer on YenDidii. Find home-hosted food events near you in the app.',
    image: `${SITE}/assets/logo.png`,
    url,
    body: `
  <article class="card"><div class="content">
    <h1>We couldn't find this event</h1>
    <p class="about">It may have been removed by the host. There are more home-hosted events waiting in the app.</p>
    <a class="btn btn-main" href="yendidii://">Open YenDidii</a>
    <a class="btn btn-alt" href="${APP_STORE_URL}">Get YenDidii on the App Store</a>
  </div></article>`,
  });
}

module.exports = async (req, res) => {
  const id = String((req.query && req.query.id) || '').trim().slice(0, 120);
  const url = `${SITE}/e/${encodeURIComponent(id)}`;
  let result;
  try {
    const listing = id ? await loadListing(id) : null;
    result = listing ? eventPage(listing) : notFoundPage(url);
  } catch (err) {
    console.error('share page', err);
    result = notFoundPage(url);
    result.status = 503;
  }
  res.statusCode = result.status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  // Short cache so a host's edits (new photo, new price) show up in previews within minutes.
  res.setHeader('Cache-Control', result.status === 200 ? 'public, s-maxage=300, stale-while-revalidate=600' : 'no-store');
  res.end(result.html);
};

module.exports._test = { whenText, money, previewImage, eventPage, slugify, shareUrl };
