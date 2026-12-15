import { validateSafeExternalUrl } from './ssrfGuard.ts';
import { recordServerLog } from './activityLog.ts';

export interface TvAvailabilityResult {
  url: string;
  reachable: boolean;
  statusCode: number | null;
  latencyMs: number;
  embeddable: boolean;
  contentType: string;
  checkStatus: 'live' | 'portal_only' | 'offline';
  note: string;
  checkedAt: string;
}

const offlineStreamCache = new Map<string, number>();
const OFFLINE_CACHE_TTL_MS = 30 * 60 * 1000;

export function markStreamOffline(rawUrl: string): void {
  if (!rawUrl) return;
  offlineStreamCache.set(rawUrl, Date.now());
}

function isStreamMarkedOffline(rawUrl: string): boolean {
  const markedAt = offlineStreamCache.get(rawUrl);
  if (!markedAt) return false;
  if (Date.now() - markedAt > OFFLINE_CACHE_TTL_MS) {
    offlineStreamCache.delete(rawUrl);
    return false;
  }
  return true;
}

export async function checkChannelAvailability(rawUrl: string): Promise<TvAvailabilityResult> {
  const checkedAt = new Date().toISOString();
  const started = Date.now();
  try {
    const safeUrl = await validateSafeExternalUrl(rawUrl);
    const res = await fetch(safeUrl.toString(), {
      method: 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(7000),
    });
    const latencyMs = Date.now() - started;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const xfo = (res.headers.get('x-frame-options') || '').toLowerCase();
    const csp = (res.headers.get('content-security-policy') || '').toLowerCase();

    const blocksIframe =
      xfo.includes('deny') ||
      xfo.includes('sameorigin') ||
      (csp.includes('frame-ancestors') && !csp.includes('frame-ancestors *'));

    const reachable = res.ok || res.status === 405;
    if (!reachable) {
      markStreamOffline(safeUrl.toString());
    }
    const isDirectVideo =
      reachable &&
      (ct.startsWith('video/') ||
        ct.includes('mpegurl') ||
        safeUrl.pathname.endsWith('.mp4') ||
        safeUrl.pathname.endsWith('.webm') ||
        safeUrl.pathname.endsWith('.m3u8'));

    const embeddable = isDirectVideo || !blocksIframe;
    const checkStatus: TvAvailabilityResult['checkStatus'] = !reachable
      ? 'offline'
      : embeddable
        ? 'live'
        : 'portal_only';

    return {
      url: safeUrl.toString(),
      reachable,
      statusCode: res.status,
      latencyMs,
      embeddable,
      contentType: ct || 'unknown',
      checkStatus,
      note: !reachable
        ? `Remote host returned HTTP ${res.status}.`
        : isDirectVideo
          ? 'Direct playable stream verified.'
          : blocksIframe
            ? 'Broadcaster reachable; X-Frame/CSP restricts iframe embedding so official portal launch is used.'
            : 'Stream/embed endpoint reachable.',
      checkedAt,
    };
  } catch (err) {
    const latencyMs = Date.now() - started;
    const message = err instanceof Error ? err.message : 'Unable to reach channel URL.';
    markStreamOffline(rawUrl);
    recordServerLog('warn', 'tv-availability', `${rawUrl}: ${message}`);
    return {
      url: rawUrl,
      reachable: false,
      statusCode: null,
      latencyMs,
      embeddable: false,
      contentType: 'unknown',
      checkStatus: 'offline',
      note: message,
      checkedAt,
    };
  }
}

export type GlobalFtaScope =
  | 'all'
  | 'kenya'
  | 'uganda'
  | 'tanzania'
  | 'south_africa'
  | 'nigeria'
  | 'korea'
  | 'africa'
  | 'europe'
  | 'americas'
  | 'asia'
  | 'middle_east'
  | 'news'
  | 'sports'
  | 'movies'
  | 'music'
  | 'kids'
  | 'documentary';

export interface GlobalFtaChannel {
  id: string;
  title: string;
  category: string;
  country: string;
  region: string;
  streamUrl: string;
  logoUrl?: string;
}

const SCOPE_PLAYLISTS: Record<GlobalFtaScope, { url: string; region: string; defaultCategory: string }> = {
  all: {
    url: 'https://iptv-org.github.io/iptv/index.m3u',
    region: 'international',
    defaultCategory: 'entertainment',
  },
  kenya: {
    url: 'https://iptv-org.github.io/iptv/countries/ke.m3u',
    region: 'kenya',
    defaultCategory: 'news',
  },
  uganda: {
    url: 'https://iptv-org.github.io/iptv/countries/ug.m3u',
    region: 'east_africa',
    defaultCategory: 'entertainment',
  },
  tanzania: {
    url: 'https://iptv-org.github.io/iptv/countries/tz.m3u',
    region: 'east_africa',
    defaultCategory: 'entertainment',
  },
  south_africa: {
    url: 'https://iptv-org.github.io/iptv/countries/za.m3u',
    region: 'africa',
    defaultCategory: 'news',
  },
  nigeria: {
    url: 'https://iptv-org.github.io/iptv/countries/ng.m3u',
    region: 'africa',
    defaultCategory: 'entertainment',
  },
  korea: {
    url: 'https://iptv-org.github.io/iptv/countries/kr.m3u',
    region: 'asia',
    defaultCategory: 'entertainment',
  },
  africa: {
    url: 'https://iptv-org.github.io/iptv/regions/afr.m3u',
    region: 'africa',
    defaultCategory: 'entertainment',
  },
  europe: {
    url: 'https://iptv-org.github.io/iptv/regions/eur.m3u',
    region: 'europe',
    defaultCategory: 'news',
  },
  americas: {
    url: 'https://iptv-org.github.io/iptv/regions/amer.m3u',
    region: 'north_america',
    defaultCategory: 'entertainment',
  },
  asia: {
    url: 'https://iptv-org.github.io/iptv/regions/asia.m3u',
    region: 'asia',
    defaultCategory: 'entertainment',
  },
  middle_east: {
    url: 'https://iptv-org.github.io/iptv/regions/arab.m3u',
    region: 'middle_east',
    defaultCategory: 'news',
  },
  news: {
    url: 'https://iptv-org.github.io/iptv/categories/news.m3u',
    region: 'international',
    defaultCategory: 'news',
  },
  sports: {
    url: 'https://iptv-org.github.io/iptv/categories/sports.m3u',
    region: 'international',
    defaultCategory: 'sports',
  },
  movies: {
    url: 'https://iptv-org.github.io/iptv/categories/movies.m3u',
    region: 'international',
    defaultCategory: 'movies',
  },
  music: {
    url: 'https://iptv-org.github.io/iptv/categories/music.m3u',
    region: 'international',
    defaultCategory: 'music',
  },
  kids: {
    url: 'https://iptv-org.github.io/iptv/categories/kids.m3u',
    region: 'international',
    defaultCategory: 'kids',
  },
  documentary: {
    url: 'https://iptv-org.github.io/iptv/categories/documentary.m3u',
    region: 'international',
    defaultCategory: 'documentary',
  },
};

const ftaCache = new Map<string, { fetchedAt: number; items: GlobalFtaChannel[] }>();
const CACHE_TTL_MS = 15 * 60 * 1000;

let regionDisplay: Intl.DisplayNames | null = null;
try {
  regionDisplay = new Intl.DisplayNames(['en'], { type: 'region' });
} catch {
  regionDisplay = null;
}

function resolveCountryFromTvgId(tvgId: string): string | undefined {
  const m = tvgId.match(/\.([a-z]{2})(?:@|$)/i);
  if (!m) return undefined;
  const code = m[1].toUpperCase();
  if (code === 'UK') return 'United Kingdom';
  try {
    return regionDisplay?.of(code) || code;
  } catch {
    return code;
  }
}

function mapGroupToCategory(rawGroup: string, fallback: string): string {
  const g = rawGroup.toLowerCase();
  if (g.includes('news')) return 'news';
  if (g.includes('sport')) return 'sports';
  if (g.includes('movie') || g.includes('cinema') || g.includes('film')) return 'movies';
  if (g.includes('music')) return 'music';
  if (g.includes('kid') || g.includes('family') || g.includes('animation')) return 'kids';
  if (g.includes('doc')) return 'documentary';
  if (g.includes('edu') || g.includes('science')) return 'education';
  if (g.includes('relig')) return 'religious';
  if (g.includes('business')) return 'business';
  if (g.includes('weather')) return 'weather';
  if (g.includes('lifestyle') || g.includes('travel') || g.includes('culture')) return 'lifestyle';
  return fallback;
}

function parseM3uPlaylist(
  body: string,
  defaultRegion: string,
  defaultCategory: string,
): GlobalFtaChannel[] {
  const lines = body.split(/\r?\n/);
  const items: GlobalFtaChannel[] = [];
  const seenUrls = new Set<string>();

  let pendingMeta: { title: string; group: string; logo?: string; country?: string } | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF:')) {
      const commaIdx = line.lastIndexOf(',');
      const rawTitle = (commaIdx >= 0 ? line.slice(commaIdx + 1) : 'Live FTA Channel').trim();
      if (/\[Geo-blocked\]|\[Not 24\/7\]/i.test(rawTitle)) {
        pendingMeta = null;
        continue;
      }
      const cleanTitle = rawTitle.replace(/\s*\(\d+p\)\s*/gi, ' ').replace(/\s+/g, ' ').trim();
      const groupMatch = line.match(/group-title="([^"]*)"/i);
      const logoMatch = line.match(/tvg-logo="([^"]*)"/i);
      const countryMatch = line.match(/tvg-country="([^"]*)"/i);
      const idMatch = line.match(/tvg-id="([^"]*)"/i);

      pendingMeta = {
        title: cleanTitle || 'Global FTA Channel',
        group: groupMatch?.[1] || '',
        logo: logoMatch?.[1] && /^https:\/\//i.test(logoMatch[1]) ? logoMatch[1] : undefined,
        country:
          countryMatch?.[1] ||
          (idMatch?.[1] ? resolveCountryFromTvgId(idMatch[1]) : undefined),
      };
      continue;
    }

    if (line.startsWith('#')) {
      continue;
    }

    if (pendingMeta && /^https:\/\//i.test(line) && /\.m3u8(\?|$)/i.test(line) && !seenUrls.has(line)) {
      seenUrls.add(line);
      const cat = mapGroupToCategory(pendingMeta.group, defaultCategory);
      const idx = items.length + 1;
      items.push({
        id: `fta-${idx}-${Buffer.from(line + idx).toString('base64url').slice(0, 16)}`,
        title: pendingMeta.title,
        category: cat,
        country: pendingMeta.country || (defaultRegion === 'kenya' ? 'Kenya' : pendingMeta.group || 'Global FTA'),
        region: defaultRegion,
        streamUrl: line,
        logoUrl: pendingMeta.logo,
      });
    }
    pendingMeta = null;
  }

  return items;
}

async function ensureScopeLoaded(scope: GlobalFtaScope): Promise<GlobalFtaChannel[]> {
  const cfg = SCOPE_PLAYLISTS[scope];
  const now = Date.now();
  let cached = ftaCache.get(scope);

  if (!cached || now - cached.fetchedAt > CACHE_TTL_MS) {
    try {
      const res = await fetch(cfg.url, {
        headers: { 'User-Agent': 'BWD-XMD-GlobalFTA/2.0' },
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) {
        const text = await res.text();
        const parsed = parseM3uPlaylist(text, cfg.region, cfg.defaultCategory);
        if (parsed.length > 0) {
          cached = { fetchedAt: now, items: parsed };
          ftaCache.set(scope, cached);
        }
      }
    } catch (err) {
      recordServerLog('warn', 'tv-global-fta', err instanceof Error ? err.message : 'FTA fetch failed');
    }
  }

  return cached?.items || [];
}

export async function warmGlobalFtaCache(): Promise<void> {
  try {
    await Promise.allSettled([ensureScopeLoaded('all'), ensureScopeLoaded('kenya')]);
  } catch {
    // Non-blocking startup warm
  }
}

export async function fetchGlobalFtaDirectory(
  scopeInput: string,
  queryText = '',
  limitCount = 48,
  offsetCount = 0,
  categoryFilter = 'all',
): Promise<{
  scope: GlobalFtaScope;
  totalAvailable: number;
  totalMasterCount: number;
  offset: number;
  limit: number;
  channels: GlobalFtaChannel[];
}> {
  const scope: GlobalFtaScope =
    scopeInput in SCOPE_PLAYLISTS ? (scopeInput as GlobalFtaScope) : 'all';

  const rawItems = await ensureScopeLoaded(scope);
  const activeItems = rawItems.filter((c) => !isStreamMarkedOffline(c.streamUrl));

  const q = queryText.trim().toLowerCase();
  const cat = categoryFilter.trim().toLowerCase();

  const filtered = activeItems.filter((c) => {
    if (cat && cat !== 'all') {
      if (cat === 'education') {
        if (c.category !== 'education' && c.category !== 'educational') return false;
      } else if (c.category !== cat) {
        return false;
      }
    }
    if (!q) return true;
    return (
      c.title.toLowerCase().includes(q) ||
      c.country.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q)
    );
  });

  const safeOffset = Math.max(0, Math.floor(offsetCount));
  const safeLimit = Math.min(6000, Math.max(12, Math.floor(limitCount)));
  return {
    scope,
    totalAvailable: filtered.length,
    totalMasterCount: activeItems.length,
    offset: safeOffset,
    limit: safeLimit,
    channels: filtered.slice(safeOffset, safeOffset + safeLimit),
  };
}

const DECODER_SCOPES: Record<string, GlobalFtaScope[]> = {
  signet: ['kenya'],
  pang: ['kenya', 'uganda', 'tanzania'],
  bambatv: ['kenya', 'uganda'],
  startimes: ['kenya', 'africa', 'sports', 'movies'],
  zuku: ['kenya', 'uganda', 'music', 'movies'],
  gotv: ['kenya', 'nigeria', 'africa', 'kids'],
  dstv: ['kenya', 'south_africa', 'africa', 'sports', 'news'],
  skylife: ['korea', 'asia', 'news'],
};

export async function fetchDecoderFtaExtras(
  decoderId: string,
  limitCount = 48,
): Promise<{ decoder: string; channels: GlobalFtaChannel[] }> {
  const scopes = DECODER_SCOPES[decoderId] || ['kenya'];
  const chunks = await Promise.all(scopes.map((sc) => ensureScopeLoaded(sc)));
  const seen = new Set<string>();
  const combined: GlobalFtaChannel[] = [];

  for (const list of chunks) {
    for (const item of list) {
      if (isStreamMarkedOffline(item.streamUrl) || seen.has(item.streamUrl)) continue;
      seen.add(item.streamUrl);
      combined.push(item);
      if (combined.length >= limitCount) break;
    }
    if (combined.length >= limitCount) break;
  }

  return {
    decoder: decoderId,
    channels: combined,
  };
}

