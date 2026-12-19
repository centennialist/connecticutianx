import { SITE_CONFIG } from './config.js';

const PINNED_STORAGE_KEY = 'ctx-pinned-cams';
const MAX_PINNED_CAMS = 6;
const CAM_REFRESH_MS = 15000;
const TRAFFIC_REFRESH_MS = 60000;

const CT_CENTER = [41.58, -72.7];
const CT_ZOOM = 9;

const ESRI_STREET_TILES =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';

const SHARE_ICON_SVG = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>`;

const CATEGORY_META = {
  CLOSURE: { label: 'CLOSURE', badgeClass: 'sev-closure', layerKey: 'severe' },
  INCIDENT: { label: 'INCIDENT / CRASH', badgeClass: 'sev-incident', layerKey: 'severe' },
  ROADWORK: { label: 'ROADWORK', badgeClass: 'sev-roadwork', layerKey: 'roadwork' },
  DELAY: { label: 'DELAY', badgeClass: 'sev-delay', layerKey: 'delays' }
};

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeExternalUrl(rawUrl, fallback = 'https://ctroads.org') {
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

async function initTopNewsWireTicker() {
  const tickerEl = document.getElementById('top-wire-ticker');
  const wireUpdatedEl = document.getElementById('wire-updated-label');
  if (!tickerEl && !wireUpdatedEl) return;

  const isLocal =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.protocol === 'file:';

  let payload = null;
  if (!isLocal && SITE_CONFIG.liveDataBaseUrl) {
    try {
      const base = String(SITE_CONFIG.liveDataBaseUrl).replace(/\/+$/, '');
      payload = await fetchJsonWithTimeout(`${base}/data/wire.json?v=${Math.floor(Date.now() / 60000)}`, 6000);
    } catch {
      // fall through to local wire.json
    }
  }
  if (!payload || !Array.isArray(payload.items)) {
    try {
      payload = await fetchJsonWithTimeout('data/wire.json', 6000);
    } catch {
      if (tickerEl) tickerEl.innerHTML = '<span class="wire-ticker-loading">Connecticut dispatches standing by.</span>';
      return;
    }
  }

  if (wireUpdatedEl) {
    wireUpdatedEl.textContent = payload?.updatedDisplay
      ? `WIRE UPDATED: ${payload.updatedDisplay}`
      : 'WIRE READY FOR SYNC';
  }

  if (!tickerEl) return;
  const items = Array.isArray(payload?.items) ? payload.items.slice(0, 15) : [];
  if (items.length === 0) {
    tickerEl.innerHTML = '<span class="wire-ticker-loading">Connecticut dispatches standing by.</span>';
    return;
  }

  const buildItems = (isClone) =>
    items
      .map((item) => {
        const town = item.town && item.town !== 'Connecticut' ? item.town.toUpperCase() : item.category || 'CT';
        const headline = String(item.headline || '').replace(/\s+/g, ' ').trim();
        return `
          <a href="index.html#${encodeURIComponent(item.id)}" class="wire-ticker-item"${
            isClone ? ' tabindex="-1"' : ''
          }>
            <span class="wire-ticker-town">${escapeHtml(town)}</span>
            <span class="wire-ticker-text">${escapeHtml(headline)}</span>
            <span class="wire-ticker-sep" aria-hidden="true">&bull;</span>
          </a>
        `;
      })
      .join('');

  const totalChars = items.reduce(
    (sum, item) => sum + String(item.headline || '').length + String(item.town || '').length + 8,
    0
  );
  const durationSec = Math.max(28, Math.min(180, Math.round(totalChars * 0.14)));

  tickerEl.innerHTML = `
    <div class="wire-ticker-inner" style="--wire-ticker-duration:${durationSec}s;">
      <div class="wire-ticker-track">
        ${buildItems(false)}
      </div>
      <div class="wire-ticker-track" aria-hidden="true">
        ${buildItems(true)}
      </div>
    </div>
  `;
}

function buildAffiliateUrl(rawUrl) {
  const cleanUrl = safeExternalUrl(rawUrl, 'https://www.amazon.com');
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

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function showFeedback(el, type, message) {
  if (!el) return;
  el.className = `form-feedback is-${type}`;
  el.textContent = message;
}

async function submitStaticForm(formEl, formName, endpointUrl, payload) {
  try {
    if (endpointUrl) {
      const res = await fetch(endpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ formName, ...payload })
      });
      return res.ok;
    }
    const isLocal =
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.protocol === 'file:';
    if (isLocal) {
      return true;
    }
    const body = new URLSearchParams({ 'form-name': formName, ...payload }).toString();
    const res = await fetch('/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body
    });
    return res.ok;
  } catch {
    return false;
  }
}

function haversineMiles(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 3958.8;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function findNearestCameras(ev, cameras, limit = 3) {
  if (!cameras.length) return [];
  if (typeof ev.lat === 'number' && typeof ev.lng === 'number') {
    return cameras
      .filter((c) => typeof c.lat === 'number' && typeof c.lng === 'number')
      .map((cam) => ({ cam, dist: haversineMiles(ev.lat, ev.lng, cam.lat, cam.lng) }))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, limit);
  }
  return cameras
    .filter((c) => c.corridor === ev.corridor)
    .slice(0, limit)
    .map((cam) => ({ cam, dist: null }));
}

function withCacheBust(url) {
  const base = safeExternalUrl(url, '');
  if (!base) return '';
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}t=${Date.now()}`;
}

function loadPinnedIds() {
  try {
    const raw = JSON.parse(localStorage.getItem(PINNED_STORAGE_KEY) || '[]');
    if (Array.isArray(raw)) {
      return [...new Set(raw.map((id) => String(id).trim()).filter(Boolean))].slice(0, MAX_PINNED_CAMS);
    }
  } catch {
    // ignore
  }
  return [];
}

function savePinnedIds(ids) {
  try {
    localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(ids.slice(0, MAX_PINNED_CAMS)));
  } catch {
    // ignore
  }
}

function getAdjacentCameras(camera, allCameras) {
  if (!camera) return { prev: null, next: null, index: 0, total: 0 };
  const sameRoute = allCameras.filter((c) => c.corridor === camera.corridor);
  const idx = sameRoute.findIndex((c) => c.id === camera.id);
  if (idx === -1 || sameRoute.length <= 1) {
    return { prev: null, next: null, index: 1, total: sameRoute.length || 1 };
  }
  return {
    prev: idx > 0 ? sameRoute[idx - 1] : sameRoute[sameRoute.length - 1],
    next: idx < sameRoute.length - 1 ? sameRoute[idx + 1] : sameRoute[0],
    index: idx + 1,
    total: sameRoute.length
  };
}

function matchesCorridor(itemCorridor, selectedCorridor) {
  if (selectedCorridor === 'ALL') return true;
  return itemCorridor === selectedCorridor;
}

function matchesSearch(haystack, query) {
  if (!query) return true;
  const q = query.toLowerCase();
  return haystack.toLowerCase().includes(q);
}

async function fetchJsonWithTimeout(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    window.clearTimeout(timer);
  }
}

async function loadFeedWithFallback(apiUrl, fallbackPath, expectedKey) {
  try {
    const liveData = await fetchJsonWithTimeout(apiUrl, 7500);
    if (liveData && Array.isArray(liveData[expectedKey])) {
      return { data: liveData, isLive: true };
    }
  } catch {
    // Fall back to static snapshot (e.g. local python server or upstream timeout)
  }
  try {
    const snap = await fetchJsonWithTimeout(fallbackPath, 7500);
    if (snap && Array.isArray(snap[expectedKey])) {
      return { data: snap, isLive: false };
    }
  } catch {
    // ignore
  }
  return { data: { [expectedKey]: [], updatedDisplay: '' }, isLive: false };
}

function initAnalytics() {
  const cfg = SITE_CONFIG.analytics || {};
  const gaId = String(cfg.ga4MeasurementId || '').trim();
  if (gaId && !window.gtag) {
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() {
      window.dataLayer.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', gaId);
  }
}

function renderSponsorAndGear() {
  const sponsorSlotSection = document.getElementById('sponsor-slot');
  const sponsorBannerCard = document.getElementById('sponsor-banner-card');
  if (sponsorSlotSection && sponsorBannerCard) {
    const sb = SITE_CONFIG.sponsorBanner;
    if (sb?.enabled) {
      const rawCta = sb.ctaUrl || 'advertise.html';
      const isExternal = /^https?:\/\//i.test(rawCta);
      const ctaHref = isExternal ? safeExternalUrl(rawCta) : rawCta;
      const ctaAttrs = isExternal ? 'target="_blank" rel="noopener noreferrer sponsored"' : '';
      sponsorBannerCard.innerHTML = `
        <div>
          <span class="eyebrow">${escapeHtml(sb.eyebrow)}</span>
          <h2 class="sponsor-banner-title">${escapeHtml(sb.title)}</h2>
          <p class="sponsor-banner-copy">${escapeHtml(sb.copy)}</p>
        </div>
        <a href="${escapeHtml(ctaHref)}" ${ctaAttrs} class="btn btn-navy" style="flex-shrink:0;">
          ${escapeHtml(sb.ctaLabel || 'View Media Kit & Rates →')}
        </a>
      `;
    } else {
      sponsorSlotSection.hidden = true;
    }
  }

  const gearGrid = document.getElementById('traffic-gear-grid');
  const gearDisclosure = document.getElementById('traffic-gear-disclosure');
  const dashcamPick = SITE_CONFIG.affiliates?.items?.[0];
  if (gearGrid && dashcamPick) {
    gearGrid.innerHTML = `
      <article class="gear-card">
        <div>
          <span class="eyebrow">${escapeHtml(dashcamPick.eyebrow)}</span>
          <h3 class="gear-title">${escapeHtml(dashcamPick.title)}</h3>
          <p class="gear-copy">${escapeHtml(dashcamPick.copy)}</p>
        </div>
        <div>
          <a href="${escapeHtml(buildAffiliateUrl(dashcamPick.url))}" target="_blank" rel="noopener noreferrer sponsored" class="btn btn-outline btn-sm">
            ${escapeHtml(dashcamPick.ctaLabel)}
          </a>
        </div>
      </article>
    `;
  }
  if (gearDisclosure && SITE_CONFIG.affiliates?.disclosure) {
    gearDisclosure.textContent = SITE_CONFIG.affiliates.disclosure;
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  initAnalytics();
  renderSponsorAndGear();
  initTopNewsWireTicker();

  // State
  const apiBase = SITE_CONFIG.trafficApiUrl || '/.netlify/functions/ctroads';
  let trafficEvents = [];
  let cameras = [];
  let trafficSummary = { total: 0, closures: 0, incidents: 0, roadwork: 0, delays: 0, byCorridor: {} };
  let isLiveTraffic = false;
  let activeCorridor = new URLSearchParams(window.location.search).get('corridor') || 'ALL';
  let searchQuery = '';
  let layerState = { cameras: true, severe: true, roadwork: true, delays: true };
  let pinnedIds = loadPinnedIds();
  let activeCamera = null;
  let autoRefreshOn = true;
  let activeShare = null;
  let camRefreshTimer = null;
  let trafficRefreshTimer = null;
  let highlightCircle = null;

  // DOM refs
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  const metaThemeColor = document.getElementById('meta-theme-color');
  const sourceBadge = document.getElementById('traffic-source-badge');
  const updatedLabel = document.getElementById('traffic-updated-label');
  const refreshBtn = document.getElementById('traffic-refresh-btn');
  const trafficTickerSlot = document.getElementById('traffic-ticker-slot');
  const corridorChipsWrap = document.getElementById('traffic-corridor-chips');
  const searchInput = document.getElementById('traffic-search');
  const resetBtn = document.getElementById('traffic-reset-btn');
  const commuteJumpBtn = document.getElementById('commute-jump-btn');
  const commuteCountBadge = document.getElementById('commute-count-badge');
  const commuteHeadingCount = document.getElementById('commute-heading-count');
  const commuteEmptyState = document.getElementById('commute-empty-state');
  const commuteGrid = document.getElementById('commute-grid');
  const commuteRefreshToggle = document.getElementById('commute-refresh-toggle');
  const commuteRefreshAllBtn = document.getElementById('commute-refresh-all-btn');
  const alertsGrid = document.getElementById('traffic-alerts-grid');
  const alertsEmpty = document.getElementById('traffic-alerts-empty');
  const alertsShowingLabel = document.getElementById('alerts-showing-label');
  const mapVisibleSummary = document.getElementById('map-visible-summary');
  const mapFitBtn = document.getElementById('map-fit-btn');
  const mapShell = document.getElementById('traffic-map-shell');

  // Camera sheet refs
  const camSheet = document.getElementById('camera-sheet');
  const camSheetBackdrop = document.getElementById('camera-sheet-backdrop');
  const camSheetClose = document.getElementById('cam-sheet-close');
  const camSheetCorridor = document.getElementById('cam-sheet-corridor');
  const camSheetDirection = document.getElementById('cam-sheet-direction');
  const camSheetTown = document.getElementById('cam-sheet-town');
  const camSheetTitle = document.getElementById('cam-sheet-title');
  const camSheetDesc = document.getElementById('cam-sheet-desc');
  const camSheetImg = document.getElementById('cam-sheet-img');
  const camSheetShimmer = document.getElementById('cam-sheet-shimmer');
  const camSheetOffline = document.getElementById('cam-sheet-offline');
  const camSheetLiveChip = document.getElementById('cam-sheet-live-chip');
  const camSheetRetryBtn = document.getElementById('cam-sheet-retry-btn');
  const camSheetCtroadsFallback = document.getElementById('cam-sheet-ctroads-fallback');
  const camSheetSourceLink = document.getElementById('cam-sheet-source-link');
  const camSheetRefreshMeta = document.getElementById('cam-sheet-refresh-meta');
  const camAutoRefreshToggle = document.getElementById('cam-autorefresh-toggle');
  const camRefreshNowBtn = document.getElementById('cam-refresh-now-btn');
  const camPrevBtn = document.getElementById('cam-prev-btn');
  const camNextBtn = document.getElementById('cam-next-btn');
  const camNavPos = document.getElementById('cam-nav-pos');
  const camPinBtn = document.getElementById('cam-pin-btn');
  const camShareBtn = document.getElementById('cam-share-btn');

  // Share modal refs
  const shareModal = document.getElementById('share-modal');
  const shareTypeBadge = document.getElementById('share-type-badge');
  const shareTownBadge = document.getElementById('share-town-badge');
  const shareModalTitle = document.getElementById('share-modal-title');
  const shareLinkInput = document.getElementById('share-link-input');
  const shareCopyBtn = document.getElementById('share-copy-btn');
  const shareNativeBtn = document.getElementById('share-native-btn');

  // Mobile Menu Drawer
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
    } else if (!document.querySelector('.modal-backdrop.is-open')) {
      document.body.classList.remove('modal-open');
    }
  }

  mobileToggle?.addEventListener('click', () => setDrawerOpen(!mobileDrawer?.classList.contains('is-open')));
  mobileDrawerClose?.addEventListener('click', () => setDrawerOpen(false));
  mobileDrawer?.querySelectorAll('[data-close-drawer], .drawer-link').forEach((el) => {
    el.addEventListener('click', () => setDrawerOpen(false));
  });

  // Leaflet Map Init (with graceful fallback if CDN fails)
  let map = null;
  let tileLayer = null;
  let cameraCluster = null;
  let layerGroups = { severe: null, roadwork: null, delays: null };
  const cameraMarkers = new Map();
  const eventMarkers = new Map();

  function isDarkTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
  }

  function applyMapBasemap() {
    if (!map || !window.L || tileLayer) return;
    tileLayer = window.L.tileLayer(ESRI_STREET_TILES, {
      attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Garmin, NOAA, OpenStreetMap',
      maxZoom: 18
    }).addTo(map);
  }

  if (window.L) {
    map = window.L.map('ct-traffic-map', {
      center: CT_CENTER,
      zoom: CT_ZOOM,
      preferCanvas: true,
      zoomControl: true,
      minZoom: 7,
      maxZoom: 18
    });

    applyMapBasemap();

    if (window.L.markerClusterGroup) {
      cameraCluster = window.L.markerClusterGroup({
        maxClusterRadius: 48,
        disableClusteringAtZoom: 13,
        showCoverageOnHover: false,
        spiderfyOnMaxZoom: true,
        iconCreateFunction(cluster) {
          const count = cluster.getChildCount();
          const sizeClass = count >= 40 ? 'cam-cluster-lg' : count >= 15 ? 'cam-cluster-md' : 'cam-cluster-sm';
          return window.L.divIcon({
            html: `<div><span>${count}</span></div>`,
            className: `cam-cluster ${sizeClass}`,
            iconSize: count >= 40 ? [42, 42] : count >= 15 ? [36, 36] : [30, 30]
          });
        }
      });
    } else {
      cameraCluster = window.L.layerGroup();
    }

    layerGroups = {
      severe: window.L.layerGroup().addTo(map),
      roadwork: window.L.layerGroup().addTo(map),
      delays: window.L.layerGroup().addTo(map)
    };
    cameraCluster.addTo(map);
  } else if (mapVisibleSummary) {
    mapVisibleSummary.textContent = 'Interactive map library unavailable — use the alerts & camera feed below.';
  }

  // Theme Toggle synced with CARTO tiles
  function syncThemeButton(dark) {
    if (themeToggleBtn) {
      themeToggleBtn.textContent = dark ? 'DAY MODE' : 'NIGHT MODE';
      themeToggleBtn.setAttribute('aria-pressed', String(dark));
    }
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', dark ? '#0B1120' : '#F5F7FA');
    }
    applyMapBasemap();
  }

  syncThemeButton(isDarkTheme());

  themeToggleBtn?.addEventListener('click', () => {
    const nextDark = !isDarkTheme();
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

  // Share Sheet
  function openShareSheet(info) {
    if (!shareModal || !info) return;
    activeShare = info;
    if (shareTypeBadge) {
      shareTypeBadge.textContent = info.badge || 'SHARE';
      shareTypeBadge.className = `cat-badge ${info.badgeClass || 'cat-traffic'}`;
    }
    if (shareTownBadge) shareTownBadge.textContent = info.town || 'CONNECTICUT';
    if (shareModalTitle) shareModalTitle.textContent = info.title || '';
    if (shareLinkInput) shareLinkInput.value = info.url || '';
    if (shareCopyBtn) shareCopyBtn.textContent = 'Copy';

    const text = `${info.title} — via ConnecticutianX ${info.url}`;
    const setHref = (id, href) => {
      const el = document.getElementById(id);
      if (el) el.setAttribute('href', href);
    };
    setHref('share-sms-link', `sms:?&body=${encodeURIComponent(text)}`);
    setHref('share-email-link', `mailto:?subject=${encodeURIComponent(`${info.title} | ConnecticutianX`)}&body=${encodeURIComponent(`${info.title}\n\nView live map & cameras:\n${info.url}`)}`);
    setHref('share-fb-link', `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(info.url)}`);
    setHref('share-x-link', `https://twitter.com/intent/tweet?text=${encodeURIComponent(`${info.title} via @ConnecticutianX`)}&url=${encodeURIComponent(info.url)}`);
    setHref('share-wa-link', `https://wa.me/?text=${encodeURIComponent(text)}`);
    setHref('share-reddit-link', `https://www.reddit.com/submit?url=${encodeURIComponent(info.url)}&title=${encodeURIComponent(info.title)}`);

    if (shareNativeBtn) {
      shareNativeBtn.hidden = typeof navigator.share !== 'function';
    }
    shareModal.classList.add('is-open');
    shareModal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
    shareModal.querySelector('.modal-close-btn')?.focus();
  }

  function closeShareSheet() {
    if (!shareModal) return;
    shareModal.classList.remove('is-open');
    shareModal.setAttribute('aria-hidden', 'true');
    if (!mobileDrawer?.classList.contains('is-open')) {
      document.body.classList.remove('modal-open');
    }
  }

  shareModal?.querySelectorAll('[data-close-modal="share-modal"]').forEach((btn) => {
    btn.addEventListener('click', closeShareSheet);
  });
  shareModal?.addEventListener('click', (e) => {
    if (e.target === shareModal) closeShareSheet();
  });

  shareCopyBtn?.addEventListener('click', async () => {
    const url = shareLinkInput?.value || activeShare?.url || '';
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      shareLinkInput?.select();
      document.execCommand?.('copy');
    }
    shareCopyBtn.textContent = 'Copied ✓';
    window.setTimeout(() => {
      shareCopyBtn.textContent = 'Copy';
    }, 2000);
  });

  shareNativeBtn?.addEventListener('click', async () => {
    if (typeof navigator.share !== 'function' || !activeShare) return;
    try {
      await navigator.share({ title: activeShare.title, text: activeShare.title, url: activeShare.url });
    } catch {
      // dismissed
    }
  });

  // Camera Image Loading
  function loadCameraImageIntoSheet(cam) {
    if (!cam || !camSheetImg) return;
    if (camSheetShimmer) camSheetShimmer.hidden = false;
    if (camSheetOffline) camSheetOffline.hidden = true;
    if (camSheetLiveChip) camSheetLiveChip.hidden = true;
    camSheetImg.hidden = false;

    const src = withCacheBust(cam.imageUrl);
    if (!src || cam.disabled) {
      if (camSheetShimmer) camSheetShimmer.hidden = true;
      camSheetImg.hidden = true;
      if (camSheetOffline) camSheetOffline.hidden = false;
      return;
    }

    const loader = new Image();
    loader.referrerPolicy = 'no-referrer';
    let settled = false;
    const timeout = window.setTimeout(() => {
      if (settled || activeCamera?.id !== cam.id) return;
      settled = true;
      if (camSheetShimmer) camSheetShimmer.hidden = true;
      camSheetImg.hidden = true;
      if (camSheetOffline) camSheetOffline.hidden = false;
    }, 10000);

    loader.onload = () => {
      if (settled || activeCamera?.id !== cam.id) return;
      settled = true;
      window.clearTimeout(timeout);
      camSheetImg.src = loader.src;
      camSheetImg.alt = `Live CTDOT camera: ${cam.name}`;
      camSheetImg.hidden = false;
      if (camSheetShimmer) camSheetShimmer.hidden = true;
      if (camSheetOffline) camSheetOffline.hidden = true;
      if (camSheetLiveChip) {
        camSheetLiveChip.hidden = false;
        const ts = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' });
        camSheetLiveChip.textContent = `LIVE · ${ts}`;
      }
    };
    loader.onerror = () => {
      if (settled || activeCamera?.id !== cam.id) return;
      settled = true;
      window.clearTimeout(timeout);
      if (camSheetShimmer) camSheetShimmer.hidden = true;
      camSheetImg.hidden = true;
      if (camSheetOffline) camSheetOffline.hidden = false;
    };
    loader.src = src;
  }

  function syncPinButton() {
    if (!camPinBtn || !activeCamera) return;
    const isPinned = pinnedIds.includes(activeCamera.id);
    if (isPinned) {
      camPinBtn.textContent = '★ Pinned in My Commute';
      camPinBtn.className = 'btn btn-navy btn-sm';
    } else if (pinnedIds.length >= MAX_PINNED_CAMS) {
      camPinBtn.textContent = `Commute Full (${MAX_PINNED_CAMS}/${MAX_PINNED_CAMS})`;
      camPinBtn.className = 'btn btn-outline btn-sm';
    } else {
      camPinBtn.textContent = '☆ Pin to My Commute';
      camPinBtn.className = 'btn btn-crimson btn-sm';
    }
  }

  function syncRefreshControls() {
    if (camAutoRefreshToggle) {
      camAutoRefreshToggle.textContent = autoRefreshOn ? 'Pause' : 'Resume';
      camAutoRefreshToggle.setAttribute('aria-pressed', String(autoRefreshOn));
    }
    if (camSheetRefreshMeta) {
      camSheetRefreshMeta.textContent = autoRefreshOn ? 'Auto-refresh: 15s' : 'Auto-refresh: Paused';
    }
    if (commuteRefreshToggle) {
      commuteRefreshToggle.textContent = autoRefreshOn ? 'Auto-Refresh: ON' : 'Auto-Refresh: PAUSED';
      commuteRefreshToggle.setAttribute('aria-pressed', String(autoRefreshOn));
    }
  }

  function highlightPoint(lat, lng, color = '#38BDF8') {
    if (!map || !window.L || typeof lat !== 'number' || typeof lng !== 'number') return;
    if (highlightCircle) {
      map.removeLayer(highlightCircle);
    }
    highlightCircle = window.L.circleMarker([lat, lng], {
      radius: 22,
      color,
      weight: 3,
      opacity: 0.9,
      fillColor: color,
      fillOpacity: 0.14,
      interactive: false
    }).addTo(map);
  }

  function openCameraSheet(cam, { panMap = true, updateHash = true } = {}) {
    if (!cam || !camSheet) return;
    activeCamera = cam;

    if (camSheetCorridor) camSheetCorridor.textContent = cam.corridor || 'CT';
    if (camSheetDirection) camSheetDirection.textContent = (cam.direction || 'BOTH WAYS').toUpperCase();
    if (camSheetTown) camSheetTown.textContent = cam.town || 'Connecticut';
    if (camSheetTitle) camSheetTitle.textContent = cam.name;
    if (camSheetDesc) {
      camSheetDesc.textContent = cam.viewDescription || `${cam.county || 'Connecticut'} · Source: ${cam.source || 'ConnDOT'}`;
    }
    if (camSheetCtroadsFallback) camSheetCtroadsFallback.href = safeExternalUrl(cam.ctroadsUrl, 'https://ctroads.org/cctv');
    if (camSheetSourceLink) camSheetSourceLink.href = safeExternalUrl(cam.ctroadsUrl, 'https://ctroads.org/cctv');

    const { prev, next, index, total } = getAdjacentCameras(cam, cameras);
    if (camPrevBtn) camPrevBtn.disabled = !prev;
    if (camNextBtn) camNextBtn.disabled = !next;
    if (camNavPos) camNavPos.textContent = `${cam.corridor} · ${index} / ${total}`;

    syncPinButton();
    syncRefreshControls();

    const isMobile = window.matchMedia('(max-width: 959px)').matches;
    camSheet.hidden = false;
    camSheet.setAttribute('aria-hidden', 'false');
    mapShell?.classList.add('has-camera-open');
    if (camSheetBackdrop) camSheetBackdrop.hidden = !isMobile;

    if (map) {
      window.setTimeout(() => map.invalidateSize(), 120);
      if (panMap && typeof cam.lat === 'number' && typeof cam.lng === 'number') {
        map.flyTo([cam.lat, cam.lng], Math.max(map.getZoom(), 13), { duration: 0.45 });
        highlightPoint(cam.lat, cam.lng, '#38BDF8');
      }
    }

    if (updateHash) {
      history.replaceState(null, '', `#cam-${encodeURIComponent(cam.id)}`);
    }

    loadCameraImageIntoSheet(cam);
  }

  function closeCameraSheet() {
    activeCamera = null;
    if (camSheet) {
      camSheet.hidden = true;
      camSheet.setAttribute('aria-hidden', 'true');
    }
    if (camSheetBackdrop) camSheetBackdrop.hidden = true;
    mapShell?.classList.remove('has-camera-open');
    if (highlightCircle && map) {
      map.removeLayer(highlightCircle);
      highlightCircle = null;
    }
    if (map) window.setTimeout(() => map.invalidateSize(), 120);
    if (window.location.hash.startsWith('#cam-')) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  camSheetClose?.addEventListener('click', closeCameraSheet);
  camSheetBackdrop?.addEventListener('click', closeCameraSheet);
  camSheetRetryBtn?.addEventListener('click', () => activeCamera && loadCameraImageIntoSheet(activeCamera));
  camRefreshNowBtn?.addEventListener('click', () => activeCamera && loadCameraImageIntoSheet(activeCamera));

  camPrevBtn?.addEventListener('click', () => {
    const { prev } = getAdjacentCameras(activeCamera, cameras);
    if (prev) openCameraSheet(prev);
  });
  camNextBtn?.addEventListener('click', () => {
    const { next } = getAdjacentCameras(activeCamera, cameras);
    if (next) openCameraSheet(next);
  });

  function toggleAutoRefresh() {
    autoRefreshOn = !autoRefreshOn;
    syncRefreshControls();
  }
  camAutoRefreshToggle?.addEventListener('click', toggleAutoRefresh);
  commuteRefreshToggle?.addEventListener('click', toggleAutoRefresh);

  camPinBtn?.addEventListener('click', () => {
    if (!activeCamera) return;
    const id = activeCamera.id;
    if (pinnedIds.includes(id)) {
      pinnedIds = pinnedIds.filter((pid) => pid !== id);
    } else if (pinnedIds.length < MAX_PINNED_CAMS) {
      pinnedIds = [...pinnedIds, id];
    } else {
      return;
    }
    savePinnedIds(pinnedIds);
    syncPinButton();
    renderPinnedCommute();
  });

  camShareBtn?.addEventListener('click', () => {
    if (!activeCamera) return;
    const base = String(SITE_CONFIG.siteUrl || 'https://connecticutianx.com').replace(/\/+$/, '');
    openShareSheet({
      badge: 'HIGHWAY CAMERA',
      badgeClass: 'cat-court',
      town: activeCamera.town || activeCamera.corridor,
      title: `Live CTDOT Camera: ${activeCamera.name}`,
      url: `${base}/traffic.html#cam-${encodeURIComponent(activeCamera.id)}`
    });
  });

  // Pinned My Commute Grid
  function refreshPinnedImages() {
    if (!commuteGrid || commuteGrid.hidden) return;
    commuteGrid.querySelectorAll('img[data-cam-url]').forEach((img) => {
      const base = img.dataset.camUrl;
      if (!base) return;
      const nextSrc = withCacheBust(base);
      const loader = new Image();
      loader.referrerPolicy = 'no-referrer';
      loader.onload = () => {
        img.src = loader.src;
        img.classList.remove('is-offline');
      };
      loader.onerror = () => {
        img.classList.add('is-offline');
      };
      loader.src = nextSrc;
    });
  }

  function renderPinnedCommute() {
    const pinnedCams = pinnedIds
      .map((id) => cameras.find((c) => c.id === id))
      .filter(Boolean);

    if (commuteCountBadge) commuteCountBadge.textContent = String(pinnedCams.length);
    if (commuteHeadingCount) commuteHeadingCount.textContent = `(${pinnedCams.length}/${MAX_PINNED_CAMS})`;

    if (!commuteGrid || !commuteEmptyState) return;
    if (pinnedCams.length === 0) {
      commuteEmptyState.hidden = false;
      commuteGrid.hidden = true;
      commuteGrid.innerHTML = '';
      return;
    }

    commuteEmptyState.hidden = true;
    commuteGrid.hidden = false;
    commuteGrid.innerHTML = pinnedCams
      .map(
        (cam) => `
      <article class="commute-card" data-pinned-card="${escapeHtml(cam.id)}">
        <div class="commute-card-media" data-open-cam="${escapeHtml(cam.id)}" role="button" tabindex="0" aria-label="Expand camera ${escapeHtml(cam.name)}">
          <img
            src="${escapeHtml(withCacheBust(cam.imageUrl))}"
            data-cam-url="${escapeHtml(cam.imageUrl)}"
            alt="Live CTDOT camera: ${escapeHtml(cam.name)}"
            loading="lazy"
            referrerpolicy="no-referrer"
            onerror="this.classList.add('is-offline')"
          />
          <div class="commute-card-badges">
            <span class="corridor-badge">${escapeHtml(cam.corridor)}</span>
            <span class="town-badge">${escapeHtml(cam.town)}</span>
          </div>
          <span class="commute-live-dot" title="Auto-refreshing every 15s">LIVE</span>
        </div>
        <div class="commute-card-body">
          <h3 class="commute-card-title">${escapeHtml(cam.name)}</h3>
          <div class="commute-card-actions">
            <button type="button" class="btn btn-outline btn-xs" data-open-cam="${escapeHtml(cam.id)}">Expand / Locate</button>
            <button type="button" class="btn btn-outline btn-xs" data-unpin-cam="${escapeHtml(cam.id)}">Remove</button>
          </div>
        </div>
      </article>
    `
      )
      .join('');

    commuteGrid.querySelectorAll('[data-open-cam]').forEach((el) => {
      el.addEventListener('click', () => {
        const cam = cameras.find((c) => c.id === el.dataset.openCam);
        if (cam) {
          document.getElementById('traffic-map-shell')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          openCameraSheet(cam);
        }
      });
    });

    commuteGrid.querySelectorAll('[data-unpin-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.unpinCam;
        pinnedIds = pinnedIds.filter((pid) => pid !== id);
        savePinnedIds(pinnedIds);
        syncPinButton();
        renderPinnedCommute();
      });
    });
  }

  commuteJumpBtn?.addEventListener('click', () => {
    document.getElementById('my-commute-section')?.scrollIntoView({ behavior: 'smooth' });
  });
  commuteRefreshAllBtn?.addEventListener('click', refreshPinnedImages);

  // Smart 15s Camera Refresh Timer (only active sheet + pinned cams, paused when tab hidden)
  camRefreshTimer = window.setInterval(() => {
    if (!autoRefreshOn || document.hidden) return;
    if (activeCamera) loadCameraImageIntoSheet(activeCamera);
    if (pinnedIds.length > 0) refreshPinnedImages();
  }, CAM_REFRESH_MS);

  // Filter helpers
  function getFilteredCameras() {
    return cameras.filter((cam) => {
      if (!matchesCorridor(cam.corridor, activeCorridor)) return false;
      if (!searchQuery) return true;
      return matchesSearch(`${cam.name} ${cam.town} ${cam.county} ${cam.corridor} ${cam.direction} ${cam.rawRoadway}`, searchQuery);
    });
  }

  function getFilteredEvents() {
    return trafficEvents.filter((ev) => {
      if (!matchesCorridor(ev.corridor, activeCorridor)) return false;
      if (!searchQuery) return true;
      return matchesSearch(`${ev.headline} ${ev.description} ${ev.town} ${ev.county} ${ev.corridor} ${ev.locationDescription}`, searchQuery);
    });
  }

  function updateStatusChrome() {
    if (sourceBadge) {
      sourceBadge.textContent = isLiveTraffic ? 'LIVE CTDOT' : 'CACHED SNAPSHOT';
      sourceBadge.className = `traffic-source-pill ${isLiveTraffic ? 'is-live' : 'is-cached'}`;
    }
    const severeCount = (trafficSummary.closures || 0) + (trafficSummary.incidents || 0);
    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    };
    setText('kpi-severe', severeCount);
    setText('kpi-work', trafficSummary.roadwork || 0);
    setText('kpi-delays', trafficSummary.delays || 0);
    setText('kpi-cams', cameras.length);

    corridorChipsWrap?.querySelectorAll('[data-corridor]').forEach((chip) => {
      chip.classList.toggle('is-active', chip.dataset.corridor === activeCorridor);
    });

    if (resetBtn) {
      resetBtn.hidden = activeCorridor === 'ALL' && !searchQuery;
    }
  }

  function renderTrafficTicker() {
    if (!trafficTickerSlot) return;
    if (!trafficEvents.length) {
      trafficTickerSlot.innerHTML = '<span class="home-traffic-pill">CT HIGHWAYS &middot; ALL CLEAR</span>';
      return;
    }
    const severeCount = (trafficSummary.closures || 0) + (trafficSummary.incidents || 0);
    const pillLabel =
      severeCount > 0
        ? `${severeCount} Active Crash${severeCount === 1 ? '' : 'es'} / Closure${severeCount === 1 ? '' : 's'}`
        : `${trafficEvents.length} Active CT Traffic Alert${trafficEvents.length === 1 ? '' : 's'}`;

    const tickerEvents = trafficEvents.slice(0, 15).map((ev) => ({
      ev,
      milStamp: formatMilitaryDateTime(ev.lastUpdated || ev.startDate),
      cleanText: formatTickerDescription(ev.description || ev.headline)
    }));

    const buildItems = (isClone) =>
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
            <button type="button" class="home-traffic-ticker-item" data-ticker-alert-id="${escapeHtml(ev.id)}"${
              isClone ? ' tabindex="-1"' : ''
            }>
              <span class="ticker-corridor-tag ${sevClass}">${escapeHtml(tagLabel)}</span>
              ${milStamp ? `<span class="ticker-time-tag">${escapeHtml(milStamp)}</span>` : ''}
              <span class="ticker-item-text">${escapeHtml(cleanText)}</span>
              <span class="ticker-sep" aria-hidden="true">&bull;</span>
            </button>
          `;
        })
        .join('');

    const totalChars = tickerEvents.reduce(
      (sum, item) => sum + item.cleanText.length + item.milStamp.length + 14,
      0
    );
    const durationSec = Math.max(24, Math.min(180, Math.round(totalChars * 0.14)));

    trafficTickerSlot.innerHTML = `
      <span class="home-traffic-pill ${severeCount > 0 ? 'is-severe' : ''}">
        <span class="live-dot" aria-hidden="true"></span>
        ${escapeHtml(pillLabel)}
      </span>
      <div class="home-traffic-ticker" role="region" aria-label="Latest Connecticut traffic alerts" style="--ticker-duration:${durationSec}s;">
        <div class="home-traffic-ticker-inner">
          <div class="home-traffic-ticker-track">
            ${buildItems(false)}
          </div>
          <div class="home-traffic-ticker-track" aria-hidden="true">
            ${buildItems(true)}
          </div>
        </div>
      </div>
    `;

    trafficTickerSlot.querySelectorAll('[data-ticker-alert-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ev = trafficEvents.find((e) => e.id === btn.dataset.tickerAlertId);
        if (!ev) return;
        const card = document.getElementById(`alert-card-${ev.id}`);
        if (map && ev.lat !== null && ev.lng !== null) {
          document.getElementById('traffic-map-shell')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          map.flyTo([ev.lat, ev.lng], 13, { duration: 0.45 });
          const marker = eventMarkers.get(ev.id);
          if (marker) window.setTimeout(() => marker.openPopup(), 460);
          highlightPoint(ev.lat, ev.lng, ev.severityRank <= 2 ? '#EF4444' : '#F59E0B');
        } else if (card) {
          card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        if (card) {
          card.classList.add('is-highlighted');
          window.setTimeout(() => card.classList.remove('is-highlighted'), 2400);
        }
      });
    });
  }

  // Render Map Markers
  function renderMapLayers() {
    if (!map || !window.L) return;
    cameraMarkers.clear();
    eventMarkers.clear();
    cameraCluster?.clearLayers();
    layerGroups.severe?.clearLayers();
    layerGroups.roadwork?.clearLayers();
    layerGroups.delays?.clearLayers();

    const filteredCams = getFilteredCameras();
    const filteredEvents = getFilteredEvents();

    if (layerState.cameras && cameraCluster) {
      const camMarkerList = [];
      for (const cam of filteredCams) {
        if (typeof cam.lat !== 'number' || typeof cam.lng !== 'number') continue;
        const icon = window.L.divIcon({
          className: 'ctx-cam-pin-wrap',
          html: `<span class="ctx-cam-pin" title="${escapeHtml(cam.name)}"></span>`,
          iconSize: [14, 14],
          iconAnchor: [7, 7]
        });
        const marker = window.L.marker([cam.lat, cam.lng], { icon });
        marker.on('click', () => openCameraSheet(cam, { panMap: true }));
        cameraMarkers.set(cam.id, marker);
        camMarkerList.push(marker);
      }
      if (typeof cameraCluster.addLayers === 'function') {
        cameraCluster.addLayers(camMarkerList);
      } else {
        camMarkerList.forEach((m) => cameraCluster.addLayer(m));
      }
    }

    let visibleEventPins = 0;
    for (const ev of filteredEvents) {
      if (typeof ev.lat !== 'number' || typeof ev.lng !== 'number') continue;
      const meta = CATEGORY_META[ev.category] || CATEGORY_META.DELAY;
      if (!layerState[meta.layerKey]) continue;

      const pinClass =
        ev.category === 'CLOSURE' || ev.category === 'INCIDENT'
          ? 'ctx-ev-pin is-severe'
          : ev.category === 'ROADWORK'
          ? 'ctx-ev-pin is-work'
          : 'ctx-ev-pin is-delay';

      const icon = window.L.divIcon({
        className: 'ctx-ev-pin-wrap',
        html: `<span class="${pinClass}"></span>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10]
      });

      const nearest = findNearestCameras(ev, cameras, 1)[0];
      const marker = window.L.marker([ev.lat, ev.lng], { icon, zIndexOffset: ev.severityRank <= 2 ? 700 : 500 });
      const popupEl = document.createElement('div');
      popupEl.className = 'ctx-map-popup';
      popupEl.innerHTML = `
        <div class="ctx-popup-badges">
          <span class="sev-badge ${meta.badgeClass}">${escapeHtml(meta.label)}</span>
          <span class="corridor-badge">${escapeHtml(ev.corridor)}</span>
        </div>
        <div class="ctx-popup-title">${escapeHtml(ev.headline)}</div>
        <p class="ctx-popup-desc">${escapeHtml(ev.description || ev.locationDescription || '')}</p>
        <div class="ctx-popup-actions">
          ${nearest ? `<button type="button" class="btn btn-crimson btn-xs" data-popup-cam="${escapeHtml(nearest.cam.id)}">Nearest Cam${nearest.dist !== null ? ` (${nearest.dist.toFixed(1)} mi)` : ''}</button>` : ''}
          <button type="button" class="btn btn-outline btn-xs" data-popup-alert="${escapeHtml(ev.id)}">Jump to Alert</button>
        </div>
      `;
      popupEl.querySelector('[data-popup-cam]')?.addEventListener('click', (e) => {
        const cam = cameras.find((c) => c.id === e.currentTarget.dataset.popupCam);
        if (cam) openCameraSheet(cam);
      });
      popupEl.querySelector('[data-popup-alert]')?.addEventListener('click', () => {
        const card = document.getElementById(`alert-card-${ev.id}`);
        if (card) {
          card.scrollIntoView({ behavior: 'smooth', block: 'center' });
          card.classList.add('is-highlighted');
          window.setTimeout(() => card.classList.remove('is-highlighted'), 2200);
        }
      });

      marker.bindPopup(popupEl, { maxWidth: 280 });
      layerGroups[meta.layerKey]?.addLayer(marker);
      eventMarkers.set(ev.id, marker);
      visibleEventPins += 1;
    }

    if (mapVisibleSummary) {
      const camText = layerState.cameras ? `${filteredCams.length} cams` : 'cams hidden';
      mapVisibleSummary.textContent = `Showing ${visibleEventPins} active alerts · ${camText}`;
    }
  }

  // Render Alerts Feed
  function renderAlertsFeed() {
    if (!alertsGrid) return;
    const filtered = getFilteredEvents();

    if (alertsShowingLabel) {
      alertsShowingLabel.textContent = `Showing ${filtered.length} of ${trafficEvents.length} active alerts`;
    }

    if (filtered.length === 0) {
      alertsGrid.innerHTML = '';
      if (alertsEmpty) alertsEmpty.hidden = false;
      return;
    }
    if (alertsEmpty) alertsEmpty.hidden = true;

    alertsGrid.innerHTML = filtered
      .map((ev) => {
        const meta = CATEGORY_META[ev.category] || CATEGORY_META.DELAY;
        const nearest = findNearestCameras(ev, cameras, 2);
        const metaBits = [
          ev.direction,
          ev.laneDescription,
          ev.estimatedDuration ? `Est: ${ev.estimatedDuration}` : '',
          ev.lastUpdated ? formatMilitaryDateTime(ev.lastUpdated) : ''
        ].filter(Boolean);

        return `
          <article class="alert-card" id="alert-card-${escapeHtml(ev.id)}" data-alert-id="${escapeHtml(ev.id)}">
            <div class="alert-card-top">
              <div class="alert-card-badges">
                <span class="sev-badge ${meta.badgeClass}">${escapeHtml(meta.label)}</span>
                <span class="corridor-badge">${escapeHtml(ev.corridor)}</span>
                <span class="town-badge">${escapeHtml(ev.town)}</span>
              </div>
              <button type="button" class="card-share-btn" data-share-alert="${escapeHtml(ev.id)}" aria-label="Share alert ${escapeHtml(ev.headline)}" title="Share alert">
                ${SHARE_ICON_SVG}
              </button>
            </div>

            <h3 class="alert-card-title">${escapeHtml(ev.headline)}</h3>
            <p class="alert-card-desc">${escapeHtml(ev.description || ev.locationDescription || 'Details available on CTroads.')}</p>

            ${metaBits.length ? `<div class="alert-card-meta">${metaBits.map((b) => `<span>${escapeHtml(b)}</span>`).join('<span>&middot;</span>')}</div>` : ''}

            <div class="alert-card-actions">
              ${
                ev.lat !== null && ev.lng !== null
                  ? `<button type="button" class="btn btn-outline btn-xs" data-locate-alert="${escapeHtml(ev.id)}">Locate on Map</button>`
                  : ''
              }
              ${nearest
                .map(
                  (n) =>
                    `<button type="button" class="btn btn-navy btn-xs" data-open-nearest-cam="${escapeHtml(n.cam.id)}">Cam: ${escapeHtml(n.cam.town)}${
                      n.dist !== null ? ` (${n.dist.toFixed(1)} mi)` : ''
                    }</button>`
                )
                .join('')}
            </div>
          </article>
        `;
      })
      .join('');

    alertsGrid.querySelectorAll('[data-locate-alert]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ev = trafficEvents.find((e) => e.id === btn.dataset.locateAlert);
        if (!ev || !map || ev.lat === null || ev.lng === null) return;
        document.getElementById('traffic-map-shell')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        map.flyTo([ev.lat, ev.lng], 13, { duration: 0.45 });
        const marker = eventMarkers.get(ev.id);
        if (marker) window.setTimeout(() => marker.openPopup(), 460);
        highlightPoint(ev.lat, ev.lng, ev.severityRank <= 2 ? '#EF4444' : '#F59E0B');
      });
    });

    alertsGrid.querySelectorAll('[data-open-nearest-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cam = cameras.find((c) => c.id === btn.dataset.openNearestCam);
        if (cam) {
          document.getElementById('traffic-map-shell')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          openCameraSheet(cam);
        }
      });
    });

    alertsGrid.querySelectorAll('[data-share-alert]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ev = trafficEvents.find((e) => e.id === btn.dataset.shareAlert);
        if (!ev) return;
        const base = String(SITE_CONFIG.siteUrl || 'https://connecticutianx.com').replace(/\/+$/, '');
        openShareSheet({
          badge: `${ev.corridor} ${ev.category}`,
          badgeClass: ev.severityRank <= 2 ? 'cat-crime' : 'cat-traffic',
          town: ev.town || 'Connecticut',
          title: ev.description || ev.headline,
          url: `${base}/traffic.html#alert-${encodeURIComponent(ev.id)}`
        });
      });
    });
  }

  function renderAll({ fitCorridor = false } = {}) {
    updateStatusChrome();
    renderTrafficTicker();
    renderMapLayers();
    renderAlertsFeed();

    if (fitCorridor && map && window.L) {
      if (activeCorridor === 'ALL' && !searchQuery) {
        map.flyTo(CT_CENTER, CT_ZOOM, { duration: 0.4 });
      } else {
        const pts = [
          ...getFilteredCameras().map((c) => [c.lat, c.lng]),
          ...getFilteredEvents()
            .filter((e) => e.lat !== null && e.lng !== null)
            .map((e) => [e.lat, e.lng])
        ].filter(([lat, lng]) => typeof lat === 'number' && typeof lng === 'number');
        if (pts.length > 0) {
          map.flyToBounds(window.L.latLngBounds(pts), { padding: [40, 40], maxZoom: 13, duration: 0.4 });
        }
      }
    }
  }

  function setCorridor(corridor) {
    activeCorridor = corridor || 'ALL';
    const url = new URL(window.location.href);
    if (activeCorridor === 'ALL') url.searchParams.delete('corridor');
    else url.searchParams.set('corridor', activeCorridor);
    history.replaceState(null, '', url.pathname + url.search + url.hash);
    renderAll({ fitCorridor: true });
  }

  // Bind filter controls
  corridorChipsWrap?.querySelectorAll('[data-corridor]').forEach((chip) => {
    chip.addEventListener('click', () => setCorridor(chip.dataset.corridor || 'ALL'));
  });

  document.querySelectorAll('.layer-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.layer;
      if (!key) return;
      layerState[key] = !layerState[key];
      btn.classList.toggle('is-on', layerState[key]);
      btn.setAttribute('aria-pressed', String(layerState[key]));
      renderMapLayers();
    });
  });

  let searchTimer = null;
  searchInput?.addEventListener('input', () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      searchQuery = searchInput.value.trim();
      renderAll({ fitCorridor: Boolean(searchQuery) });
    }, 180);
  });

  resetBtn?.addEventListener('click', () => {
    activeCorridor = 'ALL';
    searchQuery = '';
    if (searchInput) searchInput.value = '';
    setCorridor('ALL');
  });

  mapFitBtn?.addEventListener('click', () => {
    map?.flyTo(CT_CENTER, CT_ZOOM, { duration: 0.4 });
  });

  document.getElementById('traffic-top-cta')?.addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // Load initial data in parallel
  async function loadTrafficOnly() {
    const res = await loadFeedWithFallback(`${apiBase}?type=traffic`, 'data/traffic-fallback.json', 'events');
    trafficEvents = res.data.events || [];
    isLiveTraffic = res.isLive;
    trafficSummary = res.data.summary || {
      total: trafficEvents.length,
      closures: trafficEvents.filter((e) => e.category === 'CLOSURE').length,
      incidents: trafficEvents.filter((e) => e.category === 'INCIDENT').length,
      roadwork: trafficEvents.filter((e) => e.category === 'ROADWORK').length,
      delays: trafficEvents.filter((e) => e.category === 'DELAY').length,
      byCorridor: {}
    };
    if (updatedLabel) {
      const mil = formatMilitaryDateTime(res.data.updatedAt || '');
      updatedLabel.textContent = mil || res.data.updatedDisplay || 'READY';
    }
  }

  async function initialLoad() {
    const [trafficRes, camRes] = await Promise.all([
      loadFeedWithFallback(`${apiBase}?type=traffic`, 'data/traffic-fallback.json', 'events'),
      loadFeedWithFallback(`${apiBase}?type=cameras`, 'data/cameras-fallback.json', 'cameras')
    ]);

    trafficEvents = trafficRes.data.events || [];
    isLiveTraffic = trafficRes.isLive;
    trafficSummary = trafficRes.data.summary || {
      total: trafficEvents.length,
      closures: trafficEvents.filter((e) => e.category === 'CLOSURE').length,
      incidents: trafficEvents.filter((e) => e.category === 'INCIDENT').length,
      roadwork: trafficEvents.filter((e) => e.category === 'ROADWORK').length,
      delays: trafficEvents.filter((e) => e.category === 'DELAY').length,
      byCorridor: {}
    };
    cameras = camRes.data.cameras || [];

    if (updatedLabel) {
      const mil = formatMilitaryDateTime(trafficRes.data.updatedAt || '');
      updatedLabel.textContent = mil || trafficRes.data.updatedDisplay || 'READY';
    }

    renderPinnedCommute();
    renderAll({ fitCorridor: activeCorridor !== 'ALL' });

    // Handle deep links: #cam-123 or #alert-456
    const hash = window.location.hash.replace('#', '').trim();
    if (hash.startsWith('cam-')) {
      const targetId = decodeURIComponent(hash.slice(4));
      const cam = cameras.find((c) => c.id === targetId);
      if (cam) openCameraSheet(cam);
    } else if (hash.startsWith('alert-')) {
      const targetId = decodeURIComponent(hash.slice(6));
      const ev = trafficEvents.find((e) => e.id === targetId);
      if (ev) {
        window.setTimeout(() => {
          const card = document.getElementById(`alert-card-${ev.id}`);
          if (card) {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            card.classList.add('is-highlighted');
            window.setTimeout(() => card.classList.remove('is-highlighted'), 2600);
          }
          if (map && ev.lat !== null && ev.lng !== null) {
            map.flyTo([ev.lat, ev.lng], 13, { duration: 0.45 });
            const marker = eventMarkers.get(ev.id);
            if (marker) window.setTimeout(() => marker.openPopup(), 480);
          }
        }, 250);
      }
    }
  }

  refreshBtn?.addEventListener('click', async () => {
    refreshBtn.disabled = true;
    await loadTrafficOnly();
    renderAll();
    refreshBtn.disabled = false;
  });

  // Silent traffic JSON refresh every 60s
  trafficRefreshTimer = window.setInterval(async () => {
    if (document.hidden) return;
    await loadTrafficOnly();
    renderAll();
  }, TRAFFIC_REFRESH_MS);

  await initialLoad();

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (shareModal?.classList.contains('is-open')) return closeShareSheet();
      if (mobileDrawer?.classList.contains('is-open')) return setDrawerOpen(false);
      if (activeCamera) return closeCameraSheet();
    }
  });

  // Weekly Briefing Netlify form on traffic.html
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
      source: 'traffic-page-newsletter'
    });
    if (!ok) {
      showFeedback(bannerFeedback, 'error', 'Could not subscribe right now. Please try again.');
      return;
    }
    showFeedback(bannerFeedback, 'success', `Subscribed (${email}). Watch your inbox Sunday at 7:00 AM EST.`);
    if (bannerEmail) bannerEmail.value = '';
  });

  window.addEventListener('beforeunload', () => {
    window.clearInterval(camRefreshTimer);
    window.clearInterval(trafficRefreshTimer);
  });
});
