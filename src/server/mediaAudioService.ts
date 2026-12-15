import { validateSafeExternalUrl } from './ssrfGuard.ts';
import { recordServerLog } from './activityLog.ts';

export interface MultiSiteAudioResult {
  id: string;
  name: string;
  artistOrCountry: string;
  sourceSite: string;
  genre: string;
  streamUrl: string;
  proxyUrl: string;
  bitrate?: number;
}

export interface InAppMediaResolution {
  playable: boolean;
  mode: 'hls' | 'video' | 'audio' | 'iframe' | 'blocked_embed';
  mediaEndpoint?: string;
  contentType?: string;
  statusCode?: number | null;
  reason: string;
}

interface RadioBrowserStation {
  stationuuid?: string;
  name?: string;
  country?: string;
  tags?: string;
  url_resolved?: string;
  url?: string;
  bitrate?: number;
}

interface ArchiveDoc {
  identifier?: string;
  title?: string;
  creator?: string | string[];
}

interface ArchiveFileEntry {
  name?: string;
  format?: string;
}

async function fetchRadioBrowser(queryText: string): Promise<MultiSiteAudioResult[]> {
  const clean = queryText.trim();
  const endpoint = clean
    ? `https://de1.api.radio-browser.info/json/stations/search?name=${encodeURIComponent(clean)}&limit=14&hidebroken=true&order=votes&reverse=true`
    : `https://de1.api.radio-browser.info/json/stations/topvote/12`;

  try {
    const res = await fetch(endpoint, {
      headers: { 'User-Agent': 'BWD-XMD-AudioHub/2.0' },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as RadioBrowserStation[];
    const valid: MultiSiteAudioResult[] = [];

    for (const s of rows) {
      const rawUrl = (s.url_resolved || s.url || '').trim();
      if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) continue;
      valid.push({
        id: `rb-${s.stationuuid || Buffer.from(rawUrl).toString('base64url').slice(0, 12)}`,
        name: (s.name || 'Live Radio Stream').trim(),
        artistOrCountry: (s.country || 'Global').trim(),
        sourceSite: 'Live Radio Network',
        genre: (s.tags || 'Live Radio').split(',').slice(0, 3).join(' · ') || 'Live Radio',
        streamUrl: rawUrl,
        proxyUrl: `/api/media/stream?url=${encodeURIComponent(rawUrl)}`,
        bitrate: typeof s.bitrate === 'number' && s.bitrate > 0 ? s.bitrate : 128,
      });
    }

    // If name search yielded few results, also try country/tag search on Radio Browser
    if (clean && valid.length < 4) {
      const tagRes = await fetch(
        `https://de1.api.radio-browser.info/json/stations/search?tag=${encodeURIComponent(clean)}&limit=10&hidebroken=true&order=votes&reverse=true`,
        {
          headers: { 'User-Agent': 'BWD-XMD-AudioHub/2.0' },
          signal: AbortSignal.timeout(6000),
        },
      );
      if (tagRes.ok) {
        const tagRows = (await tagRes.json()) as RadioBrowserStation[];
        const seen = new Set(valid.map((v) => v.streamUrl));
        for (const s of tagRows) {
          const rawUrl = (s.url_resolved || s.url || '').trim();
          if (!rawUrl || !/^https?:\/\//i.test(rawUrl) || seen.has(rawUrl)) continue;
          seen.add(rawUrl);
          valid.push({
            id: `rb-${s.stationuuid || Buffer.from(rawUrl).toString('base64url').slice(0, 12)}`,
            name: (s.name || 'Live Radio Stream').trim(),
            artistOrCountry: (s.country || 'Global').trim(),
            sourceSite: 'Live Radio Network',
            genre: (s.tags || clean).split(',').slice(0, 3).join(' · '),
            streamUrl: rawUrl,
            proxyUrl: `/api/media/stream?url=${encodeURIComponent(rawUrl)}`,
            bitrate: typeof s.bitrate === 'number' && s.bitrate > 0 ? s.bitrate : 128,
          });
        }
      }
    }

    return valid.slice(0, 14);
  } catch (err) {
    recordServerLog('warn', 'audio-radio-browser', err instanceof Error ? err.message : 'Radio search failed');
    return [];
  }
}

async function fetchArchiveAudio(queryText: string): Promise<MultiSiteAudioResult[]> {
  const clean = queryText.trim();
  if (!clean) return [];

  try {
    const searchUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(`${clean} AND mediatype:audio`)}&fl[]=identifier&fl[]=title&fl[]=creator&rows=6&output=json`;
    const res = await fetch(searchUrl, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return [];
    const json = (await res.json()) as { response?: { docs?: ArchiveDoc[] } };
    const docs = json.response?.docs || [];

    const settled = await Promise.allSettled(
      docs.map(async (docItem): Promise<MultiSiteAudioResult | null> => {
        if (!docItem.identifier) return null;
        const metaRes = await fetch(
          `https://archive.org/metadata/${encodeURIComponent(docItem.identifier)}/files`,
          { signal: AbortSignal.timeout(5000) },
        );
        if (!metaRes.ok) return null;
        const metaJson = (await metaRes.json()) as { result?: ArchiveFileEntry[] };
        const files = metaJson.result || [];
        const audioFile = files.find((f) =>
          /\.(mp3|ogg|m4a|wav)$/i.test(f.name || ''),
        );
        if (!audioFile?.name) return null;

        const directUrl = `https://archive.org/download/${encodeURIComponent(docItem.identifier)}/${encodeURIComponent(audioFile.name)}`;
        const creator = Array.isArray(docItem.creator)
          ? docItem.creator[0]
          : docItem.creator || 'Open Audio Library';
        return {
          id: `ia-${docItem.identifier}`,
          name: (docItem.title || docItem.identifier).trim(),
          artistOrCountry: String(creator).trim(),
          sourceSite: 'Public Audio Archive',
          genre: audioFile.format || 'Audio Track',
          streamUrl: directUrl,
          proxyUrl: `/api/media/stream?url=${encodeURIComponent(directUrl)}`,
          bitrate: 128,
        };
      }),
    );

    return settled
      .filter((r): r is PromiseFulfilledResult<MultiSiteAudioResult | null> => r.status === 'fulfilled')
      .map((r) => r.value)
      .filter((v): v is MultiSiteAudioResult => Boolean(v));
  } catch (err) {
    recordServerLog('warn', 'audio-archive', err instanceof Error ? err.message : 'Audio archive search failed');
    return [];
  }
}

export async function searchMultiSiteAudio(
  queryText: string,
  source: 'all' | 'radio' | 'archive' = 'all',
): Promise<MultiSiteAudioResult[]> {
  const tasks: Array<Promise<MultiSiteAudioResult[]>> = [];
  if (source === 'all' || source === 'radio') {
    tasks.push(fetchRadioBrowser(queryText));
  }
  if (source === 'all' || source === 'archive') {
    tasks.push(fetchArchiveAudio(queryText));
  }
  const chunks = await Promise.all(tasks);
  return chunks.flat();
}

export interface YouTubeSearchItem {
  id: string;
  videoId: string;
  title: string;
  channel: string;
  duration: string;
  isLive: boolean;
  embedUrl: string;
  watchUrl: string;
  thumbnailUrl: string;
}

const youtubeLiveCache = new Map<string, { fetchedAt: number; embedUrl: string }>();
const YT_CACHE_TTL_MS = 3 * 60 * 1000;
const CITIZEN_TV_LIVE_PAGE = 'https://www.youtube.com/@kenyacitizentv/live';
const CITIZEN_TV_FALLBACK_EMBED =
  'https://www.youtube.com/embed/live_stream?channel=UChBQgieUidXV1CmDxSdRm3g&autoplay=1&rel=0';

export function extractYouTubeVideoId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname.includes('youtu.be')) {
      const id = parsed.pathname.replace(/^\/+/, '').split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (parsed.hostname.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'embed' || parts[0] === 'live' || parts[0] === 'shorts') && parts[1]) {
        return /^[a-zA-Z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    // fallback regex
  }
  const direct = rawUrl.match(/^[a-zA-Z0-9_-]{11}$/);
  return direct ? direct[0] : null;
}

export async function searchYouTubePublic(queryText: string, limitCount = 18): Promise<YouTubeSearchItem[]> {
  const clean = queryText.trim() || 'live news tv streaming';
  const maybeId = extractYouTubeVideoId(clean);
  if (maybeId) {
    return [
      {
        id: `yt-${maybeId}`,
        videoId: maybeId,
        title: `YouTube Video (${maybeId})`,
        channel: 'YouTube Direct Play',
        duration: 'Instant Play',
        isLive: false,
        embedUrl: `https://www.youtube.com/embed/${maybeId}?autoplay=1&rel=0`,
        watchUrl: `https://www.youtube.com/watch?v=${maybeId}`,
        thumbnailUrl: `https://i.ytimg.com/vi/${maybeId}/hqdefault.jpg`,
      },
    ];
  }

  try {
    const res = await fetch(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(clean)}`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!res.ok) return [];
    const html = await res.text();
    const match = html.match(/var ytInitialData = (\{.+?\});<\/script>/);
    if (!match?.[1]) return [];

    const data = JSON.parse(match[1]) as {
      contents?: {
        twoColumnSearchResultsRenderer?: {
          primaryContents?: {
            sectionListRenderer?: {
              contents?: Array<{
                itemSectionRenderer?: {
                  contents?: Array<{
                    videoRenderer?: {
                      videoId?: string;
                      title?: { runs?: Array<{ text?: string }> };
                      ownerText?: { runs?: Array<{ text?: string }> };
                      lengthText?: { simpleText?: string };
                      badges?: Array<{ metadataBadgeRenderer?: { label?: string; style?: string } }>;
                    };
                  }>;
                };
              }>;
            };
          };
        };
      };
    };

    const sections =
      data.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
    const results: YouTubeSearchItem[] = [];
    const seen = new Set<string>();

    for (const sec of sections) {
      for (const entry of sec.itemSectionRenderer?.contents || []) {
        const vr = entry.videoRenderer;
        if (!vr?.videoId || seen.has(vr.videoId)) continue;
        seen.add(vr.videoId);
        const titleText = (vr.title?.runs || []).map((r) => r.text || '').join('').trim();
        const channelText = (vr.ownerText?.runs || []).map((r) => r.text || '').join('').trim();
        const isLive = Boolean(
          vr.badges?.some(
            (b) =>
              /live/i.test(b.metadataBadgeRenderer?.label || '') ||
              /LIVE/i.test(b.metadataBadgeRenderer?.style || ''),
          ),
        );
        const durationText = vr.lengthText?.simpleText || (isLive ? 'LIVE' : 'Video');

        results.push({
          id: `yt-${vr.videoId}`,
          videoId: vr.videoId,
          title: titleText || 'YouTube Video',
          channel: channelText || 'YouTube',
          duration: durationText,
          isLive,
          embedUrl: `https://www.youtube.com/embed/${vr.videoId}?autoplay=1&rel=0`,
          watchUrl: `https://www.youtube.com/watch?v=${vr.videoId}`,
          thumbnailUrl: `https://i.ytimg.com/vi/${vr.videoId}/hqdefault.jpg`,
        });

        if (results.length >= limitCount) break;
      }
      if (results.length >= limitCount) break;
    }

    return results;
  } catch (err) {
    recordServerLog('warn', 'youtube-public-search', err instanceof Error ? err.message : 'YouTube search failed');
    return [];
  }
}

async function resolveYouTubeLiveEmbed(targetUrl: string, fallbackOverride?: string): Promise<string> {
  const directVideoId = extractYouTubeVideoId(targetUrl);
  if (directVideoId && !targetUrl.includes('/@') && !targetUrl.includes('/channel/')) {
    return `https://www.youtube.com/embed/${directVideoId}?autoplay=1&rel=0`;
  }

  let fetchPageUrl = targetUrl;
  let fallbackEmbed = fallbackOverride || targetUrl;

  if (targetUrl.includes('citizen.digital')) {
    fetchPageUrl = CITIZEN_TV_LIVE_PAGE;
    fallbackEmbed = CITIZEN_TV_FALLBACK_EMBED;
  } else {
    const channelMatch = targetUrl.match(/[?&]channel=(UC[a-zA-Z0-9_-]{22})/);
    if (channelMatch) {
      fetchPageUrl = `https://www.youtube.com/channel/${channelMatch[1]}/live`;
      fallbackEmbed = `https://www.youtube.com/embed/live_stream?channel=${channelMatch[1]}&autoplay=1&rel=0`;
    } else if (targetUrl.includes('youtube.com/@')) {
      fetchPageUrl = targetUrl.endsWith('/live') ? targetUrl : `${targetUrl.replace(/\/+$/, '')}/live`;
      if (!fallbackOverride) {
        fallbackEmbed = targetUrl.includes('kenyacitizentv') ? CITIZEN_TV_FALLBACK_EMBED : targetUrl;
      }
    }
  }

  const cached = youtubeLiveCache.get(fetchPageUrl);
  if (cached && Date.now() - cached.fetchedAt < YT_CACHE_TTL_MS) {
    return cached.embedUrl;
  }

  try {
    const res = await fetch(fetchPageUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; BWD-XMD-LiveTV/2.0)',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const html = await res.text();
      const canonicalMatch = html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})"/);
      const idMatch = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
      const videoId = canonicalMatch?.[1] || idMatch?.[1];
      if (videoId) {
        const resolved = `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0`;
        youtubeLiveCache.set(fetchPageUrl, { fetchedAt: Date.now(), embedUrl: resolved });
        return resolved;
      }
    }
  } catch (err) {
    recordServerLog('warn', 'youtube-live-resolve', err instanceof Error ? err.message : 'Live lookup failed');
  }

  return fallbackEmbed;
}

export async function resolveInAppMedia(params: {
  officialUrl?: string;
  streamUrl?: string;
  embedUrl?: string;
}): Promise<InAppMediaResolution> {
  // 1. Direct HLS / video / audio stream URL takes top priority and streams ad-free via /api/media/stream
  if (params.streamUrl) {
    try {
      const safe = await validateSafeExternalUrl(params.streamUrl);
      const urlStr = safe.toString();
      const isHls = /\.m3u8(\?|$)/i.test(urlStr) || urlStr.toLowerCase().includes('m3u8');
      return {
        playable: true,
        mode: isHls ? 'hls' : 'video',
        mediaEndpoint: `/api/media/stream?url=${encodeURIComponent(urlStr)}`,
        reason: 'Connected directly inside BWD-XMD media stage (ad-free).',
      };
    } catch (err) {
      return {
        playable: false,
        mode: 'blocked_embed',
        reason: err instanceof Error ? err.message : 'Stream URL validation failed.',
      };
    }
  }

  // 2. Public YouTube Live broadcast, YouTube video, or verified embed URL (no sign-in required)
  const isPublicYouTubeLive =
    (params.officialUrl &&
      (/youtube\.com\/@[^/]+\/live/i.test(params.officialUrl) ||
        /youtube\.com\/watch\?v=/i.test(params.officialUrl) ||
        /youtu\.be\//i.test(params.officialUrl) ||
        /citizen\.digital\/tv/i.test(params.officialUrl))) ||
    (params.embedUrl && /youtube\.com\/embed\//i.test(params.embedUrl));

  if (isPublicYouTubeLive) {
    const target = params.officialUrl || params.embedUrl || CITIZEN_TV_LIVE_PAGE;
    const resolvedEmbed = await resolveYouTubeLiveEmbed(target, params.embedUrl);
    return {
      playable: true,
      mode: 'iframe',
      mediaEndpoint: resolvedEmbed,
      reason: 'Live stream opened directly inside BWD-XMD (no login or subscription required).',
    };
  }

  if (params.embedUrl) {
    try {
      const safe = await validateSafeExternalUrl(params.embedUrl);
      return {
        playable: true,
        mode: 'iframe',
        mediaEndpoint: safe.toString(),
        reason: 'Live stream connected directly inside the app display.',
      };
    } catch (err) {
      return {
        playable: false,
        mode: 'blocked_embed',
        reason: err instanceof Error ? err.message : 'Embed endpoint blocked by security policy.',
      };
    }
  }

  // 3. Official stream/portal URL: probe silently server-side
  if (!params.officialUrl) {
    return {
      playable: false,
      mode: 'blocked_embed',
      reason: 'No media endpoint provided for this listing.',
    };
  }

  try {
    const safeUrl = await validateSafeExternalUrl(params.officialUrl);
    const res = await fetch(safeUrl.toString(), {
      method: 'HEAD',
      redirect: 'follow',
      headers: { 'User-Agent': 'BWD-XMD-MediaTunnel/2.0' },
      signal: AbortSignal.timeout(7000),
    });

    const finalUrl = res.url || safeUrl.toString();
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const xfo = (res.headers.get('x-frame-options') || '').toLowerCase();
    const csp = (res.headers.get('content-security-policy') || '').toLowerCase();

    if (ct.includes('mpegurl') || /\.m3u8(\?|$)/i.test(finalUrl)) {
      return {
        playable: true,
        mode: 'hls',
        mediaEndpoint: `/api/media/stream?url=${encodeURIComponent(finalUrl)}`,
        contentType: ct,
        statusCode: res.status,
        reason: 'Direct HLS live stream connected inside BWD-XMD.',
      };
    }

    if (ct.startsWith('video/') || /\.(mp4|webm)(\?|$)/i.test(finalUrl)) {
      return {
        playable: true,
        mode: 'video',
        mediaEndpoint: `/api/media/stream?url=${encodeURIComponent(finalUrl)}`,
        contentType: ct,
        statusCode: res.status,
        reason: 'Direct video stream connected inside BWD-XMD.',
      };
    }

    if (ct.startsWith('audio/') || /\.(mp3|ogg|wav|aac)(\?|$)/i.test(finalUrl)) {
      return {
        playable: true,
        mode: 'audio',
        mediaEndpoint: `/api/media/stream?url=${encodeURIComponent(finalUrl)}`,
        contentType: ct,
        statusCode: res.status,
        reason: 'Audio stream connected silently inside BWD-XMD.',
      };
    }

    const blocksIframe =
      xfo.includes('deny') ||
      xfo.includes('sameorigin') ||
      (csp.includes('frame-ancestors') && !csp.includes('frame-ancestors *'));

    if (!res.ok && res.status !== 405 && res.status !== 403) {
      return {
        playable: false,
        mode: 'blocked_embed',
        statusCode: res.status,
        contentType: ct,
        reason: `Remote stream source returned HTTP ${res.status} and is currently unreachable.`,
      };
    }

    if (blocksIframe) {
      return {
        playable: false,
        mode: 'blocked_embed',
        statusCode: res.status,
        contentType: ct,
        reason:
          'This provider strictly enforces X-Frame-Options / DRM frame protection on its origin server, preventing in-app framing without violating browser security.',
      };
    }

    return {
      playable: true,
      mode: 'iframe',
      mediaEndpoint: finalUrl,
      contentType: ct,
      statusCode: res.status,
      reason: 'Connected silently inside BWD-XMD in-app display.',
    };
  } catch (err) {
    return {
      playable: false,
      mode: 'blocked_embed',
      reason: err instanceof Error ? err.message : 'Unable to connect to remote media node.',
    };
  }
}
