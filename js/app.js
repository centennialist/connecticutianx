import { SITE_CONFIG } from './config.js';

const PAGE_SIZE = 12;

const CATEGORY_CLASS = {
  CRIME: 'cat-crime',
  TRAFFIC: 'cat-traffic',
  COURT: 'cat-court',
  ALERT: 'cat-alert'
};

const CATEGORY_LABEL = {
  CRIME: 'CRIME',
  TRAFFIC: 'TRAFFIC',
  COURT: 'COURT',
  ALERT: 'ALERT'
};

const CATEGORY_PLATES = {
  TRAFFIC: 'assets/plate-traffic.png',
  COURT: 'assets/plate-court.png',
  ALERT: 'assets/plate-alert.png',
  CRIME: 'assets/plate-crime.png'
};

const CT_COUNTIES = [
  'Fairfield County',
  'New Haven County',
  'Hartford County',
  'Middlesex County',
  'Litchfield County',
  'New London County',
  'Tolland County',
  'Windham County'
];

const FALLBACK_FEATURED = [
  {
    id: 'yt-aRHSqj4dALo',
    youtubeId: 'aRHSqj4dALo',
    isShort: true,
    shortLabel: 'Portland',
    town: 'Portland',
    county: 'Middlesex County',
    category: 'CRIME',
    caseTag: 'CRIME DISPATCH',
    headline: 'Misused Registration Stop Turns Up Suspected Fentanyl & Paraphernalia in Portland',
    summary:
      'Portland police arrested 35-year-old Katlyn Carrier after officers stopped an unregistered vehicle displaying a misused marker plate.',
    publishedLabel: 'Dec 14 · 2:35 PM EST',
    image: 'https://i.ytimg.com/vi/aRHSqj4dALo/oar2.jpg',
    fallbackImage: 'https://i.ytimg.com/vi/aRHSqj4dALo/hqdefault.jpg',
    links: SITE_CONFIG.socialLinks
  }
];

const SHARE_ICON_SVG = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>`;

function getCanonicalStoryUrl(story) {
  const base = String(SITE_CONFIG.siteUrl || 'https://connecticutianx.com').replace(/\/+$/, '');
  const id = String(story?.id || '').trim();
  return id ? `${base}/#${encodeURIComponent(id)}` : `${base}/`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeExternalUrl(rawUrl, fallback = 'https://connecticutianx.com') {
  try {
    const parsed = new URL(String(rawUrl || '').trim(), window.location.origin);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    // ignore invalid URL
  }
  return fallback;
}

function buildAffiliateUrl(rawUrl) {
  const cleanUrl = safeExternalUrl(rawUrl);
  const tag = String(SITE_CONFIG.affiliates?.amazonTag || '').trim();
  if (!tag) return cleanUrl;
  try {
    const parsed = new URL(cleanUrl);
    if (parsed.hostname.includes('amazon.com') && !parsed.searchParams.has('tag')) {
      parsed.searchParams.set('tag', tag);
      return parsed.href;
    }
  } catch {
    // ignore
  }
  return cleanUrl;
}

function getFallbackPlate(category) {
  return CATEGORY_PLATES[category] || CATEGORY_PLATES.CRIME;
}

function getStoryImage(item) {
  const raw = String(item?.imageUrl || '').trim();
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw;
  }
  return getFallbackPlate(item?.category);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function showFeedback(el, type, message) {
  if (!el) return;
  el.className = `form-feedback is-${type}`;
  el.textContent = message;
}

function pickNoteVariant(id, options) {
  let hash = 0;
  const s = String(id || '');
  for (let i = 0; i < s.length; i += 1) {
    hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  }
  return options[hash % options.length];
}

function buildHistorianNote(item) {
  if (!item) {
    return 'All charges are allegations, and we will keep watching the Superior Court docket as more records become public.';
  }
  const town = item.town && item.town !== 'Connecticut' ? item.town : 'Connecticut';
  const loc = town === 'Connecticut' ? 'across Connecticut' : `in ${town}`;
  const text = `${item.headline || ''} ${item.summary || ''}`.toLowerCase();

  // Solemn, grounded tone for fatal crashes, deaths, memorials, and grieving communities
  if (
    /\b(killed|dead|death|died|dies|fatal|homicide|murdered|passed away|passing|line-of-duty|line of duty|sandy hook|remembrance|memorial|found dead|mourn|obituary)\b/.test(
      text
    ) &&
    !/\b(fugitive|extradition|u\.s\. marshals|manhunt|years in prison|sentenced)\b/.test(text)
  ) {
    if (/\b(firefighter|officer|trooper|police officer)\b/.test(text)) {
      return `Tough loss ${loc}. We are keeping the family and department in mind as the community gathers to honor their service.`;
    }
    if (/\b(sandy hook|remembrance|memorial)\b/.test(text)) {
      return `Some dates in Connecticut never fade, and the obligation to remember the victims stays just as heavy years later.`;
    }
    if (/\b(child|boy|girl|infant|toddler|\b[1-9]-year-old\b|pedestrian|crosswalk|sidewalk|school bus)\b/.test(text)) {
      return `Following the rules and getting home safely is supposed to be enough. We will keep watching the docket as investigators release more out of ${town}.`;
    }
    return pickNoteVariant(item.id, [
      `No dry joke here—someone did not make it home ${loc}. We will follow the official report and court docket as more confirmed details come out.`,
      `A serious loss ${loc}. Everything reported remains under active investigation, and we will update as investigators share verified updates.`
    ]);
  }

  // Specific story-beat commentary modeled on The Connecticutian's deadpan voiceover scripts
  if (/\b(merritt|overpass|low bridge|low stone bridge|king street bridge|hutchinson)\b/.test(text)) {
    return pickNoteVariant(item.id, [
      `The Merritt Parkway's low stone bridges have been undefeated for nearly a century, yet somehow another truck still tries its luck in the dark.`,
      `Putting a commercial truck onto the Merritt Parkway never ends with the bridge taking the loss—it just closes half of Fairfield County.`
    ]);
  }

  if (/\b(pursuit|chase|fled|fleeing|sped off|engaging police)\b/.test(text)) {
    return pickNoteVariant(item.id, [
      `Flooring it away from State Police doesn't mean you beat the stop—it just means the radio alert gets there ahead of you.`,
      `Turning a routine stop ${loc} into a pursuit doesn't erase the plate number—it just multiplies the court date.`
    ]);
  }

  if (/\b(wrong-way|100 mph|triple-digit|reckless driving|street racing|excessive speed)\b/.test(text)) {
    return pickNoteVariant(item.id, [
      `Treating Connecticut highways like a personal drag strip is a reliable way to trade your license for a Superior Court date.`,
      `Pushing past eighty-five on a state highway crosses straight into reckless territory—State Police are rarely impressed by the excuse.`
    ]);
  }

  if (/\b(dui|dwi|oui|intoxicated|operating under the influence|drunk driv)\b/.test(text)) {
    return pickNoteVariant(item.id, [
      `No job title, license plate, or excuse buys you a separate lane of traffic after drinking. All charges remain allegations ahead of court.`,
      `Getting behind the wheel impaired ${loc} turns a twenty-minute ride into a booking sheet and a long explanation.`
    ]);
  }

  if (/\b(hit-and-run|evading|leaving the scene|left the scene)\b/.test(text)) {
    return pickNoteVariant(item.id, [
      `Leaving the scene doesn't make the case disappear—it just stretches the reckoning out until the warrant catches up.`,
      `Dashcams, plate readers, and witness tips tend to outlast a head start ${loc}.`
    ]);
  }

  if (/\b(fugitive|u\.s\. marshals|extradition|manhunt|captured in|arrested in another state)\b/.test(text)) {
    return pickNoteVariant(item.id, [
      `Putting state lines between yourself and a warrant doesn't close the file—it just puts U.S. Marshals on your trail.`,
      `A head start can turn months into years, yet the docket still waits patiently back in Connecticut.`
    ]);
  }

  if (/\b(shooting|shot|gun|firearm|ghost gun|weapons|glock|ammo|ammunition|shots fired)\b/.test(text)) {
    return pickNoteVariant(item.id, [
      `Pulling a trigger ${loc} guarantees two things: shell casings on the pavement and investigators reading every camera on the block.`,
      `A shooting doesn't cool off once the scene tape comes down—task forces and warrants have a long memory in Connecticut.`
    ]);
  }

  if (/\b(drug factory|fentanyl|narcotics|heroin|cocaine|controlled substance|paraphernalia|trafficking)\b/.test(text)) {
    return pickNoteVariant(item.id, [
      `Moving narcotics ${loc} is a reliable way to invite a knock from detectives and a fast trip to the booking room.`,
      `What starts as a misused plate or a single tip often ends with detectives bagging everything else in the vehicle.`
    ]);
  }

  if (/\b(carjacking|stolen|break-in|break-ins|burglary|robbery|larceny|shoplifting|theft)\b/.test(text)) {
    return pickNoteVariant(item.id, [
      `Taking what isn't yours ${loc} usually looks easy right up until the surveillance footage hits the detectives' desk.`,
      `Public tips and camera rolls have a habit of turning overnight theft sprees into matched warrant packets.`
    ]);
  }

  if (/\b(scam|cyberattack|unemployment|fraud|identity theft|phishing|ransomware|money transmitting)\b/.test(text)) {
    return pickNoteVariant(item.id, [
      `Urgent messages and frozen portals are exactly when scammers count on people moving too fast to verify the link.`,
      `Digital paper trails rarely disappear quietly—federal prosecutors tend to read every receipt twice.`
    ]);
  }

  if (/\b(animal cruelty|cats|dogs|neglect|animal control)\b/.test(text)) {
    return `Hoarding animals past the point of care isn't a rescue operation—it's a welfare check waiting on a warrant ${loc}.`;
  }

  if (/\b(school|campus|lockdown|student|quinnipiac|teacher|counselor)\b/.test(text)) {
    return pickNoteVariant(item.id, [
      `Anything disrupting a school or campus ${loc} draws an immediate response—and investigators rarely treat fake threats lightly.`,
      `When a school employee or campus incident lands on the blotter, the district explanation gets very short very fast.`
    ]);
  }

  if (/\b(fire|firefighters|extricate|rescue|hazmat|structure fire|greenhouse|brush fire)\b/.test(text)) {
    return pickNoteVariant(item.id, [
      `Local crews ${loc} spend half their week pulling people out of situations that looked routine five minutes earlier.`,
      `We will keep tracking the fire marshal's report as crews wrap up on scene ${loc}.`
    ]);
  }

  if (item.category === 'COURT' || /\b(sentenced|arraigned|verdict|trial|lawsuit|pleads guilty|court|judge|bond|indicted)\b/.test(text)) {
    return pickNoteVariant(item.id, [
      `The headlines fade after the arrest, yet the real record gets written months later in Superior Court.`,
      `All charges remain allegations while the docket plays out—we will keep watching what changes at the next court date.`
    ]);
  }

  if (item.category === 'TRAFFIC') {
    return pickNoteVariant(item.id, [
      `One bad merge or distracted second ${loc} is all it takes to turn half the county into a parking lot.`,
      `Leave an extra ten minutes and put the phone down—Connecticut roads rarely give second chances.`
    ]);
  }

  if (item.category === 'ALERT') {
    return `Worth keeping on your radar ${loc} today—stick to verified official alerts while crews work through it.`;
  }

  return pickNoteVariant(item.id, [
    `All charges are allegations, and we will keep watching the court docket as more details from ${loc} become public.`,
    `The short version of the blotter ${loc}: bad decisions tend to age poorly once police write up the warrant.`
  ]);
}

async function fetchWithTimeout(url, timeoutMs = 4500) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const resp = await fetch(url, {
      cache: 'no-store',
      signal: controller ? controller.signal : undefined
    });
    if (resp.ok) {
      return await resp.json();
    }
  } catch {
    // Fall through to fallback source
  } finally {
    if (timer) window.clearTimeout(timer);
  }
  return null;
}

async function fetchJson(path) {
  const stamp = Date.now();
  const remoteBase = String(SITE_CONFIG.liveDataBaseUrl || '').replace(/\/+$/, '');
  if (remoteBase) {
    const liveData = await fetchWithTimeout(`${remoteBase}/${path}?t=${stamp}`, 4500);
    if (liveData) return liveData;
  }
  return await fetchWithTimeout(`${path}?t=${stamp}`, 5000);
}

async function submitStaticForm(formEl, formName, externalUrl, payload) {
  const customUrl = String(externalUrl || '').trim();
  if (customUrl) {
    try {
      const resp = await fetch(customUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload)
      });
      return resp.ok;
    } catch {
      return false;
    }
  }

  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    const isLocal =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (!isLocal) {
      try {
        const body = new URLSearchParams({ 'form-name': formName, ...payload }).toString();
        const resp = await fetch(window.location.pathname || '/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body
        });
        return resp.ok;
      } catch {
        return false;
      }
    }
  }
  return true;
}

function initAnalytics() {
  const cfg = SITE_CONFIG.analytics || {};
  const cfToken = String(cfg.cloudflareBeaconToken || '').trim();
  const gaId = String(cfg.ga4MeasurementId || '').trim();

  if (cfToken && !document.querySelector('script[data-cf-beacon]')) {
    const s = document.createElement('script');
    s.defer = true;
    s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    s.setAttribute('data-cf-beacon', JSON.stringify({ token: cfToken }));
    document.head.appendChild(s);
  }

  if (gaId && !window.gtag) {
    const gtagScript = document.createElement('script');
    gtagScript.async = true;
    gtagScript.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
    document.head.appendChild(gtagScript);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() {
      window.dataLayer.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', gaId);
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  initAnalytics();

  // 0. Day / Night Theme Toggle
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  const metaThemeColor = document.getElementById('meta-theme-color');

  function syncThemeButton(isDark) {
    if (themeToggleBtn) {
      themeToggleBtn.textContent = isDark ? 'DAY MODE' : 'NIGHT MODE';
      themeToggleBtn.setAttribute('aria-pressed', String(isDark));
    }
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', isDark ? '#0B1120' : '#F5F7FA');
    }
  }

  syncThemeButton(document.documentElement.getAttribute('data-theme') === 'dark');

  themeToggleBtn?.addEventListener('click', () => {
    const nextDark = document.documentElement.getAttribute('data-theme') !== 'dark';
    if (nextDark) {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    try {
      localStorage.setItem('ctx-theme', nextDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
    syncThemeButton(nextDark);
  });

  // Mobile Menu Drawer (shared across index.html and advertise.html)
  const mobileToggle = document.getElementById('mobile-menu-toggle');
  const mobileDrawer = document.getElementById('mobile-drawer');
  const mobileDrawerClose = document.getElementById('mobile-drawer-close');

  function setDrawerOpen(open) {
    if (!mobileDrawer) return;
    mobileDrawer.classList.toggle('is-open', open);
    mobileDrawer.setAttribute('aria-hidden', String(!open));
    mobileToggle?.setAttribute('aria-expanded', String(open));
    if (open) {
      document.body.classList.add('modal-open');
      mobileDrawerClose?.focus();
    } else {
      const anyModalOpen = document.querySelector('.modal-backdrop.is-open, .welcome-overlay.is-open');
      if (!anyModalOpen) document.body.classList.remove('modal-open');
    }
  }

  mobileToggle?.addEventListener('click', () => {
    setDrawerOpen(!mobileDrawer?.classList.contains('is-open'));
  });

  mobileDrawerClose?.addEventListener('click', () => setDrawerOpen(false));

  mobileDrawer?.querySelectorAll('[data-close-drawer], .drawer-link').forEach((el) => {
    el.addEventListener('click', () => setDrawerOpen(false));
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && mobileDrawer?.classList.contains('is-open')) {
      setDrawerOpen(false);
    }
  });

  // Wire Sponsorship Page Controls if on advertise.html
  const sponsorPackageSelect = document.getElementById('sponsor-package');
  const sponsorBusinessInput = document.getElementById('sponsor-business');
  const sponsorInquirySection = document.getElementById('sponsor-inquiry');

  document.querySelectorAll('.select-tier-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pkg = btn.dataset.package;
      if (sponsorPackageSelect && pkg) sponsorPackageSelect.value = pkg;
      sponsorInquirySection?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.setTimeout(() => sponsorBusinessInput?.focus(), 420);
    });
  });

  const sponsorForm = document.getElementById('sponsor-inquiry-form');
  const sponsorFeedback = document.getElementById('sponsor-form-feedback');

  sponsorForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const businessName = document.getElementById('sponsor-business').value.trim();
    const contactEmail = document.getElementById('sponsor-email').value.trim();
    const category = document.getElementById('sponsor-category').value;
    const packageInterest = document.getElementById('sponsor-package').value;

    if (!businessName || !isValidEmail(contactEmail) || !category || !packageInterest) {
      showFeedback(sponsorFeedback, 'error', 'Please complete all required fields.');
      return;
    }

    const ok = await submitStaticForm(sponsorForm, 'sponsor-inquiry', SITE_CONFIG.endpoints.sponsorFormUrl, {
      businessName,
      contactEmail,
      category,
      packageInterest
    });
    if (!ok) {
      showFeedback(sponsorFeedback, 'error', 'Could not send inquiry. Please try again shortly.');
      return;
    }
    showFeedback(sponsorFeedback, 'success', `Inquiry logged for ${businessName}. We will reply within 1 business day.`);
    sponsorForm.reset();
  });

  // Stop here cleanly if this is advertise.html (no #wire-grid)
  const wireGrid = document.getElementById('wire-grid');
  if (!wireGrid) {
    return;
  }

  // Non-blocking Live Traffic Alert Banner on index.html
  async function initHomeTrafficBanner() {
    const slot = document.getElementById('home-traffic-live-slot');
    if (!slot) return;

    const apiBase = SITE_CONFIG.trafficApiUrl || '/.netlify/functions/ctroads';
    let payload = null;
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`${apiBase}?type=traffic`, { signal: controller.signal });
      window.clearTimeout(timer);
      if (res.ok) payload = await res.json();
    } catch {
      // fall through to cached snapshot
    }
    if (!payload || !Array.isArray(payload.events)) {
      try {
        const res = await fetch('data/traffic-fallback.json');
        if (res.ok) payload = await res.json();
      } catch {
        slot.innerHTML = '<span class="home-traffic-pill">CT HIGHWAYS &middot; ALL CLEAR</span>';
        return;
      }
    }
    const events = Array.isArray(payload?.events) ? payload.events : [];
    if (events.length === 0) {
      slot.innerHTML = '<span class="home-traffic-pill">CT HIGHWAYS &middot; ALL CLEAR</span>';
      return;
    }

    const summary = payload.summary || {};
    const severeCount = (summary.closures || 0) + (summary.incidents || 0);
    const pillLabel =
      severeCount > 0
        ? `${severeCount} Active Crash${severeCount === 1 ? '' : 'es'} / Closure${severeCount === 1 ? '' : 's'}`
        : `${events.length} Active CT Traffic Alert${events.length === 1 ? '' : 's'}`;

    function formatMilitaryDateTime(raw) {
      const s = String(raw || '').trim();
      if (!s) return '';
      const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4}),?\s+(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
      if (m) {
        const mm = m[1].padStart(2, '0');
        const dd = m[2].padStart(2, '0');
        const yy = m[3].slice(-2);
        let hh = parseInt(m[4], 10);
        const min = m[5];
        const mer = m[6].toUpperCase();
        if (mer === 'AM' && hh === 12) hh = 0;
        else if (mer === 'PM' && hh !== 12) hh += 12;
        return `${mm}/${dd}/${yy} ${String(hh).padStart(2, '0')}:${min}`;
      }
      const parsed = new Date(s);
      if (!Number.isNaN(parsed.getTime())) {
        try {
          const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: 'America/New_York',
            year: '2-digit',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
          }).formatToParts(parsed);
          const get = (t) => parts.find((p) => p.type === t)?.value || '';
          const h = get('hour') === '24' ? '00' : get('hour');
          return `${get('month')}/${get('day')}/${get('year')} ${h}:${get('minute')}`;
        } catch {
          return s;
        }
      }
      return s;
    }

    function formatTickerDescription(rawText) {
      let text = String(rawText || '').replace(/\s+/g, ' ').trim();
      text = text.replace(
        /\s*(?:Reported|Updated|Last\s+updated)\s+(?:[A-Za-z]+,?\s+)?[A-Za-z]+\s+\d{1,2}(?:,?\s+\d{2,4})?\s+at\s+\d{1,2}:\d{2}\s*(?:a\.?m\.?|p\.?m\.?)\.?$/i,
        ''
      );
      text = text.replace(/\b(\d{1,2}):(\d{2})\s*(a\.?m\.?|p\.?m\.?)\b/gi, (_, hStr, min, merRaw) => {
        let h = parseInt(hStr, 10);
        const isPm = merRaw.toLowerCase().startsWith('p');
        if (!isPm && h === 12) h = 0;
        else if (isPm && h !== 12) h += 12;
        return `${String(h).padStart(2, '0')}:${min}`;
      });
      return text.trim();
    }

    const tickerEvents = events.slice(0, 15).map((ev) => ({
      ev,
      milStamp: formatMilitaryDateTime(ev.lastUpdated || ev.startDate),
      cleanText: formatTickerDescription(ev.description || ev.headline)
    }));

    const buildTickerItems = (isClone) =>
      tickerEvents
        .map(({ ev, milStamp, cleanText }) => {
          const cat = String(ev.category || 'DELAY').toUpperCase();
          const sevClass =
            cat === 'CLOSURE' || cat === 'INCIDENT'
              ? 'is-severe'
              : cat === 'ROADWORK'
              ? 'is-work'
              : 'is-delay';
          const tagLabel =
            ev.corridor && ev.corridor !== 'Other' ? ev.corridor.toUpperCase() : cat;
          return `
            <a href="traffic.html#alert-${encodeURIComponent(ev.id)}" class="home-traffic-ticker-item"${
              isClone ? ' tabindex="-1"' : ''
            }>
              <span class="ticker-corridor-tag ${sevClass}">${escapeHtml(tagLabel)}</span>
              ${milStamp ? `<span class="ticker-time-tag">${escapeHtml(milStamp)}</span>` : ''}
              <span class="ticker-item-text">${escapeHtml(cleanText)}</span>
              <span class="ticker-sep" aria-hidden="true">&bull;</span>
            </a>
          `;
        })
        .join('');

    const totalChars = tickerEvents.reduce(
      (sum, item) => sum + item.cleanText.length + item.milStamp.length + 14,
      0
    );
    const durationSec = Math.max(24, Math.min(180, Math.round(totalChars * 0.14)));

    slot.innerHTML = `
      <span class="home-traffic-pill ${severeCount > 0 ? 'is-severe' : ''}">
        <span class="live-dot" aria-hidden="true"></span>
        ${escapeHtml(pillLabel)}
      </span>
      <div class="home-traffic-ticker" role="region" aria-label="Latest Connecticut traffic alerts" style="--ticker-duration:${durationSec}s;">
        <div class="home-traffic-ticker-inner">
          <div class="home-traffic-ticker-track">
            ${buildTickerItems(false)}
          </div>
          <div class="home-traffic-ticker-track" aria-hidden="true">
            ${buildTickerItems(true)}
          </div>
        </div>
      </div>
    `;
  }

  initHomeTrafficBanner();

  // Load live wire & featured reels on index.html
  const [wirePayload, featuredPayload] = await Promise.all([
    fetchJson('data/wire.json'),
    fetchJson('data/featured.json')
  ]);

  const wireItems = Array.isArray(wirePayload?.items) ? wirePayload.items : [];
  const featuredReels =
    Array.isArray(featuredPayload) && featuredPayload.length > 0 ? featuredPayload : FALLBACK_FEATURED;

  const updatedLabel = document.getElementById('wire-updated-label');
  if (updatedLabel) {
    updatedLabel.textContent = wirePayload?.updatedDisplay
      ? `WIRE UPDATED: ${wirePayload.updatedDisplay}`
      : 'WIRE READY FOR SYNC';
  }

  const filterTabs = document.querySelectorAll('#wire-filter-tabs .filter-tab');
  const countySelect = document.getElementById('wire-county-select');
  const searchInput = document.getElementById('wire-search');
  const resetBtn = document.getElementById('wire-reset-btn');
  const showingLabel = document.getElementById('wire-showing-label');
  const paginationWrap = document.getElementById('wire-pagination');
  const loadMoreBtn = document.getElementById('wire-load-more-btn');
  const mapClearBtn = document.getElementById('map-clear-btn');
  const mapSelectedLabel = document.getElementById('map-selected-label');

  let activeCategory = 'ALL';
  let activeCounty = 'ALL';
  let searchQuery = '';
  let visibleLimit = PAGE_SIZE;

  // 1. Top Wire Bar — Scrolling News Headlines Ticker
  const topWireTickerEl = document.getElementById('top-wire-ticker');
  if (topWireTickerEl) {
    const tickerStories = wireItems.slice(0, 15);
    if (tickerStories.length > 0) {
      const buildWireTickerItems = (isClone) =>
        tickerStories
          .map((item) => {
            const town = item.town && item.town !== 'Connecticut' ? item.town.toUpperCase() : item.category || 'CT';
            const headline = String(item.headline || '').replace(/\s+/g, ' ').trim();
            return `
              <button type="button" class="wire-ticker-item" data-wire-story-id="${escapeHtml(item.id)}"${
                isClone ? ' tabindex="-1"' : ''
              }>
                <span class="wire-ticker-town">${escapeHtml(town)}</span>
                <span class="wire-ticker-text">${escapeHtml(headline)}</span>
                <span class="wire-ticker-sep" aria-hidden="true">&bull;</span>
              </button>
            `;
          })
          .join('');

      const totalWireChars = tickerStories.reduce(
        (sum, item) => sum + String(item.headline || '').length + String(item.town || '').length + 8,
        0
      );
      const wireDurationSec = Math.max(28, Math.min(180, Math.round(totalWireChars * 0.14)));

      topWireTickerEl.innerHTML = `
        <div class="wire-ticker-inner" style="--wire-ticker-duration:${wireDurationSec}s;">
          <div class="wire-ticker-track">
            ${buildWireTickerItems(false)}
          </div>
          <div class="wire-ticker-track" aria-hidden="true">
            ${buildWireTickerItems(true)}
          </div>
        </div>
      `;

      topWireTickerEl.querySelectorAll('[data-wire-story-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const found = wireItems.find((i) => i.id === btn.dataset.wireStoryId);
          if (found) openDispatchModal(found);
        });
      });
    } else {
      topWireTickerEl.innerHTML = '<span class="wire-ticker-loading">Connecticut dispatches standing by.</span>';
    }
  }

  // 2. Hero Lead Story & 3-Item Breaking Sub-Strip
  const frontLeadEl = document.getElementById('front-page-lead');
  const frontSubstripEl = document.getElementById('front-substrip');
  const leadStory = wireItems[0] || null;

  if (frontLeadEl && leadStory) {
    const imgUrl = getStoryImage(leadStory);
    const fallbackUrl = getFallbackPlate(leadStory.category);
    const catClass = CATEGORY_CLASS[leadStory.category] || 'cat-crime';
    const multiBadge =
      leadStory.sourceCount >= 2
        ? `<span class="multi-source-badge">&#10003; ${leadStory.sourceCount} Sources</span>`
        : '';

    frontLeadEl.innerHTML = `
      <div class="lead-photo-wrap">
        <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(leadStory.headline)}" class="lead-photo-img" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='${escapeHtml(
      fallbackUrl
    )}';" />
        <div class="lead-photo-badges">
          <span class="town-badge">${escapeHtml(leadStory.town)}</span>
          <span class="cat-badge ${catClass}">${escapeHtml(CATEGORY_LABEL[leadStory.category] || 'DISPATCH')}</span>
          ${multiBadge}
        </div>
      </div>
      <div class="lead-body">
        <div class="lead-meta-line">
          <span>${escapeHtml(leadStory.county || 'Connecticut')}</span>
          <span>&middot;</span>
          <span>${escapeHtml(leadStory.publishedDisplay || '')}</span>
          <span>&middot;</span>
          <span>${escapeHtml(leadStory.primaryPublisher || 'CT News')}</span>
        </div>
        <h1 class="lead-headline">${escapeHtml(leadStory.headline)}</h1>
        ${leadStory.summary ? `<p class="lead-summary">${escapeHtml(leadStory.summary)}</p>` : ''}
        <div class="lead-actions">
          <a href="${escapeHtml(safeExternalUrl(leadStory.primaryUrl))}" target="_blank" rel="noopener noreferrer" class="btn btn-crimson btn-sm">
            Read Official Source (${escapeHtml(leadStory.primaryPublisher || 'CT')}) &nearr;
          </a>
          <button type="button" class="btn btn-outline btn-sm" id="front-lead-open-btn">
            Full Summary &amp; All Sources &rarr;
          </button>
          <button type="button" class="btn btn-outline btn-sm share-btn-inline" id="front-lead-share-btn" aria-label="Share lead dispatch">
            ${SHARE_ICON_SVG}
            <span>Share</span>
          </button>
        </div>
      </div>
    `;
    document.getElementById('front-lead-open-btn')?.addEventListener('click', () => openDispatchModal(leadStory));
    document.getElementById('front-lead-share-btn')?.addEventListener('click', () => openShareSheet(leadStory));
  }

  if (frontSubstripEl) {
    const subItems = wireItems.slice(1, 4);
    frontSubstripEl.innerHTML = subItems
      .map((item) => {
        const catClass = CATEGORY_CLASS[item.category] || 'cat-crime';
        return `
          <article class="substrip-card" data-sub-id="${escapeHtml(item.id)}" tabindex="0">
            <div class="substrip-top">
              <span class="town-badge">${escapeHtml(item.town)}</span>
              <span class="cat-badge ${catClass}">${escapeHtml(CATEGORY_LABEL[item.category] || 'WIRE')}</span>
            </div>
            <h2 class="substrip-title">${escapeHtml(item.headline)}</h2>
            <div class="substrip-meta">
              <span>${escapeHtml(item.primaryPublisher || 'CT')} &middot; ${escapeHtml(item.publishedDisplay || '')}</span>
              <button type="button" class="card-share-btn" data-share-id="${escapeHtml(item.id)}" aria-label="Share ${escapeHtml(item.headline)}" title="Share story">
                ${SHARE_ICON_SVG}
              </button>
            </div>
          </article>
        `;
      })
      .join('');

    frontSubstripEl.querySelectorAll('[data-share-id]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const found = wireItems.find((i) => i.id === btn.dataset.shareId);
        if (found) openShareSheet(found);
      });
    });

    frontSubstripEl.querySelectorAll('.substrip-card').forEach((card) => {
      card.addEventListener('click', () => {
        const found = wireItems.find((i) => i.id === card.dataset.subId);
        if (found) openDispatchModal(found);
      });
    });
  }

  // 3. Interactive Connecticut 8-County SVG Map
  const countyShapes = document.querySelectorAll('#ct-county-map .county-shape');
  CT_COUNTIES.forEach((countyName) => {
    const count = wireItems.filter((i) => i.county === countyName).length;
    const textEl = document.querySelector(`[data-map-count="${countyName}"]`);
    if (textEl) textEl.textContent = String(count);
    const shapeEl = document.querySelector(`.county-shape[data-county="${countyName}"]`);
    if (shapeEl && count > 0) shapeEl.classList.add('has-activity');
  });

  function syncMapHighlight() {
    countyShapes.forEach((shape) => {
      shape.classList.toggle('is-selected', shape.dataset.county === activeCounty);
    });
    if (mapClearBtn) mapClearBtn.hidden = activeCounty === 'ALL';
    if (mapSelectedLabel) {
      mapSelectedLabel.textContent = activeCounty === 'ALL' ? 'Showing All CT' : activeCounty;
    }
  }

  countyShapes.forEach((shape) => {
    shape.addEventListener('click', () => {
      const chosen = shape.dataset.county;
      activeCounty = activeCounty === chosen ? 'ALL' : chosen;
      visibleLimit = PAGE_SIZE;
      syncFilterControls();
      renderWire();
      if (activeCounty !== 'ALL') {
        document.getElementById('live-wire')?.scrollIntoView({ behavior: 'smooth' });
      }
    });
  });

  mapClearBtn?.addEventListener('click', () => {
    activeCounty = 'ALL';
    visibleLimit = PAGE_SIZE;
    syncFilterControls();
    renderWire();
  });

  document.querySelectorAll('[data-corridor-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCategory = 'ALL';
      activeCounty = 'ALL';
      searchQuery = btn.dataset.corridorFilter || '';
      visibleLimit = PAGE_SIZE;
      syncFilterControls();
      renderWire();
      document.getElementById('live-wire')?.scrollIntoView({ behavior: 'smooth' });
    });
  });

  // 4. Click-to-Play 9:16 Vertical Reels Showcase
  const reelsGridEl = document.getElementById('reels-strip-grid');
  const reelsMoreBtn = document.getElementById('reels-toggle-more-btn');
  let reelsExpanded = false;
  let activePlayingReelId = null;

  function renderReelsStrip() {
    if (!reelsGridEl) return;
    const displayReels = reelsExpanded ? featuredReels.slice(0, 6) : featuredReels.slice(0, 3);

    reelsGridEl.innerHTML = displayReels
      .map((reel) => {
        const links = reel.links || SITE_CONFIG.socialLinks;
        const poster = reel.image || getFallbackPlate(reel.category);
        const fallback1 = reel.fallbackImage || getFallbackPlate(reel.category);
        const fallback2 = getFallbackPlate(reel.category);
        const isPlaying = Boolean(reel.youtubeId && activePlayingReelId === reel.id);

        if (isPlaying) {
          return `
            <article class="vertical-reel-card is-playing" data-reel-card="${escapeHtml(reel.id)}">
              <div class="vertical-reel-player-wrap">
                <iframe
                  class="vertical-reel-iframe"
                  src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(reel.youtubeId)}?autoplay=1&rel=0&playsinline=1&modestbranding=1"
                  title="${escapeHtml(reel.headline)}"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerpolicy="strict-origin-when-cross-origin"
                  allowfullscreen
                ></iframe>
                <button
                  type="button"
                  class="reel-close-player"
                  data-stop-reel="${escapeHtml(reel.id)}"
                  aria-label="Close video player"
                  title="Close video player"
                >&times;</button>
              </div>
            </article>
          `;
        }

        const primaryActionHtml = reel.youtubeId
          ? `<button type="button" class="btn btn-crimson btn-xs" style="flex:1;" data-play-reel="${escapeHtml(reel.id)}">&#9654; Play Video</button>`
          : `<a href="${escapeHtml(safeExternalUrl(links.youtube || SITE_CONFIG.socialLinks.youtube))}" target="_blank" rel="noopener noreferrer" class="btn btn-crimson btn-xs" style="flex:1;">Watch on YouTube &nearr;</a>`;

        const centerPlayHtml = reel.youtubeId
          ? `<button type="button" class="reel-center-play" data-play-reel="${escapeHtml(reel.id)}" aria-label="Play ${escapeHtml(reel.headline)}"><span class="reel-play-triangle" aria-hidden="true">&#9654;</span></button>`
          : '';

        return `
          <article class="vertical-reel-card" data-reel-card="${escapeHtml(reel.id)}">
            <img
              src="${escapeHtml(poster)}"
              alt="${escapeHtml(reel.headline)}"
              class="vertical-reel-bg"
              referrerpolicy="no-referrer"
              data-fallback-1="${escapeHtml(fallback1)}"
              data-fallback-2="${escapeHtml(fallback2)}"
            />
            <div class="vertical-reel-scrim" aria-hidden="true"></div>
            <div class="vertical-reel-top">
              <span class="reel-badge-pill">${escapeHtml(reel.caseTag || '30S REEL')}</span>
              <span class="reel-town-pill">${escapeHtml(reel.town || 'CT')}</span>
            </div>
            ${centerPlayHtml}
            <div class="vertical-reel-bottom">
              ${reel.publishedLabel ? `<div class="reel-date-meta">${escapeHtml(reel.publishedLabel)}</div>` : ''}
              <h3 class="vertical-reel-title">${escapeHtml(reel.headline)}</h3>
              <div class="vertical-reel-actions">
                ${primaryActionHtml}
                <button type="button" class="btn btn-outline btn-xs reel-brief-btn" data-open-reel="${escapeHtml(reel.id)}">
                  Summary
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    // Stepped thumbnail fallback so zero broken images ever appear
    reelsGridEl.querySelectorAll('.vertical-reel-bg').forEach((img) => {
      img.addEventListener('error', () => {
        const step = img.dataset.fallbackStep || '0';
        if (step === '0' && img.dataset.fallback1 && img.src !== img.dataset.fallback1) {
          img.dataset.fallbackStep = '1';
          img.src = img.dataset.fallback1;
        } else if (step !== '2' && img.dataset.fallback2) {
          img.dataset.fallbackStep = '2';
          img.src = img.dataset.fallback2;
        }
      });
    });

    reelsGridEl.querySelectorAll('[data-play-reel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activePlayingReelId = btn.dataset.playReel || null;
        renderReelsStrip();
      });
    });

    reelsGridEl.querySelectorAll('[data-stop-reel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activePlayingReelId = null;
        renderReelsStrip();
      });
    });

    reelsGridEl.querySelectorAll('[data-open-reel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const reel = featuredReels.find((r) => r.id === btn.dataset.openReel);
        if (reel) openDispatchModal(buildReelModalStory(reel));
      });
    });

    if (reelsMoreBtn) {
      const hasMore = featuredReels.length > 3;
      reelsMoreBtn.hidden = !hasMore;
      if (hasMore) {
        reelsMoreBtn.textContent = reelsExpanded ? 'Show Top 3 Reels' : `Show ${Math.min(3, featuredReels.length - 3)} More Reels`;
      }
    }
  }

  reelsMoreBtn?.addEventListener('click', () => {
    reelsExpanded = !reelsExpanded;
    if (!reelsExpanded && !featuredReels.slice(0, 3).some((r) => r.id === activePlayingReelId)) {
      activePlayingReelId = null;
    }
    renderReelsStrip();
  });

  renderReelsStrip();

  // 5. Live CT News Wire Grid + Synced Filters
  document.querySelectorAll('[data-count-for]').forEach((badge) => {
    const key = badge.dataset.countFor;
    const count =
      key === 'ALL' ? wireItems.length : wireItems.filter((item) => item.category === key).length;
    badge.textContent = `(${count})`;
  });

  function syncFilterControls() {
    if (countySelect) countySelect.value = activeCounty;
    if (searchInput) searchInput.value = searchQuery;
    filterTabs.forEach((t) => {
      const isMatch = t.dataset.filter === activeCategory;
      t.classList.toggle('is-active', isMatch);
      t.setAttribute('aria-selected', String(isMatch));
    });
    syncMapHighlight();
  }

  function getFilteredItems() {
    const q = searchQuery.trim().toLowerCase();
    return wireItems.filter((item) => {
      if (activeCategory !== 'ALL' && item.category !== activeCategory) return false;
      if (activeCounty !== 'ALL' && item.county !== activeCounty) return false;
      if (q) {
        const haystack = `${item.headline} ${item.summary} ${item.town} ${item.county} ${item.primaryPublisher}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }

  function renderWire() {
    const filtered = getFilteredItems();
    const visible = filtered.slice(0, visibleLimit);
    const hasCustomFilters = activeCategory !== 'ALL' || activeCounty !== 'ALL' || searchQuery.trim() !== '';

    if (resetBtn) resetBtn.hidden = !hasCustomFilters;
    if (showingLabel) {
      showingLabel.textContent = `Showing ${visible.length} of ${filtered.length} dispatches`;
    }

    if (visible.length === 0) {
      wireGrid.innerHTML = `
        <div class="wire-empty-state">
          <h3>No matching Connecticut dispatches found</h3>
          <p style="color:var(--ink-muted);margin-top:4px;">Try clearing your town/corridor filter or switching back to All CT.</p>
        </div>
      `;
      if (paginationWrap) paginationWrap.hidden = true;
      return;
    }

    wireGrid.innerHTML = visible
      .map((item, idx) => {
        const cat = CATEGORY_LABEL[item.category] || 'DISPATCH';
        const catClass = CATEGORY_CLASS[item.category] || 'cat-crime';
        const multiBadge =
          item.sourceCount >= 2 ? `<span class="multi-source-badge">&#10003; ${item.sourceCount} Sources</span>` : '';
        const imgUrl = getStoryImage(item);
        const fallbackUrl = getFallbackPlate(item.category);

        const sourceChips = (item.sources || [])
          .slice(0, 3)
          .map(
            (s) =>
              `<a href="${escapeHtml(safeExternalUrl(s.url))}" target="_blank" rel="noopener noreferrer" class="source-chip" data-stop-card="true">${escapeHtml(
                s.publisher
              )} &nearr;</a>`
          )
          .join('');

        return `
          <article class="news-card" data-story-id="${escapeHtml(item.id)}" tabindex="0">
            <div class="news-card-img-wrap">
              <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(item.headline)}" class="news-card-img" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='${escapeHtml(
          fallbackUrl
        )}';" />
            </div>
            <div class="news-card-body">
              <div class="news-card-badges">
                <span class="town-badge">${escapeHtml(item.town)}</span>
                <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                  ${multiBadge}
                  <span class="cat-badge ${catClass}">${escapeHtml(cat)}</span>
                </div>
              </div>
              <div class="news-card-meta">
                <span>${escapeHtml(item.county || 'Connecticut')}</span>
                <span>${escapeHtml(item.publishedDisplay || '')}</span>
              </div>
              <h3 class="news-card-headline">${escapeHtml(item.headline)}</h3>
              ${item.summary ? `<p class="news-card-summary">${escapeHtml(item.summary)}</p>` : ''}
              <div class="news-card-sources">${sourceChips}</div>
            </div>
            <div class="news-card-footer">
              <span style="color:var(--ink-muted);font-weight:600;">${escapeHtml(item.primaryPublisher || 'CT News')}</span>
              <div class="news-card-footer-actions">
                <button type="button" class="card-share-btn" data-share-id="${escapeHtml(item.id)}" data-stop-card="true" aria-label="Share ${escapeHtml(item.headline)}" title="Share story">
                  ${SHARE_ICON_SVG}
                </button>
                <span style="color:var(--crimson);font-weight:700;">Summary &amp; Sources &rarr;</span>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    if (paginationWrap) {
      paginationWrap.hidden = visible.length >= filtered.length;
    }

    wireGrid.querySelectorAll('[data-stop-card]').forEach((el) => {
      el.addEventListener('click', (e) => e.stopPropagation());
    });

    wireGrid.querySelectorAll('[data-share-id]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const found = wireItems.find((item) => item.id === btn.dataset.shareId);
        if (found) openShareSheet(found);
      });
    });

    wireGrid.querySelectorAll('.news-card').forEach((card) => {
      card.addEventListener('click', () => {
        const found = wireItems.find((item) => item.id === card.dataset.storyId);
        if (found) openDispatchModal(found);
      });
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          const found = wireItems.find((item) => item.id === card.dataset.storyId);
          if (found) openDispatchModal(found);
        }
      });
    });
  }

  filterTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      activeCategory = tab.dataset.filter || 'ALL';
      visibleLimit = PAGE_SIZE;
      syncFilterControls();
      renderWire();
    });
  });

  countySelect?.addEventListener('change', () => {
    activeCounty = countySelect.value || 'ALL';
    visibleLimit = PAGE_SIZE;
    syncFilterControls();
    renderWire();
  });

  searchInput?.addEventListener('input', () => {
    searchQuery = searchInput.value || '';
    visibleLimit = PAGE_SIZE;
    renderWire();
  });

  resetBtn?.addEventListener('click', () => {
    activeCategory = 'ALL';
    activeCounty = 'ALL';
    searchQuery = '';
    visibleLimit = PAGE_SIZE;
    syncFilterControls();
    renderWire();
  });

  loadMoreBtn?.addEventListener('click', () => {
    visibleLimit += PAGE_SIZE;
    renderWire();
  });

  syncFilterControls();
  renderWire();

  // 6. Sponsor Banner & Affiliate Safety Gear Cards
  const sponsorSlotSection = document.getElementById('sponsor-slot');
  const sponsorBannerCard = document.getElementById('sponsor-banner-card');
  const sb = SITE_CONFIG.sponsorBanner;
  if (sponsorSlotSection && sponsorBannerCard) {
    if (sb?.enabled) {
      const rawCtaUrl = String(sb.ctaUrl || 'advertise.html').trim();
      const isExternalCta = /^https?:\/\//i.test(rawCtaUrl);
      const ctaHref = isExternalCta ? safeExternalUrl(rawCtaUrl, 'advertise.html') : rawCtaUrl;
      const ctaAttrs = isExternalCta ? 'target="_blank" rel="noopener noreferrer sponsored"' : '';
      const ctaLabel = sb.ctaLabel || 'View Media Kit & Rates →';

      sponsorBannerCard.innerHTML = `
        <div>
          <span class="eyebrow">${escapeHtml(sb.eyebrow)}</span>
          <h2 class="sponsor-banner-title">${escapeHtml(sb.title)}</h2>
          <p class="sponsor-banner-copy">${escapeHtml(sb.copy)}</p>
        </div>
        <a href="${escapeHtml(ctaHref)}" ${ctaAttrs} class="btn btn-navy" style="flex-shrink:0;">
          ${escapeHtml(ctaLabel)}
        </a>
      `;
    } else {
      sponsorSlotSection.hidden = true;
    }
  }

  const gearGrid = document.getElementById('gear-grid');
  const gearDisclosure = document.getElementById('gear-disclosure');
  if (gearGrid && Array.isArray(SITE_CONFIG.affiliates?.items)) {
    gearGrid.innerHTML = SITE_CONFIG.affiliates.items
      .map(
        (item) => `
      <article class="gear-card">
        <div>
          <span class="eyebrow">${escapeHtml(item.eyebrow)}</span>
          <h3 class="gear-title">${escapeHtml(item.title)}</h3>
          <p class="gear-copy">${escapeHtml(item.copy)}</p>
        </div>
        <div>
          <a href="${escapeHtml(buildAffiliateUrl(item.url))}" target="_blank" rel="noopener noreferrer sponsored" class="btn btn-outline btn-sm">
            ${escapeHtml(item.ctaLabel)}
          </a>
        </div>
      </article>
    `
      )
      .join('');
  }
  if (gearDisclosure && SITE_CONFIG.affiliates?.disclosure) {
    gearDisclosure.textContent = SITE_CONFIG.affiliates.disclosure;
  }

  // 7. Modals (Story Dossier, Anonymous Tip & Slide-Up Share Sheet)
  const storyModal = document.getElementById('story-modal');
  const tipModal = document.getElementById('tip-modal');
  const shareModal = document.getElementById('share-modal');
  let activeModalStory = null;
  let activeShareStory = null;

  function openModalElement(modalEl) {
    if (!modalEl) return;
    const body = modalEl.querySelector('.modal-body');
    if (body) body.scrollTop = 0;
    modalEl.classList.add('is-open');
    modalEl.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
    modalEl.querySelector('.modal-close-btn')?.focus();
  }

  function closeModalElement(modalEl) {
    if (!modalEl) return;
    modalEl.classList.remove('is-open');
    modalEl.setAttribute('aria-hidden', 'true');
    const stillOpen = document.querySelector('.modal-backdrop.is-open, .welcome-overlay.is-open, .mobile-drawer.is-open');
    if (!stillOpen) document.body.classList.remove('modal-open');
  }

  function openShareSheet(story) {
    if (!shareModal || !story) return;
    activeShareStory = story;
    const shareUrl = getCanonicalStoryUrl(story);
    const headline = String(story.headline || 'ConnecticutianX Dispatch').trim();
    const town = String(story.town || 'Connecticut').trim();
    const smsText = `${headline} — via ConnecticutianX ${shareUrl}`;
    const emailSubject = `${town && town !== 'Connecticut' ? `${town}: ` : ''}${headline} | ConnecticutianX`;
    const emailBody = `${headline}\n\nRead full Connecticut dispatch & official sources:\n${shareUrl}\n\n— ConnecticutianX (connecticutianx.com)`;
    const xText = `${headline} via @ConnecticutianX`;

    const shareTownBadge = document.getElementById('share-town-badge');
    const shareTitleEl = document.getElementById('share-modal-title');
    const shareLinkInput = document.getElementById('share-link-input');
    const shareCopyBtn = document.getElementById('share-copy-btn');

    if (shareTownBadge) shareTownBadge.textContent = town;
    if (shareTitleEl) shareTitleEl.textContent = headline;
    if (shareLinkInput) shareLinkInput.value = shareUrl;
    if (shareCopyBtn) shareCopyBtn.textContent = 'Copy';

    const setHref = (id, href) => {
      const el = document.getElementById(id);
      if (el) el.setAttribute('href', href);
    };
    setHref('share-sms-link', `sms:?&body=${encodeURIComponent(smsText)}`);
    setHref('share-email-link', `mailto:?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`);
    setHref('share-fb-link', `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`);
    setHref('share-x-link', `https://twitter.com/intent/tweet?text=${encodeURIComponent(xText)}&url=${encodeURIComponent(shareUrl)}`);
    setHref('share-wa-link', `https://wa.me/?text=${encodeURIComponent(smsText)}`);
    setHref('share-reddit-link', `https://www.reddit.com/submit?url=${encodeURIComponent(shareUrl)}&title=${encodeURIComponent(headline)}`);

    const nativeBtn = document.getElementById('share-native-btn');
    if (nativeBtn) {
      nativeBtn.hidden = typeof navigator.share !== 'function';
    }

    openModalElement(shareModal);
  }

  function buildReelModalStory(reel) {
    const links = reel.links || SITE_CONFIG.socialLinks;
    return {
      id: reel.id,
      town: reel.town || 'Connecticut',
      county: reel.county || 'Featured Reel',
      category: reel.category || 'CRIME',
      publishedDisplay: reel.publishedLabel || 'Featured 30s Short',
      headline: reel.headline,
      summary: reel.summary || '',
      voiceoverHook: reel.voiceoverHook || '',
      primaryPublisher: 'ConnecticutianX (@connecticutianx)',
      primaryUrl: links.youtube || SITE_CONFIG.socialLinks.youtube,
      sourceCount: 1,
      sources: [
        { publisher: 'YouTube Shorts', title: 'Watch on YouTube', url: links.youtube || SITE_CONFIG.socialLinks.youtube },
        { publisher: 'Facebook Reels', title: 'Watch on Facebook', url: links.facebook || SITE_CONFIG.socialLinks.facebook },
        { publisher: 'Instagram Reels', title: 'Watch on Instagram', url: links.instagram || SITE_CONFIG.socialLinks.instagram },
        { publisher: 'TikTok', title: 'Watch on TikTok', url: links.tiktok || SITE_CONFIG.socialLinks.tiktok }
      ]
    };
  }

  function openDispatchModal(story) {
    activeModalStory = story;
    const cat = CATEGORY_LABEL[story.category] || 'DISPATCH';
    const catClass = CATEGORY_CLASS[story.category] || 'cat-crime';

    document.getElementById('modal-town-badge').textContent = story.town || 'Connecticut';
    const catBadge = document.getElementById('modal-category-badge');
    catBadge.className = `cat-badge ${catClass}`;
    catBadge.textContent = cat;

    const multiBadge = document.getElementById('modal-multi-badge');
    if (story.sourceCount >= 2) {
      multiBadge.textContent = `✓ ${story.sourceCount} Sources Verified`;
      multiBadge.hidden = false;
    } else {
      multiBadge.hidden = true;
    }

    document.getElementById('modal-story-title').textContent = story.headline || '';
    document.getElementById('modal-county').textContent = story.county || 'Connecticut';
    document.getElementById('modal-timestamp').textContent = story.publishedDisplay || '';
    document.getElementById('modal-publisher').textContent = story.primaryPublisher || '';

    const summaryEl = document.getElementById('modal-summary-body');
    const summaryLabel = document.getElementById('modal-summary-label');
    const summaryText = String(story.summary || '').trim();
    if (summaryText) {
      summaryLabel.hidden = false;
      summaryEl.innerHTML = summaryText
        .split(/\n{2,}/)
        .map((p) => `<p>${escapeHtml(p)}</p>`)
        .join('');
    } else {
      summaryLabel.hidden = true;
      summaryEl.innerHTML =
        '<p>Full verified facts are available directly at the official Connecticut source links below.</p>';
    }

    const noteEl = document.getElementById('modal-historian-note');
    if (noteEl) {
      const noteText = story.voiceoverHook || buildHistorianNote(story);
      noteEl.innerHTML = `<strong style="display:block;font-size:0.74rem;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:4px;color:var(--navy);">ConnecticutianX Note (Commentary)</strong>${escapeHtml(
        noteText
      )}`;
    }

    const sourcesWrap = document.getElementById('modal-sources-wrap');
    const sourcesList = document.getElementById('modal-sources-list');
    if (Array.isArray(story.sources) && story.sources.length > 0) {
      sourcesList.innerHTML = story.sources
        .map(
          (src) =>
            `<li><a href="${escapeHtml(safeExternalUrl(src.url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(
              src.publisher || 'Source'
            )}: ${escapeHtml(src.title || src.url)} &nearr;</a></li>`
        )
        .join('');
      sourcesWrap.hidden = false;
    } else {
      sourcesWrap.hidden = true;
    }

    const affiliatePick =
      story.category === 'TRAFFIC'
        ? SITE_CONFIG.affiliates?.items?.[0]
        : SITE_CONFIG.affiliates?.items?.[1];
    const calloutEl = document.getElementById('modal-callout-box');
    if (calloutEl && affiliatePick) {
      calloutEl.innerHTML = `
        <div>
          <span class="eyebrow" style="margin-bottom:3px;">${escapeHtml(affiliatePick.eyebrow)}</span>
          <div style="font-size:0.88rem;font-weight:700;color:var(--ink);">${escapeHtml(affiliatePick.title)}</div>
        </div>
        <a href="${escapeHtml(buildAffiliateUrl(affiliatePick.url))}" target="_blank" rel="noopener noreferrer sponsored" class="btn btn-outline btn-xs" style="flex-shrink:0;">
          ${escapeHtml(affiliatePick.ctaLabel)}
        </a>
      `;
    }

    const primaryLinkBtn = document.getElementById('modal-primary-link');
    primaryLinkBtn.href = safeExternalUrl(story.primaryUrl || story.sources?.[0]?.url);

    const copyBtn = document.getElementById('modal-copy-link-btn');
    copyBtn.textContent = 'Copy Dispatch Link';

    openModalElement(storyModal);
  }

  document.getElementById('modal-share-btn')?.addEventListener('click', () => {
    if (activeModalStory) openShareSheet(activeModalStory);
  });

  document.getElementById('share-copy-btn')?.addEventListener('click', async () => {
    const shareInput = document.getElementById('share-link-input');
    const copyBtn = document.getElementById('share-copy-btn');
    const url = shareInput?.value || getCanonicalStoryUrl(activeShareStory);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      if (shareInput) {
        shareInput.focus();
        shareInput.select();
        document.execCommand?.('copy');
      }
    }
    if (copyBtn) {
      copyBtn.textContent = 'Copied ✓';
      window.setTimeout(() => {
        copyBtn.textContent = 'Copy';
      }, 2200);
    }
  });

  document.getElementById('share-native-btn')?.addEventListener('click', async () => {
    if (typeof navigator.share !== 'function' || !activeShareStory) return;
    try {
      await navigator.share({
        title: activeShareStory.headline || 'ConnecticutianX Dispatch',
        text: `${activeShareStory.headline || ''} — ConnecticutianX`,
        url: getCanonicalStoryUrl(activeShareStory)
      });
    } catch {
      // User dismissed native share sheet
    }
  });

  document.getElementById('modal-copy-link-btn')?.addEventListener('click', async () => {
    const copyBtn = document.getElementById('modal-copy-link-btn');
    const url = getCanonicalStoryUrl(activeModalStory);
    try {
      await navigator.clipboard.writeText(url);
      copyBtn.textContent = 'Link Copied ✓';
    } catch {
      copyBtn.textContent = 'Link Ready ✓';
    }
    window.setTimeout(() => {
      copyBtn.textContent = 'Copy Dispatch Link';
    }, 2200);
  });

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeModalElement(document.getElementById(btn.dataset.closeModal));
    });
  });

  [storyModal, tipModal, shareModal].forEach((backdrop) => {
    backdrop?.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModalElement(backdrop);
    });
  });

  document.getElementById('open-tip-modal-btn')?.addEventListener('click', () => {
    const tipFeedback = document.getElementById('tip-form-feedback');
    if (tipFeedback) {
      tipFeedback.className = 'form-feedback';
      tipFeedback.textContent = '';
    }
    openModalElement(tipModal);
  });

  // 8. Newsletter & Tip Forms
  const bannerForm = document.getElementById('banner-newsletter-form');
  const bannerEmail = document.getElementById('banner-email');
  const bannerFeedback = document.getElementById('banner-newsletter-feedback');

  bannerForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = (bannerEmail?.value || '').trim();
    if (!isValidEmail(email)) {
      showFeedback(bannerFeedback, 'error', 'Please enter a valid email address.');
      bannerEmail?.focus();
      return;
    }
    const ok = await submitStaticForm(bannerForm, 'newsletter-banner', SITE_CONFIG.endpoints.newsletterFormUrl, {
      email,
      source: 'banner-newsletter-form'
    });
    if (!ok) {
      showFeedback(bannerFeedback, 'error', 'Could not subscribe right now. Please try again.');
      return;
    }
    showFeedback(bannerFeedback, 'success', `Subscribed (${email}). Watch your inbox Sunday at 7:00 AM EST.`);
    if (bannerEmail) bannerEmail.value = '';
  });

  const tipForm = document.getElementById('anonymous-tip-form');
  const tipFeedback = document.getElementById('tip-form-feedback');

  tipForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const location = document.getElementById('tip-location').value.trim();
    const details = document.getElementById('tip-details').value.trim();
    const mediaLink = document.getElementById('tip-media-link')?.value.trim() || '';

    if (!location || !details) {
      showFeedback(tipFeedback, 'error', 'Please enter town/highway and incident details.');
      return;
    }

    const ok = await submitStaticForm(tipForm, 'anonymous-tip', SITE_CONFIG.endpoints.tipFormUrl, {
      location,
      details,
      mediaLink
    });
    if (!ok) {
      showFeedback(tipFeedback, 'error', 'Could not send tip right now. Please retry.');
      return;
    }
    showFeedback(tipFeedback, 'success', `Anonymous dispatch logged for "${location}". Stay Sharp, Connecticut.`);
    tipForm.reset();
  });

  // 9. Deep-link + First-Visit Full-Screen Email Gate
  const hashId = window.location.hash.replace('#', '').trim();
  const deepLinkedWire = hashId ? wireItems.find((item) => item.id === hashId) : null;
  const deepLinkedReel = !deepLinkedWire && hashId ? featuredReels.find((r) => r.id === hashId) : null;
  const deepLinked = deepLinkedWire || (deepLinkedReel ? buildReelModalStory(deepLinkedReel) : null);
  if (deepLinked) openDispatchModal(deepLinked);

  const welcomeModal = document.getElementById('welcome-modal');
  const welcomeCloseBtn = document.getElementById('welcome-close-btn');
  const welcomeSkipBtn = document.getElementById('welcome-skip-btn');
  const welcomeForm = document.getElementById('welcome-newsletter-form');
  const welcomeEmailInput = document.getElementById('welcome-email');
  const welcomeFeedback = document.getElementById('welcome-newsletter-feedback');

  function openWelcomeModal() {
    if (!welcomeModal) return;
    welcomeModal.classList.add('is-open');
    welcomeModal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
    welcomeCloseBtn?.focus();
  }

  function dismissWelcomeModal() {
    if (!welcomeModal) return;
    welcomeModal.classList.remove('is-open');
    welcomeModal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('modal-open');
    try {
      localStorage.setItem('ctx-welcome-dismissed', '1');
    } catch {
      // ignore
    }
  }

  welcomeCloseBtn?.addEventListener('click', dismissWelcomeModal);
  welcomeSkipBtn?.addEventListener('click', dismissWelcomeModal);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (shareModal?.classList.contains('is-open')) {
        closeModalElement(shareModal);
        return;
      }
      if (welcomeModal?.classList.contains('is-open')) dismissWelcomeModal();
      if (storyModal?.classList.contains('is-open')) closeModalElement(storyModal);
      if (tipModal?.classList.contains('is-open')) closeModalElement(tipModal);
    }
  });

  welcomeForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = (welcomeEmailInput?.value || '').trim();
    if (!isValidEmail(email)) {
      showFeedback(welcomeFeedback, 'error', 'Please enter a valid email address.');
      welcomeEmailInput?.focus();
      return;
    }
    const ok = await submitStaticForm(welcomeForm, 'newsletter-welcome', SITE_CONFIG.endpoints.newsletterFormUrl, {
      email,
      source: 'welcome-fullscreen'
    });
    if (!ok) {
      showFeedback(welcomeFeedback, 'error', 'Submission failed. Please try again.');
      return;
    }
    showFeedback(welcomeFeedback, 'success', `Subscribed (${email}). Entering ConnecticutianX...`);
    if (welcomeEmailInput) welcomeEmailInput.value = '';
    window.setTimeout(dismissWelcomeModal, 1400);
  });

  const forceWelcome = new URLSearchParams(window.location.search).get('welcome') === '1';
  let wasDismissed = false;
  try {
    wasDismissed = localStorage.getItem('ctx-welcome-dismissed') === '1';
  } catch {
    wasDismissed = false;
  }

  if (!deepLinked && (forceWelcome || !wasDismissed)) {
    openWelcomeModal();
  }
});
