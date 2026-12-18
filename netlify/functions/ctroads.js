'use strict';

// Zero-dependency Netlify Function proxy for Connecticut DOT (CTroads).
// Uses keyless public CTroads JSON endpoints by default.
// Optional CTROADS_API_KEY env var enables official v2 API with automatic fallback.

const CTROADS_BASE = 'https://ctroads.org';
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const CT_BOUNDS = {
  minLat: 40.5,
  maxLat: 42.5,
  minLng: -74.2,
  maxLng: -71.5
};

const ICON_LAYERS = ['Incidents', 'Construction', 'Congestion', 'Closures'];

const PRIMARY_CORRIDORS = ['I-95', 'I-84', 'Route 15', 'I-91', 'Route 8', 'I-395'];

// Complete 169 Connecticut municipalities + key villages mapped to counties
const CT_TOWN_TO_COUNTY = {
  // Fairfield County
  Bridgeport: 'Fairfield County',
  Stamford: 'Fairfield County',
  Norwalk: 'Fairfield County',
  Danbury: 'Fairfield County',
  Fairfield: 'Fairfield County',
  Greenwich: 'Fairfield County',
  Stratford: 'Fairfield County',
  Shelton: 'Fairfield County',
  Trumbull: 'Fairfield County',
  Westport: 'Fairfield County',
  Monroe: 'Fairfield County',
  Newtown: 'Fairfield County',
  'Sandy Hook': 'Fairfield County',
  Bethel: 'Fairfield County',
  Brookfield: 'Fairfield County',
  Ridgefield: 'Fairfield County',
  Darien: 'Fairfield County',
  'New Canaan': 'Fairfield County',
  Wilton: 'Fairfield County',
  Easton: 'Fairfield County',
  Redding: 'Fairfield County',
  Weston: 'Fairfield County',
  'New Fairfield': 'Fairfield County',
  Sherman: 'Fairfield County',
  'Cos Cob': 'Fairfield County',
  Southport: 'Fairfield County',
  Byram: 'Fairfield County',
  // New Haven County
  'New Haven': 'New Haven County',
  Waterbury: 'New Haven County',
  Meriden: 'New Haven County',
  Milford: 'New Haven County',
  'West Haven': 'New Haven County',
  Hamden: 'New Haven County',
  Wallingford: 'New Haven County',
  Yalesville: 'New Haven County',
  Naugatuck: 'New Haven County',
  Cheshire: 'New Haven County',
  Branford: 'New Haven County',
  'East Haven': 'New Haven County',
  'North Haven': 'New Haven County',
  'North Branford': 'New Haven County',
  Northford: 'New Haven County',
  Ansonia: 'New Haven County',
  Derby: 'New Haven County',
  Seymour: 'New Haven County',
  Southbury: 'New Haven County',
  Prospect: 'New Haven County',
  Wolcott: 'New Haven County',
  Guilford: 'New Haven County',
  Madison: 'New Haven County',
  Orange: 'New Haven County',
  Oxford: 'New Haven County',
  'Beacon Falls': 'New Haven County',
  Bethany: 'New Haven County',
  Middlebury: 'New Haven County',
  Woodbridge: 'New Haven County',
  Quinnipiac: 'New Haven County',
  // Hartford County
  Hartford: 'Hartford County',
  'New Britain': 'Hartford County',
  'West Hartford': 'Hartford County',
  Bristol: 'Hartford County',
  Manchester: 'Hartford County',
  'East Hartford': 'Hartford County',
  Enfield: 'Hartford County',
  Southington: 'Hartford County',
  Plantsville: 'Hartford County',
  Glastonbury: 'Hartford County',
  Newington: 'Hartford County',
  Wethersfield: 'Hartford County',
  Windsor: 'Hartford County',
  'South Windsor': 'Hartford County',
  Farmington: 'Hartford County',
  Unionville: 'Hartford County',
  Simsbury: 'Hartford County',
  Tariffville: 'Hartford County',
  Avon: 'Hartford County',
  Plainville: 'Hartford County',
  Berlin: 'Hartford County',
  Kensington: 'Hartford County',
  'Rocky Hill': 'Hartford County',
  Bloomfield: 'Hartford County',
  Suffield: 'Hartford County',
  Canton: 'Hartford County',
  Collinsville: 'Hartford County',
  Granby: 'Hartford County',
  'East Windsor': 'Hartford County',
  'Broad Brook': 'Hartford County',
  'Windsor Locks': 'Hartford County',
  Marlborough: 'Hartford County',
  Burlington: 'Hartford County',
  'East Granby': 'Hartford County',
  Hartland: 'Hartford County',
  // Middlesex County
  Middletown: 'Middlesex County',
  Cromwell: 'Middlesex County',
  'Old Saybrook': 'Middlesex County',
  Clinton: 'Middlesex County',
  'East Hampton': 'Middlesex County',
  Portland: 'Middlesex County',
  Durham: 'Middlesex County',
  Haddam: 'Middlesex County',
  'East Haddam': 'Middlesex County',
  Moodus: 'Middlesex County',
  Essex: 'Middlesex County',
  Ivoryton: 'Middlesex County',
  Westbrook: 'Middlesex County',
  Middlefield: 'Middlesex County',
  Killingworth: 'Middlesex County',
  Chester: 'Middlesex County',
  'Deep River': 'Middlesex County',
  // Litchfield County
  Torrington: 'Litchfield County',
  'New Milford': 'Litchfield County',
  Watertown: 'Litchfield County',
  Oakville: 'Litchfield County',
  Winchester: 'Litchfield County',
  Winsted: 'Litchfield County',
  Litchfield: 'Litchfield County',
  Plymouth: 'Litchfield County',
  Thomaston: 'Litchfield County',
  Terryville: 'Litchfield County',
  'New Hartford': 'Litchfield County',
  Harwinton: 'Litchfield County',
  Woodbury: 'Litchfield County',
  Bantam: 'Litchfield County',
  Barkhamsted: 'Litchfield County',
  Riverton: 'Litchfield County',
  Bethlehem: 'Litchfield County',
  Bridgewater: 'Litchfield County',
  Canaan: 'Litchfield County',
  'Falls Village': 'Litchfield County',
  'North Canaan': 'Litchfield County',
  Colebrook: 'Litchfield County',
  Cornwall: 'Litchfield County',
  Goshen: 'Litchfield County',
  Morris: 'Litchfield County',
  Norfolk: 'Litchfield County',
  Roxbury: 'Litchfield County',
  Salisbury: 'Litchfield County',
  Lakeville: 'Litchfield County',
  Sharon: 'Litchfield County',
  Warren: 'Litchfield County',
  Washington: 'Litchfield County',
  // New London County
  'New London': 'New London County',
  Norwich: 'New London County',
  Taftville: 'New London County',
  Groton: 'New London County',
  Stonington: 'New London County',
  Pawcatuck: 'New London County',
  Mystic: 'New London County',
  Waterford: 'New London County',
  'East Lyme': 'New London County',
  Niantic: 'New London County',
  Montville: 'New London County',
  Uncasville: 'New London County',
  Colchester: 'New London County',
  Ledyard: 'New London County',
  Griswold: 'New London County',
  'Jewett City': 'New London County',
  'Old Lyme': 'New London County',
  Preston: 'New London County',
  Salem: 'New London County',
  Lebanon: 'New London County',
  Bozrah: 'New London County',
  Franklin: 'New London County',
  Lisbon: 'New London County',
  Lyme: 'New London County',
  'North Stonington': 'New London County',
  Sprague: 'New London County',
  Baltic: 'New London County',
  Voluntown: 'New London County',
  // Tolland County
  Vernon: 'Tolland County',
  Rockville: 'Tolland County',
  Mansfield: 'Tolland County',
  Storrs: 'Tolland County',
  Tolland: 'Tolland County',
  Ellington: 'Tolland County',
  Coventry: 'Tolland County',
  Stafford: 'Tolland County',
  'Stafford Springs': 'Tolland County',
  Somers: 'Tolland County',
  Hebron: 'Tolland County',
  Bolton: 'Tolland County',
  Willington: 'Tolland County',
  Columbia: 'Tolland County',
  Andover: 'Tolland County',
  Union: 'Tolland County',
  // Windham County
  Willimantic: 'Windham County',
  Windham: 'Windham County',
  Killingly: 'Windham County',
  Danielson: 'Windham County',
  Plainfield: 'Windham County',
  Moosup: 'Windham County',
  Wauregan: 'Windham County',
  Putnam: 'Windham County',
  Thompson: 'Windham County',
  Quinebaug: 'Windham County',
  Brooklyn: 'Windham County',
  Canterbury: 'Windham County',
  Pomfret: 'Windham County',
  Woodstock: 'Windham County',
  Ashford: 'Windham County',
  Sterling: 'Windham County',
  Chaplin: 'Windham County',
  Eastford: 'Windham County',
  Hampton: 'Windham County',
  Scotland: 'Windham County'
};

const SORTED_TOWNS = Object.keys(CT_TOWN_TO_COUNTY).sort((a, b) => b.length - a.length);
const TOWN_LOWER_MAP = {};
for (const town of SORTED_TOWNS) {
  TOWN_LOWER_MAP[town.toLowerCase()] = town;
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function formatEasternDisplay(date) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZoneName: 'short'
    }).formatToParts(date);
    const get = (t) => (parts.find((p) => p.type === t) || {}).value || '';
    return `${get('month')} ${get('day')} · ${get('hour')}:${get('minute')} ${get('dayPeriod')} ${get('timeZoneName')}`.toUpperCase();
  } catch {
    return date.toUTCString();
  }
}

function isValidCtCoord(lat, lng) {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= CT_BOUNDS.minLat &&
    lat <= CT_BOUNDS.maxLat &&
    lng >= CT_BOUNDS.minLng &&
    lng <= CT_BOUNDS.maxLng
  );
}

function parseWktPoint(wkt) {
  if (!wkt || typeof wkt !== 'string') return null;
  const match = wkt.match(/POINT\s*\(\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\)/i);
  if (!match) return null;
  // WKT order is POINT (lng lat)
  const lng = Number(match[1]);
  const lat = Number(match[2]);
  if (!isValidCtCoord(lat, lng)) return null;
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

function normalizeCorridor(rawRoadway, fallbackText) {
  const haystack = `${rawRoadway || ''} ${fallbackText || ''}`.toUpperCase();
  const patterns = [
    { name: 'I-95', re: /\bI[\s-]?95\b/ },
    { name: 'I-84', re: /\bI[\s-]?84\b/ },
    { name: 'I-91', re: /\bI[\s-]?91\b/ },
    { name: 'I-395', re: /\bI[\s-]?395\b/ },
    { name: 'I-691', re: /\bI[\s-]?691\b/ },
    { name: 'I-291', re: /\bI[\s-]?291\b/ },
    { name: 'Route 15', re: /\b(?:RT|RTE|ROUTE)[\s-]?15\b|\bMERRITT\b|\bWILBUR\s+CROSS\b/ },
    { name: 'Route 8', re: /\b(?:RT|RTE|ROUTE)[\s-]?8\b/ },
    { name: 'Route 2', re: /\b(?:RT|RTE|ROUTE)[\s-]?2\b/ },
    { name: 'Route 9', re: /\b(?:RT|RTE|ROUTE)[\s-]?9\b/ },
    { name: 'Route 25', re: /\b(?:RT|RTE|ROUTE)[\s-]?25\b/ }
  ];
  // Check rawRoadway first so descriptions mentioning intersecting exits don't hijack the corridor
  const primary = String(rawRoadway || '').toUpperCase();
  if (primary) {
    for (const p of patterns) {
      if (p.re.test(primary)) return p.name;
    }
  }
  for (const p of patterns) {
    if (p.re.test(haystack)) return p.name;
  }
  return 'Other';
}

function inferTownAndCounty(rawCity, locationText, descriptionText) {
  const cityClean = String(rawCity || '').trim();
  if (cityClean) {
    const matched = TOWN_LOWER_MAP[cityClean.toLowerCase()];
    if (matched) {
      return { town: matched, county: CT_TOWN_TO_COUNTY[matched] };
    }
  }

  // CTroads descriptions often start with "COLCHESTER - Road Work on ..."
  const desc = String(descriptionText || '');
  const prefixMatch = desc.match(/^([A-Z][A-Z\s.'-]{2,28})\s*[-–—]\s+/);
  if (prefixMatch) {
    const cand = prefixMatch[1].trim().toLowerCase();
    const matched = TOWN_LOWER_MAP[cand];
    if (matched) {
      return { town: matched, county: CT_TOWN_TO_COUNTY[matched] };
    }
  }

  const combined = `${locationText || ''} ${desc}`;
  for (const town of SORTED_TOWNS) {
    const re = new RegExp(`\\b${escapeRegex(town)}\\b`, 'i');
    if (re.test(combined)) {
      return { town, county: CT_TOWN_TO_COUNTY[town] };
    }
  }

  return { town: cityClean || 'Connecticut', county: 'Statewide / Highway' };
}

function classifyTrafficEvent(row) {
  const layer = String(row.layerName || '').trim();
  const type = String(row.type || '').trim();
  const subType = String(row.eventSubType || '').trim();
  const desc = String(row.description || '').trim();
  const rawSeverity = String(row.severity || '').toLowerCase();
  const combined = `${type} ${subType} ${desc}`;

  if (
    row.isFullClosure === true ||
    layer.toLowerCase() === 'closures' ||
    /closure|road\s+closed|highway\s+closed|all\s+lanes\s+closed/i.test(`${type} ${subType} ${desc}`)
  ) {
    return { category: 'CLOSURE', severity: 'critical', severityRank: 1 };
  }

  if (
    layer.toLowerCase() === 'incidents' ||
    /accident|crash|collision|incident|disabled|vehicle\s+fire|fire|spill|hazard|police\s+activity|debris|wrong[- ]way|rollover|multi[- ]vehicle/i.test(
      `${type} ${desc}`
    )
  ) {
    const isCritical =
      row.majorEvent === true ||
      rawSeverity === 'major' ||
      rawSeverity === 'high' ||
      rawSeverity === 'critical' ||
      /closed|blocked|overturned|rollover|fatal|serious|multi[- ]vehicle|fire|spill/i.test(desc);
    return {
      category: 'INCIDENT',
      severity: isCritical ? 'critical' : 'major',
      severityRank: isCritical ? 1 : 2
    };
  }

  if (
    layer.toLowerCase() === 'construction' ||
    /roadwork|road\s+work|construction|maintenance|milling|paving|bridge\s+work/i.test(combined)
  ) {
    return { category: 'ROADWORK', severity: 'moderate', severityRank: 3 };
  }

  return { category: 'DELAY', severity: 'minor', severityRank: 4 };
}

function buildQueryUrl(endpointPath, start, length) {
  const query = JSON.stringify({
    columns: [
      { data: null, name: '' },
      { name: 'roadway', s: true }
    ],
    order: [{ column: 1, dir: 'asc' }],
    start,
    length,
    search: { value: '' }
  });
  return `${CTROADS_BASE}${endpointPath}?query=${encodeURIComponent(query)}&lang=en-US`;
}

async function fetchJson(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json, text/plain, */*',
        'X-Requested-With': 'XMLHttpRequest'
      },
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchPaginatedList(endpointPath, maxPages = 5) {
  const pageSize = 100;
  const first = await fetchJson(buildQueryUrl(endpointPath, 0, pageSize));
  const total = Number(first.recordsTotal || 0);
  const rows = Array.isArray(first.data) ? [...first.data] : [];

  if (total > rows.length) {
    const remainingStarts = [];
    for (let start = pageSize; start < total && remainingStarts.length < maxPages - 1; start += pageSize) {
      remainingStarts.push(start);
    }
    if (remainingStarts.length > 0) {
      const results = await Promise.all(
        remainingStarts.map((s) => fetchJson(buildQueryUrl(endpointPath, s, pageSize)).catch(() => null))
      );
      for (const page of results) {
        if (page && Array.isArray(page.data)) {
          rows.push(...page.data);
        }
      }
    }
  }
  return rows;
}

async function fetchEventCoordsMap() {
  const coordsMap = new Map();
  const results = await Promise.all(
    ICON_LAYERS.map((layer) =>
      fetchJson(`${CTROADS_BASE}/map/mapIcons/${layer}`, 8000)
        .then((data) => ({ layer, data }))
        .catch(() => ({ layer, data: null }))
    )
  );
  for (const { data } of results) {
    const items = data && Array.isArray(data.item2) ? data.item2 : [];
    for (const item of items) {
      const id = String(item.itemId || '').trim();
      const loc = item.location;
      if (!id || !Array.isArray(loc) || loc.length < 2) continue;
      // mapIcons order is [lat, lng]
      const lat = Number(loc[0]);
      const lng = Number(loc[1]);
      if (isValidCtCoord(lat, lng)) {
        coordsMap.set(id, { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
      }
    }
  }
  return coordsMap;
}

function buildTrafficSummary(events) {
  const byCorridor = {};
  for (const c of PRIMARY_CORRIDORS) {
    byCorridor[c] = { total: 0, severe: 0 };
  }

  let closures = 0;
  let incidents = 0;
  let roadwork = 0;
  let delays = 0;

  for (const ev of events) {
    if (ev.category === 'CLOSURE') closures += 1;
    else if (ev.category === 'INCIDENT') incidents += 1;
    else if (ev.category === 'ROADWORK') roadwork += 1;
    else delays += 1;

    if (!byCorridor[ev.corridor]) {
      byCorridor[ev.corridor] = { total: 0, severe: 0 };
    }
    byCorridor[ev.corridor].total += 1;
    if (ev.severityRank <= 2) {
      byCorridor[ev.corridor].severe += 1;
    }
  }

  return {
    total: events.length,
    closures,
    incidents,
    roadwork,
    delays,
    byCorridor
  };
}

function normalizeTrafficRow(row, coordsMap) {
  const id = String(row.id || row.DT_RowId || '').trim();
  const rawRoadway = String(row.roadwayName || row.roadway || '').trim();
  const description = String(row.description || '').trim();
  const locationDescription = String(row.locationDescription || '').trim();
  const direction = String(row.direction || '').trim();
  const corridor = normalizeCorridor(rawRoadway, `${locationDescription} ${description}`);
  const { town, county } = inferTownAndCounty('', locationDescription, description);
  const { category, severity, severityRank } = classifyTrafficEvent(row);

  let coords = coordsMap.get(id) || null;
  if (!coords && typeof row.latitude === 'number' && typeof row.longitude === 'number') {
    if (isValidCtCoord(row.latitude, row.longitude)) {
      coords = { lat: Number(row.latitude.toFixed(6)), lng: Number(row.longitude.toFixed(6)) };
    }
  }

  const labelType = String(row.type || row.layerName || category).trim();
  const headlineParts = [
    town !== 'Connecticut' ? town : '',
    rawRoadway || (corridor !== 'Other' ? corridor : ''),
    direction
  ].filter(Boolean);
  const headline = headlineParts.length
    ? `${labelType}: ${headlineParts.join(' ')}`
    : `${labelType} Alert`;

  return {
    id,
    category,
    severity,
    severityRank,
    type: labelType,
    layerName: String(row.layerName || '').trim(),
    subType: String(row.eventSubType || '').trim(),
    corridor,
    rawRoadway,
    direction,
    town,
    county,
    headline,
    description,
    locationDescription,
    laneDescription: String(row.laneDescription || '').trim(),
    detourDescription: String(row.detourDescription || '').trim(),
    isFullClosure: Boolean(row.isFullClosure),
    estimatedDuration: String(row.estimatedDuration || '').trim(),
    startDate: String(row.startDate || '').trim(),
    lastUpdated: String(row.lastUpdated || row.startDate || '').trim(),
    lat: coords ? coords.lat : null,
    lng: coords ? coords.lng : null,
    source: String(row.source || 'ConnDOT').trim(),
    ctroadsUrl: `${CTROADS_BASE}/list/events/traffic`
  };
}

function normalizeCameraRow(row) {
  const id = String(row.id || row.DT_RowId || '').trim();
  const img = Array.isArray(row.images) && row.images.length > 0 ? row.images[0] : {};
  const rawRoadway = String(row.roadway || '').trim();
  const location = String(row.location || '').trim();
  const direction = String(row.direction || '').trim();
  const wkt = row.latLng && row.latLng.geography ? row.latLng.geography.wellKnownText : '';
  let coords = parseWktPoint(wkt);
  if (!coords && typeof row.latitude === 'number' && typeof row.longitude === 'number') {
    if (isValidCtCoord(row.latitude, row.longitude)) {
      coords = { lat: Number(row.latitude.toFixed(6)), lng: Number(row.longitude.toFixed(6)) };
    }
  }
  const corridor = normalizeCorridor(rawRoadway, location);
  const { town, county } = inferTownAndCounty(row.city || '', location, rawRoadway);

  const imagePath = String(img.imageUrl || `/map/Cctv/${id}`).trim();
  const imageUrl = imagePath.startsWith('http') ? imagePath : `${CTROADS_BASE}${imagePath}`;

  // Clean up display name without redundant prefix noise
  const displayName = location || `${corridor} ${direction} ${town}`.trim();

  return {
    id,
    corridor,
    rawRoadway,
    direction,
    name: displayName,
    viewDescription: String(img.description || '').trim(),
    town,
    county,
    lat: coords ? coords.lat : null,
    lng: coords ? coords.lng : null,
    sortOrder: Number(row.sortOrder || 0),
    imageUrl,
    refreshRateMs: Number(img.refreshRateMs || 15000),
    disabled: Boolean(img.disabled || img.blocked),
    source: String(row.source || 'ConnDOT').trim(),
    ctroadsUrl: `${CTROADS_BASE}/cctv`
  };
}

async function fetchTrafficPublic() {
  const [rawRows, coordsMap] = await Promise.all([
    fetchPaginatedList('/List/GetData/Traffic', 5),
    fetchEventCoordsMap()
  ]);

  const seen = new Set();
  const events = [];
  for (const row of rawRows) {
    const normalized = normalizeTrafficRow(row, coordsMap);
    if (!normalized.id || seen.has(normalized.id)) continue;
    seen.add(normalized.id);
    events.push(normalized);
  }

  events.sort((a, b) => {
    if (a.severityRank !== b.severityRank) return a.severityRank - b.severityRank;
    return a.corridor.localeCompare(b.corridor) || a.town.localeCompare(b.town);
  });

  return events;
}

async function fetchCamerasPublic() {
  const rawRows = await fetchPaginatedList('/List/GetData/Cameras', 6);
  const seen = new Set();
  const cameras = [];

  for (const row of rawRows) {
    const cam = normalizeCameraRow(row);
    if (!cam.id || seen.has(cam.id) || cam.lat === null || cam.lng === null) continue;
    seen.add(cam.id);
    cameras.push(cam);
  }

  cameras.sort((a, b) => {
    if (a.corridor !== b.corridor) return a.corridor.localeCompare(b.corridor);
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.name.localeCompare(b.name);
  });

  return cameras;
}

async function fetchTrafficWithOptionalKey(apiKey) {
  if (apiKey) {
    try {
      const data = await fetchJson(
        `${CTROADS_BASE}/api/v2/get/event?key=${encodeURIComponent(apiKey)}&format=json`,
        8000
      );
      if (Array.isArray(data)) {
        const events = data.map((row) =>
          normalizeTrafficRow(
            {
              id: row.ID || row.id,
              type: row.EventType || row.type,
              eventSubType: row.EventSubType || row.eventSubType,
              roadwayName: row.RoadwayName || row.roadwayName,
              direction: row.DirectionOfTravel || row.direction,
              description: row.Description || row.description,
              locationDescription: row.Location || row.locationDescription,
              laneDescription: row.LanesAffected || row.laneDescription,
              isFullClosure: row.IsFullClosure || row.isFullClosure,
              startDate: row.StartDate || row.startDate,
              lastUpdated: row.LastUpdated || row.lastUpdated,
              latitude: Number(row.Latitude),
              longitude: Number(row.Longitude),
              source: row.Organization || 'ConnDOT'
            },
            new Map()
          )
        );
        events.sort((a, b) => a.severityRank - b.severityRank || a.corridor.localeCompare(b.corridor));
        return { events, dataSource: 'ctroads-v2-api' };
      }
    } catch {
      // Fall back to keyless public endpoint below
    }
  }
  const events = await fetchTrafficPublic();
  return { events, dataSource: 'ctroads-live' };
}

async function fetchCamerasWithOptionalKey(apiKey) {
  if (apiKey) {
    try {
      const data = await fetchJson(
        `${CTROADS_BASE}/api/v2/get/cameras?key=${encodeURIComponent(apiKey)}&format=json`,
        8000
      );
      if (Array.isArray(data)) {
        const cameras = [];
        for (const row of data) {
          const views = Array.isArray(row.Views) ? row.Views : [];
          const firstView = views[0] || {};
          const cam = normalizeCameraRow({
            id: row.Id || row.ID || row.id,
            roadway: row.RoadwayName || row.roadway,
            direction: row.DirectionOfTravel || row.direction,
            location: row.Name || row.Location || row.location,
            latitude: Number(row.Latitude),
            longitude: Number(row.Longitude),
            source: row.Source || 'ConnDOT',
            images: [
              {
                imageUrl: firstView.Url || `/map/Cctv/${row.Id || row.ID || row.id}`,
                description: firstView.Description || '',
                disabled: firstView.Status === 'Disabled'
              }
            ]
          });
          if (cam.id && cam.lat !== null && cam.lng !== null) cameras.push(cam);
        }
        if (cameras.length > 0) {
          cameras.sort((a, b) => a.corridor.localeCompare(b.corridor) || a.name.localeCompare(b.name));
          return { cameras, dataSource: 'ctroads-v2-api' };
        }
      }
    } catch {
      // Fall back to keyless public endpoint below
    }
  }
  const cameras = await fetchCamerasPublic();
  return { cameras, dataSource: 'ctroads-live' };
}

exports.handler = async (event) => {
  const params = (event && event.queryStringParameters) || {};
  const rawType = String(params.type || 'all').toLowerCase();
  const type = rawType === 'traffic' || rawType === 'cameras' ? rawType : 'all';
  const apiKey = String(process.env.CTROADS_API_KEY || '').trim();
  const now = new Date();

  const headers =
    type === 'cameras'
      ? {
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
          'Netlify-CDN-Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400'
        }
      : {
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=30, stale-while-revalidate=60',
          'Netlify-CDN-Cache-Control': 'public, s-maxage=60, stale-while-revalidate=180'
        };

  try {
    const payload = {
      updatedAt: now.toISOString(),
      updatedDisplay: formatEasternDisplay(now),
      source: 'ctroads-live'
    };

    if (type === 'traffic' || type === 'all') {
      const { events, dataSource } = await fetchTrafficWithOptionalKey(apiKey);
      payload.source = dataSource;
      payload.summary = buildTrafficSummary(events);
      payload.events = events;
    }

    if (type === 'cameras' || type === 'all') {
      const { cameras, dataSource } = await fetchCamerasWithOptionalKey(apiKey);
      if (type === 'cameras') payload.source = dataSource;
      payload.cameraCount = cameras.length;
      payload.cameras = cameras;
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify(payload)
    };
  } catch (err) {
    return {
      statusCode: 502,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store'
      },
      body: JSON.stringify({
        error: 'Unable to fetch live CTroads feed',
        message: err && err.message ? err.message : 'Upstream error'
      })
    };
  }
};
