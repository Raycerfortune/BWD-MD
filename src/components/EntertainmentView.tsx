import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Tv,
  Film,
  Search,
  Heart,
  Clock,
  Plus,
  Trash2,
  Radio,
  X,
  Play,
  Lock,
  Sparkles,
  Activity,
  CheckCircle2,
  AlertTriangle,
  Music2,
  Headphones,
  Loader2,
  Volume2,
  ShieldCheck,
  Globe,
  Tv2,
  Youtube,
  Clapperboard,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  PictureInPicture2,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase.ts';
import { useAuth } from '../context/AuthContext.tsx';
import cinemaLoungeImg from '../assets/images/entertainment_cinema_lounge_1797162347878.jpg';
import {
  DEFAULT_AUDIO_STATIONS,
  DEFAULT_CHANNELS,
  type AudioStationItem,
  type ChannelItem,
  type TvAccessTier,
  type TvPlaybackMode,
  type TvProvider,
  type TvRegion,
} from '../data/seedCatalog.ts';
import type { NavSection } from './HomeView.tsx';

interface EntertainmentViewProps {
  channels: ChannelItem[];
  initialChannelId?: string;
  onNavigate?: (section: NavSection) => void;
}

interface ActivityRecord {
  id: string;
  channelId: string;
  title: string;
  category: string;
  kind: 'favorite' | 'recent';
}

interface ResolvedMediaPayload {
  playable: boolean;
  mode: 'hls' | 'video' | 'audio' | 'iframe' | 'blocked_embed';
  mediaEndpoint?: string;
  contentType?: string;
  statusCode?: number | null;
  reason: string;
}

interface AudioSearchTrack {
  id: string;
  name: string;
  artistOrCountry: string;
  sourceSite: string;
  genre: string;
  streamUrl: string;
  proxyUrl: string;
  bitrate?: number;
}

interface GlobalFtaChannelItem {
  id: string;
  title: string;
  category: string;
  country: string;
  region: string;
  streamUrl: string;
  logoUrl?: string;
}

interface YouTubeSearchTrack {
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

const DECODER_TASKBAR: Array<{ id: 'all' | TvProvider; label: string }> = [
  { id: 'all', label: 'All Channels' },
  { id: 'startimes', label: 'StarTimes' },
  { id: 'zuku', label: 'Zuku' },
  { id: 'dstv', label: 'DStv' },
  { id: 'gotv', label: 'GOtv' },
  { id: 'bambatv', label: 'Bamba TV' },
  { id: 'pang', label: 'PANG' },
  { id: 'signet', label: 'Signet' },
  { id: 'skylife', label: 'SkyLife' },
];

const PROVIDER_TABS: Array<{ id: 'all' | TvProvider; label: string }> = [
  { id: 'all', label: 'All Featured' },
  { id: 'free_tv', label: 'Free Global TV' },
  { id: 'international', label: 'World News & Space' },
  { id: 'startimes', label: 'StarTimes' },
  { id: 'zuku', label: 'Zuku' },
  { id: 'dstv', label: 'DStv' },
  { id: 'gotv', label: 'GOtv' },
  { id: 'bambatv', label: 'Bamba TV' },
  { id: 'pang', label: 'PANG' },
  { id: 'signet', label: 'Signet' },
  { id: 'skylife', label: 'SkyLife' },
  { id: 'partner', label: 'Cinema & Partners' },
];

const GLOBAL_FTA_SCOPES: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'Worldwide 5,000+ Live TV' },
  { id: 'featured', label: 'Verified Live Featured' },
  { id: 'kenya', label: 'Kenya FTA' },
  { id: 'africa', label: 'All Africa FTA' },
  { id: 'europe', label: 'Europe FTA' },
  { id: 'americas', label: 'Americas FTA' },
  { id: 'asia', label: 'Asia & Pacific FTA' },
  { id: 'middle_east', label: 'Middle East FTA' },
  { id: 'news', label: 'Global News FTA' },
  { id: 'sports', label: 'Global Sports FTA' },
  { id: 'movies', label: 'Global Movies FTA' },
  { id: 'music', label: 'Global Music FTA' },
  { id: 'kids', label: 'Global Kids FTA' },
  { id: 'documentary', label: 'Documentaries FTA' },
];

const REGION_FILTERS: Array<{ id: 'all' | TvRegion; label: string }> = [
  { id: 'all', label: 'All Regions' },
  { id: 'kenya', label: 'Kenya' },
  { id: 'east_africa', label: 'East Africa' },
  { id: 'africa', label: 'Africa' },
  { id: 'europe', label: 'Europe' },
  { id: 'asia', label: 'Asia' },
  { id: 'north_america', label: 'North America' },
  { id: 'south_america', label: 'South America' },
  { id: 'middle_east', label: 'Middle East' },
  { id: 'international', label: 'International' },
];

const CATEGORY_FILTERS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All Categories' },
  { id: 'movies', label: 'Movies & Cinema' },
  { id: 'news', label: 'News' },
  { id: 'sports', label: 'Sports' },
  { id: 'entertainment', label: 'Entertainment' },
  { id: 'music', label: 'Music' },
  { id: 'kids', label: 'Kids' },
  { id: 'education', label: 'Education & Science' },
  { id: 'documentary', label: 'Documentary' },
  { id: 'religious', label: 'Religious' },
  { id: 'lifestyle', label: 'Lifestyle' },
  { id: 'business', label: 'Business' },
  { id: 'weather', label: 'Weather' },
];

function formatCountdown(expiresAtIso?: string): string {
  if (!expiresAtIso) return '';
  const diffMs = new Date(expiresAtIso).getTime() - Date.now();
  if (diffMs <= 0) return 'Expired';
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${days}d ${hours}h ${mins}m ${secs}s`;
}

function stationToTrack(s: AudioStationItem): AudioSearchTrack {
  return {
    id: s.id,
    name: s.name,
    artistOrCountry: s.country,
    sourceSite: s.sourceSite,
    genre: s.genre,
    streamUrl: s.streamUrl,
    proxyUrl: `/api/media/stream?url=${encodeURIComponent(s.streamUrl)}`,
    bitrate: s.bitrate,
  };
}

interface HlsVideoPlayerProps {
  src: string;
  rawStreamUrl?: string;
  title: string;
  onNextWorking?: () => void;
}

const DECODER_OFFICIAL_PORTALS: Partial<Record<TvProvider, { label: string; url: string }>> = {
  dstv: { label: 'DStv Official Account', url: 'https://www.dstv.com/en-ke/watch/dstv-stream' },
  gotv: { label: 'GOtv Official Account', url: 'https://www.gotvafrica.com/en-ke' },
  startimes: { label: 'StarTimes ON Portal', url: 'https://www.startimestv.com/' },
  zuku: { label: 'Zuku TV Portal', url: 'https://zuku.co.ke/tv/' },
  skylife: { label: 'KT SkyLife Portal', url: 'https://www.skylife.co.kr/' },
};

const ChannelLogo: React.FC<{ logoUrl?: string; category: string; isLive: boolean; title: string }> = ({
  logoUrl,
  category,
  isLive,
  title,
}) => {
  const [failed, setFailed] = useState(false);

  if (logoUrl && !failed) {
    return (
      <img
        src={logoUrl}
        alt={`${title} logo`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-7 h-7 rounded-md object-contain bg-black/50 border border-white/10 p-0.5 shrink-0"
      />
    );
  }

  if (category === 'movies') {
    return <Film className="w-4 h-4 text-[#EC4899] shrink-0" />;
  }
  if (isLive) {
    return <Radio className="w-4 h-4 text-[#00F0FF] shrink-0" />;
  }
  return <Tv className="w-4 h-4 text-slate-400 shrink-0" />;
};

const HlsVideoPlayer: React.FC<HlsVideoPlayerProps> = ({ src, rawStreamUrl, title, onNextWorking }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [streamError, setStreamError] = useState('');
  const reportedRef = useRef(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;
    setStreamError('');
    reportedRef.current = false;

    let hls: Hls | null = null;
    if (Hls.isSupported()) {
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 30,
      });
      hls.loadSource(src);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        void video.play().catch(() => {});
      });
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          setStreamError(
            'Origin stream momentarily unavailable. Switch to the next active channel or pick another below.',
          );
          if (rawStreamUrl && !reportedRef.current) {
            reportedRef.current = true;
            void fetch('/api/tv/report-offline', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ url: rawStreamUrl }),
            }).catch(() => {});
          }
          hls?.destroy();
        }
      });
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = src;
      video.addEventListener('loadedmetadata', () => {
        void video.play().catch(() => {});
      });
    } else {
      setStreamError('HLS video playback is not supported in this browser.');
    }

    return () => {
      hls?.destroy();
    };
  }, [src, rawStreamUrl]);

  const handleTogglePip = async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled && video.requestPictureInPicture) {
        await video.requestPictureInPicture();
      }
    } catch {
      // Ignore if PiP gesture blocked
    }
  };

  return (
    <div className="space-y-2">
      <div className="relative group">
        <video
          ref={videoRef}
          aria-label={title}
          controls
          autoPlay
          playsInline
          className="w-full aspect-video rounded-xl bg-black border border-[#00F0FF]/35 shadow-[0_0_30px_rgba(0,240,255,0.12)]"
        />
        {typeof document !== 'undefined' && document.pictureInPictureEnabled && (
          <button
            type="button"
            onClick={() => void handleTogglePip()}
            title="Picture-in-Picture"
            aria-label="Picture-in-Picture"
            className="absolute top-3 right-3 px-2.5 py-1.5 rounded-lg bg-black/75 border border-white/15 text-xs text-slate-200 hover:text-[#00F0FF] opacity-80 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1.5 cursor-pointer"
          >
            <PictureInPicture2 className="w-3.5 h-3.5" />
            <span>PiP</span>
          </button>
        )}
      </div>
      {streamError && (
        <div className="text-xs text-amber-300 bg-amber-500/10 border border-amber-400/25 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          <span>{streamError}</span>
          {onNextWorking && (
            <button
              type="button"
              onClick={onNextWorking}
              className="px-2.5 py-1 rounded-md bg-amber-400/20 border border-amber-300/40 text-amber-100 font-semibold hover:bg-amber-400/30 cursor-pointer"
            >
              Auto-Switch Next Live Feed
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export const EntertainmentView: React.FC<EntertainmentViewProps> = ({
  channels,
  initialChannelId,
  onNavigate,
}) => {
  const {
    user,
    firebaseUser,
    isAdmin,
    isSubscriber,
    platformConfig,
    tvTrial,
    trialActive,
    hasTvPremiumAccess,
    activateFreeTrial,
    openLoginMenu,
  } = useAuth();

  const [hubMode, setHubMode] = useState<'tv' | 'youtube' | 'netflix' | 'prime_video' | 'audio'>('tv');

  // Curated Featured vs Worldwide 5,000+ Global Free-to-Air Directory Switcher
  const [globalScope, setGlobalScope] = useState<string>('all');
  const [globalChannels, setGlobalChannels] = useState<ChannelItem[]>([]);
  const [globalLoading, setGlobalLoading] = useState(false);
  const [globalTotalAvailable, setGlobalTotalAvailable] = useState(0);
  const [globalMasterCount, setGlobalMasterCount] = useState(0);
  const citizenAutoOpenedRef = useRef(false);

  // TV & Decoder Taskbar Filters
  const [selectedDecoder, setSelectedDecoder] = useState<'all' | TvProvider>('all');
  const [decoderExtras, setDecoderExtras] = useState<ChannelItem[]>([]);
  const [decoderLoading, setDecoderLoading] = useState(false);
  const [providerTab, setProviderTab] = useState<'all' | TvProvider>('all');
  const [regionFilter, setRegionFilter] = useState<'all' | TvRegion>('all');
  const [category, setCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  // Streaming Platforms (YouTube / Netflix / Prime Video) Instant Browser State
  const [streamQuery, setStreamQuery] = useState('');
  const [youtubeResults, setYoutubeResults] = useState<YouTubeSearchTrack[]>([]);
  const [youtubeSearching, setYoutubeSearching] = useState(false);
  const [youtubeError, setYoutubeError] = useState('');
  const lastPlatformQueryRef = useRef<string>('');

  // Instant Ad-Free In-App Stage
  const [activeChannel, setActiveChannel] = useState<ChannelItem | null>(null);
  const [resolvingMedia, setResolvingMedia] = useState(false);
  const [resolvedMedia, setResolvedMedia] = useState<ResolvedMediaPayload | null>(null);

  const [availabilityStatus, setAvailabilityStatus] = useState<
    Record<string, { status: string; message: string; checking?: boolean }>
  >({});
  const [trialLoading, setTrialLoading] = useState(false);
  const [trialError, setTrialError] = useState('');
  const [countdownText, setCountdownText] = useState('');

  const [favorites, setFavorites] = useState<ActivityRecord[]>([]);
  const [recent, setRecent] = useState<ActivityRecord[]>([]);

  // Audio & Music Multi-Site Hub State
  const [audioQuery, setAudioQuery] = useState('');
  const [audioSource, setAudioSource] = useState<'all' | 'radio' | 'archive'>('all');
  const [audioTracks, setAudioTracks] = useState<AudioSearchTrack[]>(() =>
    DEFAULT_AUDIO_STATIONS.map(stationToTrack),
  );
  const [audioSearching, setAudioSearching] = useState(false);
  const [activeTrack, setActiveTrack] = useState<AudioSearchTrack | null>(null);
  const [audioLoadError, setAudioLoadError] = useState('');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Admin add channel modal
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [newCat, setNewCat] = useState<ChannelItem['category']>('news');
  const [newProvider, setNewProvider] = useState<TvProvider>('free_tv');
  const [newRegion, setNewRegion] = useState<TvRegion>('kenya');
  const [newAccessTier, setNewAccessTier] = useState<TvAccessTier>('free');
  const [newPlaybackMode, setNewPlaybackMode] = useState<TvPlaybackMode>('embedded_video');
  const [country, setCountry] = useState('Kenya');
  const [language, setLanguage] = useState('English / Swahili');
  const [streamType, setStreamType] = useState<ChannelItem['streamType']>('hls_verified');
  const [officialUrl, setOfficialUrl] = useState('');
  const [streamUrl, setStreamUrl] = useState('');
  const [embedUrl, setEmbedUrl] = useState('');
  const [description, setDescription] = useState('');
  const [isLive, setIsLive] = useState(true);
  const [saving, setSaving] = useState(false);

  const pageSize = 36;

  // Fetch Global FTA Playlist (supports 7,500+ channels with server-side pagination, search & category filter)
  const loadGlobalScope = useCallback(
    async (scope: string, qText: string, catText: string, pageNum: number) => {
      if (scope === 'featured') {
        setGlobalChannels([]);
        setGlobalTotalAvailable(0);
        return;
      }
      setGlobalLoading(true);
      const offset = Math.max(0, (pageNum - 1) * pageSize);
      try {
        const res = await fetch(
          `/api/tv/global-fta?scope=${encodeURIComponent(scope)}&q=${encodeURIComponent(qText)}&category=${encodeURIComponent(catText)}&limit=${pageSize}&offset=${offset}`,
        );
        if (res.ok) {
          const data = (await res.json()) as {
            totalAvailable?: number;
            totalMasterCount?: number;
            channels?: GlobalFtaChannelItem[];
          };
          const mapped: ChannelItem[] = (data.channels || []).map((g) => ({
            id: g.id,
            title: g.title,
            category: (g.category || 'entertainment') as ChannelItem['category'],
            provider: 'free_tv',
            region: (g.region || 'international') as TvRegion,
            accessTier: 'free',
            playbackMode: 'embedded_video',
            country: g.country || 'Global FTA',
            language: 'Live Broadcast',
            streamType: 'hls_verified',
            officialUrl: g.streamUrl,
            streamUrl: g.streamUrl,
            logoUrl: g.logoUrl,
            currentProgram: 'Global Free-to-Air Live Stream · Ad-Free',
            checkStatus: 'live',
            description: `Free-to-Air global broadcast (${g.country}) streaming directly inside BWD-XMD with zero ads.`,
            isLive: true,
            isActive: true,
          }));
          setGlobalChannels(mapped);
          setGlobalTotalAvailable(data.totalAvailable ?? mapped.length);
          if (typeof data.totalMasterCount === 'number' && data.totalMasterCount > 0) {
            setGlobalMasterCount(data.totalMasterCount);
          }
        }
      } catch {
        setGlobalChannels([]);
      } finally {
        setGlobalLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadGlobalScope(globalScope, searchQuery, category, page);
    }, searchQuery ? 200 : 0);
    return () => window.clearTimeout(timer);
  }, [globalScope, searchQuery, category, page, loadGlobalScope]);

  // Live countdown ticker for active 3-day trial
  useEffect(() => {
    if (!trialActive || !tvTrial?.expiresAtIso) {
      setCountdownText('');
      return;
    }
    setCountdownText(formatCountdown(tvTrial.expiresAtIso));
    const id = window.setInterval(() => {
      setCountdownText(formatCountdown(tvTrial.expiresAtIso));
    }, 1000);
    return () => window.clearInterval(id);
  }, [trialActive, tvTrial?.expiresAtIso]);

  useEffect(() => {
    if (!user) {
      setFavorites([]);
      setRecent([]);
      return;
    }
    const localKey = `bwd_local_ent_${user.uid}`;
    if (!firebaseUser) {
      try {
        const raw = localStorage.getItem(localKey);
        const rows = raw ? (JSON.parse(raw) as ActivityRecord[]) : [];
        setFavorites(rows.filter((r) => r.kind === 'favorite'));
        setRecent(rows.filter((r) => r.kind === 'recent'));
      } catch {
        setFavorites([]);
        setRecent([]);
      }
      return;
    }
    const loadActivity = async () => {
      try {
        const q = query(
          collection(db, 'entertainment_activity'),
          where('ownerUid', '==', user.uid),
          orderBy('createdAt', 'desc'),
          limit(40),
        );
        const snap = await getDocs(q);
        const rows = snap.docs.map((d) => d.data() as ActivityRecord);
        setFavorites(rows.filter((r) => r.kind === 'favorite'));
        setRecent(rows.filter((r) => r.kind === 'recent'));
      } catch {
        // Ignore on initial empty state
      }
    };
    void loadActivity();
  }, [user, firebaseUser]);

  const matchesProviderOrDecoder = (c: ChannelItem, target: 'all' | TvProvider): boolean => {
    if (target === 'all') return true;
    if (c.provider === target) return true;
    if (Array.isArray(c.decoders) && c.decoders.includes(target)) return true;
    return false;
  };

  const featuredFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const effectiveTab = selectedDecoder !== 'all' ? selectedDecoder : providerTab;

    const baseMatching = channels.filter((c) => {
      if (!c.isActive && !isAdmin) return false;
      return matchesProviderOrDecoder(c, effectiveTab);
    });

    const combinedList: ChannelItem[] = [...baseMatching];
    if (selectedDecoder !== 'all' && decoderExtras.length > 0) {
      const seenStreamUrls = new Set(
        baseMatching.map((b) => b.streamUrl).filter((u): u is string => Boolean(u)),
      );
      const seenIds = new Set(baseMatching.map((b) => b.id));
      for (const extra of decoderExtras) {
        if (seenIds.has(extra.id)) continue;
        if (extra.streamUrl && seenStreamUrls.has(extra.streamUrl)) continue;
        if (extra.streamUrl) seenStreamUrls.add(extra.streamUrl);
        seenIds.add(extra.id);
        combinedList.push(extra);
      }
    }

    return combinedList.filter((c) => {
      const effRegion: TvRegion =
        c.region ||
        (c.country.toLowerCase().includes('kenya')
          ? 'kenya'
          : c.category === 'african'
            ? 'africa'
            : 'international');
      if (regionFilter !== 'all' && effRegion !== regionFilter) return false;

      if (category !== 'all') {
        if (category === 'education') {
          if (c.category !== 'education' && c.category !== 'educational') return false;
        } else if (c.category !== category) {
          return false;
        }
      }

      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.country.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        (c.currentProgram || '').toLowerCase().includes(q)
      );
    });
  }, [channels, decoderExtras, selectedDecoder, providerTab, regionFilter, category, searchQuery, isAdmin]);

  const citizenKenyaChannel = useMemo(
    () =>
      channels.find((c) => c.id === 'citizen-tv-kenya') ||
      DEFAULT_CHANNELS.find((c) => c.id === 'citizen-tv-kenya')!,
    [channels],
  );

  const freeCinemaChannels = useMemo(
    () => channels.filter((c) => c.category === 'movies' && c.streamUrl),
    [channels],
  );

  const paginated = useMemo(() => {
    if (selectedDecoder !== 'all' || globalScope === 'featured') {
      return featuredFiltered.slice((page - 1) * pageSize, page * pageSize);
    }
    const showCitizenPinned =
      page === 1 &&
      (globalScope === 'all' || globalScope === 'kenya' || globalScope === 'news') &&
      (category === 'all' || category === 'news') &&
      (!searchQuery.trim() ||
        'citizen tv kenya'.includes(searchQuery.trim().toLowerCase()));

    if (showCitizenPinned && !globalChannels.some((c) => c.id === 'citizen-tv-kenya')) {
      return [citizenKenyaChannel, ...globalChannels];
    }
    return globalChannels;
  }, [selectedDecoder, globalScope, featuredFiltered, globalChannels, page, category, searchQuery, citizenKenyaChannel]);

  const totalPages =
    selectedDecoder !== 'all' || globalScope === 'featured'
      ? Math.max(1, Math.ceil(featuredFiltered.length / pageSize))
      : Math.max(1, Math.ceil(globalTotalAvailable / pageSize));

  // All decoder & Free-to-Air channels play immediately with zero subscription gate
  const isChannelLocked = (_item: ChannelItem): boolean => false;

  const recordActivity = async (item: ChannelItem, kind: 'favorite' | 'recent') => {
    if (!user) return;
    const id = `${kind}-${user.uid.slice(0, 8)}-${item.id}`;
    const rec: ActivityRecord = {
      id,
      channelId: item.id,
      title: item.title,
      category: item.category,
      kind,
    };
    try {
      if (firebaseUser) {
        await setDoc(doc(db, 'entertainment_activity', id), {
          ...rec,
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
        });
      }
      if (kind === 'favorite') {
        setFavorites((prev) => {
          const next = [rec, ...prev.filter((p) => p.id !== id)];
          if (!firebaseUser) {
            try {
              localStorage.setItem(`bwd_local_ent_${user.uid}`, JSON.stringify([...next, ...recent].slice(0, 40)));
            } catch {
              // ignore
            }
          }
          return next;
        });
      } else {
        setRecent((prev) => {
          const next = [rec, ...prev.filter((p) => p.id !== id)];
          if (!firebaseUser) {
            try {
              localStorage.setItem(`bwd_local_ent_${user.uid}`, JSON.stringify([...favorites, ...next].slice(0, 40)));
            } catch {
              // ignore
            }
          }
          return next;
        });
      }
    } catch {
      // Non-blocking
    }
  };

  const toggleFavorite = async (item: ChannelItem) => {
    if (!user) return;
    const id = `favorite-${user.uid.slice(0, 8)}-${item.id}`;
    const exists = favorites.some((f) => f.id === id);
    if (exists) {
      if (firebaseUser) {
        await deleteDoc(doc(db, 'entertainment_activity', id));
      }
      setFavorites((prev) => {
        const next = prev.filter((f) => f.id !== id);
        if (!firebaseUser) {
          try {
            localStorage.setItem(`bwd_local_ent_${user.uid}`, JSON.stringify([...next, ...recent].slice(0, 40)));
          } catch {
            // ignore
          }
        }
        return next;
      });
    } else {
      await recordActivity(item, 'favorite');
    }
  };

  // Tap any channel -> instant direct in-app playback, ZERO ads, ZERO intermediate portal dialogs
  const handleOpenChannel = useCallback(
    async (item: ChannelItem, opts?: { autoScroll?: boolean }) => {
      if (isChannelLocked(item)) {
        onNavigate?.('payments');
        return;
      }

      setActiveChannel(item);
      void recordActivity(item, 'recent');
      if (opts?.autoScroll !== false) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }

      // Instant client resolution for direct .m3u8 / .mp4 streams (zero extra waiting!)
      if (item.streamUrl) {
        const isHls = /\.m3u8(\?|$)/i.test(item.streamUrl) || item.streamUrl.toLowerCase().includes('m3u8');
        setResolvingMedia(false);
        setResolvedMedia({
          playable: true,
          mode: isHls ? 'hls' : 'video',
          mediaEndpoint: `/api/media/stream?url=${encodeURIComponent(item.streamUrl)}`,
          reason: 'Streaming live directly inside BWD-XMD with zero ads.',
        });
        return;
      }

      setResolvedMedia(null);
      setResolvingMedia(true);
      try {
        const res = await fetch('/api/media/resolve-stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            officialUrl: item.officialUrl,
            streamUrl: item.streamUrl,
            embedUrl: item.embedUrl,
          }),
        });
        if (res.ok) {
          setResolvedMedia((await res.json()) as ResolvedMediaPayload);
        } else {
          setResolvedMedia({
            playable: false,
            mode: 'blocked_embed',
            reason: 'Unable to connect to this stream right now.',
          });
        }
      } catch {
        setResolvedMedia({
          playable: false,
          mode: 'blocked_embed',
          reason: 'Unable to resolve stream inside app display.',
        });
      } finally {
        setResolvingMedia(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hasTvPremiumAccess, user],
  );

  // Auto-open Citizen TV Kenya or deep-linked channel on arrival — zero login required
  useEffect(() => {
    if (initialChannelId) {
      const target = channels.find((c) => c.id === initialChannelId);
      if (target) {
        citizenAutoOpenedRef.current = true;
        setHubMode('tv');
        void handleOpenChannel(target, { autoScroll: true });
        return;
      }
    }
    if (citizenAutoOpenedRef.current || hubMode !== 'tv') return;
    citizenAutoOpenedRef.current = true;
    void handleOpenChannel(citizenKenyaChannel, { autoScroll: false });
  }, [initialChannelId, channels, hubMode, citizenKenyaChannel, handleOpenChannel]);

  // Enrich active decoder lineup with regional Free-to-Air feeds from backend
  useEffect(() => {
    if (selectedDecoder === 'all') {
      setDecoderExtras([]);
      setDecoderLoading(false);
      return;
    }
    let cancelled = false;
    const loadExtras = async () => {
      setDecoderLoading(true);
      try {
        const res = await fetch(`/api/tv/decoder-fta?decoder=${encodeURIComponent(selectedDecoder)}&limit=48`);
        if (res.ok && !cancelled) {
          const data = (await res.json()) as { channels?: GlobalFtaChannelItem[] };
          const mapped: ChannelItem[] = (data.channels || []).map((g) => ({
            id: `dec-${selectedDecoder}-${g.id}`,
            title: g.title,
            category: (g.category || 'entertainment') as ChannelItem['category'],
            provider: selectedDecoder,
            region: (g.region || 'international') as TvRegion,
            accessTier: 'free',
            playbackMode: 'embedded_video',
            country: g.country || 'Free-to-Air',
            language: 'Live Broadcast',
            streamType: 'hls_verified',
            officialUrl: g.streamUrl,
            streamUrl: g.streamUrl,
            logoUrl: g.logoUrl,
            currentProgram: `${DECODER_TASKBAR.find((d) => d.id === selectedDecoder)?.label || selectedDecoder} FTA Lineup · Zero Ads`,
            checkStatus: 'live',
            description: `Active Free-to-Air channel (${g.country}) streaming immediately inside BWD-XMD.`,
            isLive: true,
            isActive: true,
          }));
          setDecoderExtras(mapped);
        }
      } catch {
        if (!cancelled) setDecoderExtras([]);
      } finally {
        if (!cancelled) setDecoderLoading(false);
      }
    };
    void loadExtras();
    return () => {
      cancelled = true;
    };
  }, [selectedDecoder]);

  const handleStepChannel = useCallback(
    (direction: -1 | 1) => {
      if (!activeChannel || paginated.length === 0) return;
      const idx = paginated.findIndex((c) => c.id === activeChannel.id);
      const nextIdx =
        idx >= 0
          ? (idx + direction + paginated.length) % paginated.length
          : 0;
      const nextChannel = paginated[nextIdx];
      if (nextChannel) void handleOpenChannel(nextChannel, { autoScroll: false });
    },
    [activeChannel, paginated, handleOpenChannel],
  );

  const runYouTubePlatformSearch = useCallback(async (qText: string) => {
    setYoutubeSearching(true);
    setYoutubeError('');
    try {
      const res = await fetch(`/api/media/youtube-search?q=${encodeURIComponent(qText)}&limit=18`);
      if (res.ok) {
        const data = (await res.json()) as { items?: YouTubeSearchTrack[] };
        setYoutubeResults(data.items || []);
      } else {
        setYoutubeError('Unable to reach YouTube public catalog right now.');
      }
    } catch {
      setYoutubeError('Unable to connect to YouTube search.');
    } finally {
      setYoutubeSearching(false);
    }
  }, []);

  // Load default instant-play results when switching to YouTube, Netflix, or Prime Video taskbar tab
  useEffect(() => {
    if (hubMode !== 'youtube' && hubMode !== 'netflix' && hubMode !== 'prime_video') return;
    const defaultQuery =
      hubMode === 'youtube'
        ? 'live tv kenya news music movies'
        : hubMode === 'netflix'
          ? 'Netflix Official Trailer'
          : 'Prime Video Official Trailer';
    const key = `${hubMode}:${defaultQuery}`;
    if (lastPlatformQueryRef.current === key) return;
    lastPlatformQueryRef.current = key;
    setStreamQuery('');
    void runYouTubePlatformSearch(defaultQuery);
  }, [hubMode, runYouTubePlatformSearch]);

  const handlePlayYouTubeTrack = (yt: YouTubeSearchTrack) => {
    const virtualChannel: ChannelItem = {
      id: yt.id,
      title: yt.title,
      category: 'entertainment',
      provider: hubMode === 'netflix' ? 'netflix' : hubMode === 'prime_video' ? 'prime_video' : 'youtube',
      region: 'international',
      accessTier: 'free',
      playbackMode: 'embedded_youtube',
      country: yt.channel || 'YouTube',
      language: yt.isLive ? 'LIVE' : yt.duration,
      streamType: 'youtube_official',
      officialUrl: yt.watchUrl,
      embedUrl: yt.embedUrl,
      currentProgram: `${yt.channel} · ${yt.isLive ? 'Live Stream' : yt.duration} · No Sign-In`,
      description: 'Playing directly inside BWD-XMD without login or subscription.',
      isLive: yt.isLive,
      isActive: true,
    };
    setActiveChannel(virtualChannel);
    setResolvingMedia(false);
    setResolvedMedia({
      playable: true,
      mode: 'iframe',
      mediaEndpoint: yt.embedUrl,
      reason: 'Streaming inside BWD-XMD with zero sign-in required.',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectDecoder = (decoderId: 'all' | TvProvider) => {
    setHubMode('tv');
    setSelectedDecoder(decoderId);
    setProviderTab(decoderId);
    setPage(1);

    if (decoderId !== 'all') {
      const matching = channels.filter((c) => c.isActive && matchesProviderOrDecoder(c, decoderId));
      const firstPlayable = matching.find((c) => c.streamUrl || c.embedUrl) || matching[0];
      if (firstPlayable) {
        void handleOpenChannel(firstPlayable, { autoScroll: false });
      }
    }
  };

  const handleVerifyChannel = async (item: ChannelItem) => {
    const targetUrl = item.streamUrl || item.officialUrl;
    setAvailabilityStatus((prev) => ({
      ...prev,
      [item.id]: { status: 'checking', message: 'Probing...', checking: true },
    }));
    try {
      const res = await fetch('/api/tv/check-availability', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: targetUrl }),
      });
      const data = (await res.json()) as {
        checkStatus?: string;
        note?: string;
        error?: string;
      };
      setAvailabilityStatus((prev) => ({
        ...prev,
        [item.id]: {
          status: data.checkStatus || 'unknown',
          message: data.note || data.error || 'Checked',
          checking: false,
        },
      }));
    } catch (err) {
      setAvailabilityStatus((prev) => ({
        ...prev,
        [item.id]: {
          status: 'offline',
          message: err instanceof Error ? err.message : 'Check failed',
          checking: false,
        },
      }));
    }
  };

  const handleAudioSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAudioSearching(true);
    setAudioLoadError('');
    try {
      const q = audioQuery.trim();
      if (!q && audioSource === 'all') {
        setAudioTracks(DEFAULT_AUDIO_STATIONS.map(stationToTrack));
      }
      const res = await fetch(
        `/api/audio/search?q=${encodeURIComponent(q)}&source=${encodeURIComponent(audioSource)}`,
      );
      if (res.ok) {
        const data = (await res.json()) as { items?: AudioSearchTrack[] };
        const incoming = data.items || [];
        if (!q) {
          const base = DEFAULT_AUDIO_STATIONS.map(stationToTrack);
          const seen = new Set(base.map((b) => b.name.toLowerCase()));
          setAudioTracks([...base, ...incoming.filter((i) => !seen.has(i.name.toLowerCase()))]);
        } else {
          setAudioTracks(incoming);
        }
      }
    } catch {
      setAudioLoadError('Unable to reach audio search network.');
    } finally {
      setAudioSearching(false);
    }
  };

  const handlePlayAudioTrack = (track: AudioSearchTrack) => {
    setAudioLoadError('');
    setActiveTrack(track);
  };

  const handleStartTrial = async () => {
    setTrialError('');
    setTrialLoading(true);
    try {
      await activateFreeTrial();
    } catch (err) {
      setTrialError(err instanceof Error ? err.message : 'Unable to start trial.');
    } finally {
      setTrialLoading(false);
    }
  };

  const handleAddChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !firebaseUser) return;
    setSaving(true);
    const id = `ch-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}-${Date.now().toString(36)}`;
    try {
      await setDoc(doc(db, 'channels', id), {
        id,
        title: title.trim(),
        category: newCat,
        provider: newProvider,
        region: newRegion,
        accessTier: newAccessTier,
        playbackMode: newPlaybackMode,
        country: country.trim(),
        language: language.trim(),
        streamType,
        officialUrl: officialUrl.trim(),
        streamUrl: streamUrl.trim() || undefined,
        embedUrl: embedUrl.trim() || undefined,
        description: description.trim(),
        isLive,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowAdd(false);
      setTitle('');
      setOfficialUrl('');
      setStreamUrl('');
      setEmbedUrl('');
      setDescription('');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteChannel = async (id: string) => {
    if (!isAdmin || !firebaseUser) return;
    await deleteDoc(doc(db, 'channels', id));
  };

  const renderInAppMediaStage = () => {
    if (!activeChannel) return null;
    const check = availabilityStatus[activeChannel.id];

    return (
      <section className="rounded-2xl border border-[#00F0FF]/50 bg-[#090F22]/95 p-5 sm:p-6 space-y-4 shadow-[0_0_50px_rgba(0,240,255,0.14)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-mono text-[#00F0FF] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              DIRECT AD-FREE STREAM · {activeChannel.country}
            </p>
            <h2 className="font-display text-xl font-bold text-white">{activeChannel.title}</h2>
            <p className="text-xs text-slate-300">
              {activeChannel.currentProgram || activeChannel.description}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {paginated.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => handleStepChannel(-1)}
                  title="Previous channel"
                  aria-label="Previous channel"
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#040711] border border-white/15 text-xs text-slate-200 hover:border-[#00F0FF]/45 hover:text-white cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  onClick={() => handleStepChannel(1)}
                  title="Next channel"
                  aria-label="Next channel"
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#040711] border border-white/15 text-xs text-slate-200 hover:border-[#00F0FF]/45 hover:text-white cursor-pointer"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => void handleVerifyChannel(activeChannel)}
              disabled={check?.checking}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#040711] border border-[#00F0FF]/30 text-xs text-[#00F0FF] hover:bg-[#00F0FF]/10 cursor-pointer"
            >
              <Activity className="w-3.5 h-3.5" />
              {check?.checking ? 'Checking...' : 'Check Stream'}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveChannel(null);
                setResolvedMedia(null);
              }}
              aria-label="Close in-app player"
              className="p-2 rounded-lg bg-[#040711] border border-white/15 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {check && (
          <div className="p-3 rounded-xl bg-[#040711] border border-white/10 text-xs flex items-center gap-2">
            {check.status === 'live' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
            )}
            <span className="text-slate-200">{check.message}</span>
          </div>
        )}

        {resolvingMedia ? (
          <div className="aspect-video w-full rounded-xl bg-[#040711] border border-[#00F0FF]/25 flex flex-col items-center justify-center gap-3 text-center p-6">
            <Loader2 className="w-10 h-10 text-[#00F0FF] animate-spin" />
            <p className="font-display text-base font-semibold text-white">
              Starting stream immediately inside BWD-XMD...
            </p>
          </div>
        ) : resolvedMedia?.mode === 'hls' && resolvedMedia.mediaEndpoint ? (
          <HlsVideoPlayer
            key={activeChannel.id}
            src={resolvedMedia.mediaEndpoint}
            rawStreamUrl={activeChannel.streamUrl}
            title={activeChannel.title}
            onNextWorking={() => handleStepChannel(1)}
          />
        ) : resolvedMedia?.mode === 'video' && resolvedMedia.mediaEndpoint ? (
          <video
            key={activeChannel.id}
            src={resolvedMedia.mediaEndpoint}
            controls
            autoPlay
            playsInline
            className="w-full aspect-video rounded-xl bg-black border border-[#00F0FF]/35"
          />
        ) : resolvedMedia?.mode === 'audio' && resolvedMedia.mediaEndpoint ? (
          <div className="aspect-video w-full rounded-xl bg-[#040711] border border-white/10 p-6 flex flex-col items-center justify-center gap-4">
            <Volume2 className="w-12 h-12 text-[#00F0FF]" />
            <p className="font-display text-lg text-white">{activeChannel.title}</p>
            <audio src={resolvedMedia.mediaEndpoint} controls autoPlay className="w-full max-w-md" />
          </div>
        ) : resolvedMedia?.mode === 'iframe' && resolvedMedia.mediaEndpoint ? (
          <div className="aspect-video w-full rounded-xl overflow-hidden bg-black border border-[#00F0FF]/35">
            <iframe
              key={activeChannel.id}
              src={resolvedMedia.mediaEndpoint}
              title={activeChannel.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              className="w-full h-full border-0"
            />
          </div>
        ) : (
          <div className="aspect-video w-full rounded-xl bg-[#040711] border border-amber-400/30 p-6 flex flex-col items-center justify-center text-center space-y-3">
            <AlertTriangle className="w-11 h-11 text-amber-300" />
            <div className="max-w-lg space-y-1.5">
              <p className="font-display text-lg font-semibold text-white">
                Stream Restricted by Origin Provider
              </p>
              <p className="text-xs text-slate-300 leading-relaxed">
                {resolvedMedia?.reason ||
                  'This provider enforces strict anti-framing headers. Select any Free-to-Air live channel below for instant ad-free streaming.'}
              </p>
            </div>
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Persistent In-App Audio Player Bar */}
      {activeTrack && (
        <section className="rounded-2xl border border-[#00F0FF]/45 bg-gradient-to-r from-[#090F22] via-[#101334] to-[#1A0D2E] p-4 sm:p-5 space-y-3 shadow-[0_0_35px_rgba(0,240,255,0.12)]">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#00F0FF]/15 border border-[#00F0FF]/45 flex items-center justify-center shrink-0">
                <Headphones className="w-5 h-5 text-[#00F0FF]" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-mono text-[#00F0FF] truncate">
                  IN-APP AUDIO STREAM · {activeTrack.sourceSite}
                </p>
                <p className="font-display text-sm sm:text-base font-bold text-white truncate">
                  {activeTrack.name} — {activeTrack.artistOrCountry}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveTrack(null);
                setAudioLoadError('');
              }}
              aria-label="Stop audio player"
              className="p-2 rounded-lg bg-white/5 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <audio
            ref={audioRef}
            key={activeTrack.id}
            src={activeTrack.proxyUrl}
            controls
            autoPlay
            onError={() =>
              setAudioLoadError(
                'Upstream audio node timed out or refused stream codec. Select another live station or audio track below.',
              )
            }
            className="w-full h-10"
          />
          {audioLoadError && <p className="text-xs text-amber-300">{audioLoadError}</p>}
        </section>
      )}

      {/* Unified Ad-Free In-App Video / Cinema Stage */}
      {renderInAppMediaStage()}

      {/* Redesigned Neon Cyber Stream Header & Menu */}
      <section className="rounded-2xl border border-[#00F0FF]/30 bg-[#090F22]/90 overflow-hidden grid lg:grid-cols-12 items-stretch shadow-[0_0_45px_rgba(0,240,255,0.08)]">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <p className="text-xs font-mono tracking-widest text-[#00F0FF]">
              GLOBAL FREE-TO-AIR LIVE TV · ZERO ADS · IN-APP STREAMING
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white text-balance">
              Global Live TV, Cinema &amp; Multi-Site Audio Hub
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Tap any channel to start streaming immediately with zero ads inside BWD-XMD. Browse verified Kenyan, African, and worldwide Free-to-Air channels or switch to Global Audio &amp; Radio.
            </p>
          </div>

          <div className="space-y-3">
            {/* Primary Media & Streaming Platforms Taskbar */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex flex-wrap p-1 rounded-xl bg-[#040711] border border-[#00F0FF]/25 gap-1">
                <button
                  type="button"
                  onClick={() => setHubMode('tv')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    hubMode === 'tv'
                      ? 'bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Tv className="w-3.5 h-3.5" />
                  Live TV &amp; Decoders
                </button>
                <button
                  type="button"
                  onClick={() => setHubMode('youtube')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    hubMode === 'youtube'
                      ? 'bg-[#FF0000] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Youtube className="w-3.5 h-3.5" />
                  YouTube
                </button>
                <button
                  type="button"
                  onClick={() => setHubMode('netflix')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    hubMode === 'netflix'
                      ? 'bg-[#E50914] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Clapperboard className="w-3.5 h-3.5" />
                  Netflix
                </button>
                <button
                  type="button"
                  onClick={() => setHubMode('prime_video')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    hubMode === 'prime_video'
                      ? 'bg-[#00A8E1] text-[#040711]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Film className="w-3.5 h-3.5" />
                  Prime Video
                </button>
                <button
                  type="button"
                  onClick={() => setHubMode('audio')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    hubMode === 'audio'
                      ? 'bg-gradient-to-r from-[#00F0FF] to-[#EC4899] text-[#040711]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Music2 className="w-3.5 h-3.5" />
                  Audio &amp; Music
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleOpenChannel(citizenKenyaChannel)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00F0FF]/15 border border-[#00F0FF]/45 text-[#00F0FF] text-xs font-semibold hover:bg-[#00F0FF]/25 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Radio className="w-3.5 h-3.5" />
                Watch Citizen TV Live
              </button>

              {isAdmin && hubMode === 'tv' && (
                <button
                  type="button"
                  onClick={() => setShowAdd(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#8B5CF6]/20 border border-[#8B5CF6]/45 text-white text-xs font-semibold hover:bg-[#8B5CF6]/30 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#00F0FF]" />
                  Add Channel
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="lg:col-span-5 min-h-[190px] relative">
          <img
            src={cinemaLoungeImg}
            alt="Futuristic BWD-XMD Holographic Media Lounge"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-l from-transparent to-[#090F22]/90" />
        </div>
      </section>

      {hubMode === 'youtube' || hubMode === 'netflix' || hubMode === 'prime_video' ? (
        /* STREAMING PLATFORMS TASKBAR WORKSPACE (YOUTUBE INSTANT + NETFLIX/PRIME PREVIEWS & FREE CINEMA) */
        <section className="space-y-6">
          <div className="rounded-2xl border border-[#00F0FF]/25 bg-[#090F22]/90 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                  {hubMode === 'youtube' ? (
                    <Youtube className="w-5 h-5 text-[#FF0000]" />
                  ) : hubMode === 'netflix' ? (
                    <Clapperboard className="w-5 h-5 text-[#E50914]" />
                  ) : (
                    <Film className="w-5 h-5 text-[#00A8E1]" />
                  )}
                  {hubMode === 'youtube'
                    ? 'YouTube Instant Stream — No Login or Subscription'
                    : hubMode === 'netflix'
                      ? 'Netflix Official Previews & 24/7 Free In-App Cinema'
                      : 'Prime Video Official Previews & 24/7 Free In-App Cinema'}
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {hubMode === 'youtube'
                    ? 'Search any YouTube video, live TV stream, music video, or paste a YouTube URL to play instantly inside BWD-XMD with zero sign-in.'
                    : hubMode === 'netflix'
                      ? 'Watch official Netflix trailers and 24/7 free action, drama, and crime cinema directly in-app with no login. Note: Paid DRM Netflix titles require an active official Netflix account and cannot bypass DRM.'
                      : 'Watch official Prime Video trailers, sci-fi previews, and 24/7 free movies directly in-app with no login. Note: Paid DRM Prime Video titles require an active Amazon Prime subscription and cannot bypass DRM.'}
                </p>
              </div>
              {hubMode !== 'youtube' && (
                <a
                  href={hubMode === 'netflix' ? 'https://www.netflix.com/' : 'https://www.primevideo.com/'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#040711] border border-white/15 text-xs font-medium text-slate-200 hover:border-[#00F0FF]/45 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#00F0FF]" />
                  {hubMode === 'netflix' ? 'Open Official Netflix' : 'Open Official Prime Video'}
                </a>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fallback =
                  hubMode === 'youtube'
                    ? 'live tv kenya news music'
                    : hubMode === 'netflix'
                      ? 'Netflix Official Trailer'
                      : 'Prime Video Official Trailer';
                void runYouTubePlatformSearch(streamQuery.trim() || fallback);
              }}
              className="grid sm:grid-cols-12 gap-3"
            >
              <div className="sm:col-span-9 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={streamQuery}
                  onChange={(e) => setStreamQuery(e.target.value)}
                  placeholder={
                    hubMode === 'youtube'
                      ? 'Search YouTube or paste a YouTube link (e.g. Kenyan news, movies, music, or https://youtu.be/...)'
                      : hubMode === 'netflix'
                        ? 'Search Netflix official trailers, previews, or clips...'
                        : 'Search Prime Video official trailers, previews, or clips...'
                  }
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-[#040711] border border-[#00F0FF]/25 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#00F0FF]"
                />
              </div>
              <button
                type="submit"
                disabled={youtubeSearching}
                className="sm:col-span-3 min-h-[44px] rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {youtubeSearching ? 'Loading...' : 'Search & Play'}
              </button>
            </form>

            {hubMode === 'youtube' && (
              <div className="flex flex-wrap gap-2">
                {[
                  { label: 'Kenyan Live TV', q: 'kenya tv live stream citizen ntv' },
                  { label: 'World News Live', q: 'live world news 24/7' },
                  { label: 'Free Full Movies', q: 'full movie free english action' },
                  { label: 'Football Highlights', q: 'premier league champions league highlights' },
                  { label: 'Afrobeats & Music', q: 'afrobeats kenyan music mix live' },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setStreamQuery(preset.q);
                      void runYouTubePlatformSearch(preset.q);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#040711] border border-white/10 text-xs text-slate-300 hover:border-[#00F0FF]/45 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}
            {youtubeError && <p className="text-xs text-amber-300">{youtubeError}</p>}
          </div>

          {hubMode !== 'youtube' && freeCinemaChannels.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-white">
                  Instant Free 24/7 In-App Movie Channels (No Login Required)
                </h3>
                <span className="text-xs text-[#00F0FF] font-mono tabular-nums">
                  {freeCinemaChannels.length} live streams
                </span>
              </div>
              <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {freeCinemaChannels.slice(0, 6).map((ch) => (
                  <article
                    key={ch.id}
                    onClick={() => void handleOpenChannel(ch)}
                    className="rounded-2xl border border-white/10 bg-[#090F22]/90 hover:border-[#00F0FF]/45 p-4 flex flex-col justify-between gap-3 cursor-pointer"
                  >
                    <div className="space-y-1">
                      <p className="text-xs text-[#00F0FF]">{ch.country} · Free 24/7 Cinema</p>
                      <h4 className="font-display text-sm font-semibold text-white">{ch.title}</h4>
                      <p className="text-xs text-slate-300 line-clamp-2">{ch.description}</p>
                    </div>
                    <button
                      type="button"
                      className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-xs cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Watch Movie Stream Now
                    </button>
                  </article>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-3">
            <h3 className="font-display text-base font-semibold text-white">
              {hubMode === 'youtube'
                ? 'Instant Play YouTube Results'
                : hubMode === 'netflix'
                  ? 'Official Netflix Trailers & Previews'
                  : 'Official Prime Video Trailers & Previews'}
            </h3>
            {youtubeSearching ? (
              <div className="rounded-2xl border border-white/10 bg-[#090F22]/90 p-8 flex items-center justify-center gap-2 text-xs text-[#00F0FF]">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading instant streams...
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {youtubeResults.map((yt) => (
                  <article
                    key={yt.id}
                    onClick={() => handlePlayYouTubeTrack(yt)}
                    className="rounded-2xl border border-white/10 bg-[#090F22]/90 hover:border-[#00F0FF]/50 overflow-hidden flex flex-col justify-between cursor-pointer transition-colors"
                  >
                    <div className="aspect-video bg-[#040711] relative">
                      <img
                        src={yt.thumbnailUrl}
                        alt={yt.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex items-end justify-between p-3">
                        <span className="text-xs font-medium text-white truncate">{yt.channel}</span>
                        <span className="text-xs font-mono tabular-nums text-[#00F0FF] shrink-0">
                          {yt.isLive ? 'LIVE' : yt.duration}
                        </span>
                      </div>
                    </div>
                    <div className="p-4 flex flex-col justify-between gap-3 flex-1">
                      <h4 className="font-display text-sm font-semibold text-white line-clamp-2">
                        {yt.title}
                      </h4>
                      <button
                        type="button"
                        className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-xs cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Play Instantly (No Login)
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      ) : hubMode === 'audio' ? (
        /* MULTI-SITE AUDIO & MUSIC HUB */
        <section className="space-y-6">
          <div className="rounded-2xl border border-[#00F0FF]/25 bg-[#090F22]/90 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                  <Headphones className="w-5 h-5 text-[#00F0FF]" />
                  Search Live Radio &amp; Open Audio Sites In-App
                </h2>
                <p className="text-xs text-slate-400">
                  Search Kenyan FM stations, global music genres, podcasts, and public audio tracks—streaming directly inside the app.
                </p>
              </div>
            </div>

            <form onSubmit={(e) => void handleAudioSearch(e)} className="grid sm:grid-cols-12 gap-3">
              <div className="sm:col-span-6 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={audioQuery}
                  onChange={(e) => setAudioQuery(e.target.value)}
                  placeholder="Search stations, artists, genres (e.g. Kenya, Afrobeats, Jazz)..."
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-[#040711] border border-[#00F0FF]/25 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#00F0FF]"
                />
              </div>
              <select
                value={audioSource}
                onChange={(e) => setAudioSource(e.target.value as 'all' | 'radio' | 'archive')}
                aria-label="Audio source network"
                className="sm:col-span-3 min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-xs text-white"
              >
                <option value="all">All Audio Sites</option>
                <option value="radio">Live Radio Networks</option>
                <option value="archive">Public Audio Archives</option>
              </select>
              <button
                type="submit"
                disabled={audioSearching}
                className="sm:col-span-3 min-h-[44px] rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {audioSearching ? 'Searching...' : 'Search Audio'}
              </button>
            </form>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {audioTracks.map((track) => {
              const isPlaying = activeTrack?.id === track.id;
              return (
                <article
                  key={track.id}
                  className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
                    isPlaying
                      ? 'border-[#00F0FF]/70 bg-[#00F0FF]/10'
                      : 'border-white/10 bg-[#090F22]/90 hover:border-[#00F0FF]/35'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#00F0FF]">
                      <span className="truncate">{track.sourceSite}</span>
                      {track.bitrate ? (
                        <span className="font-mono text-slate-400 shrink-0 tabular-nums">{track.bitrate} kbps</span>
                      ) : null}
                    </div>
                    <h3 className="font-display text-base font-semibold text-white line-clamp-1">
                      {track.name}
                    </h3>
                    <p className="text-xs text-slate-300 truncate">{track.artistOrCountry}</p>
                    <p className="text-[11px] text-slate-400 truncate">{track.genre}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handlePlayAudioTrack(track)}
                    className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-xs hover:opacity-95 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {isPlaying ? 'Playing In-App' : 'Play In-App'}
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      ) : (
        /* LIVE TV, DECODER TASKBAR & GLOBAL FREE-TO-AIR DIRECTORY */
        <>
          {/* Dedicated Decoder Taskbar — Always Visible & Unlocked */}
          <section className="rounded-2xl border border-[#00F0FF]/35 bg-[#090F22]/95 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-mono text-[#00F0FF]">
                <Tv2 className="w-4 h-4" />
                <span>DECODER TASKBAR · INSTANT FREE-TO-AIR ACCESS (NO SUBSCRIPTION LOCK)</span>
              </div>
              <span className="text-xs text-slate-400">
                Tap any decoder to load and stream live channels immediately
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {DECODER_TASKBAR.map((dec) => {
                const active = selectedDecoder === dec.id;
                return (
                  <button
                    key={dec.id}
                    type="button"
                    onClick={() => handleSelectDecoder(dec.id)}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] shadow-[0_0_20px_rgba(0,240,255,0.3)]'
                        : 'bg-[#040711] border border-white/15 text-slate-200 hover:border-[#00F0FF]/50 hover:text-white'
                    }`}
                  >
                    {dec.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Open Live TV Access Banner */}
          <section className="rounded-2xl border border-[#8B5CF6]/35 bg-[#090F22]/90 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#00F0FF] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                {isAdmin
                  ? 'PREMIUM ACCESS · ADMIN & OWNER FULL TV UNLOCKED'
                  : 'ALL DECODERS & GLOBAL FREE-TO-AIR CHANNELS UNLOCKED'}
              </p>
              <p className="text-xs text-slate-300">
                {trialActive
                  ? `Pro trial active (${countdownText}) · All Signet, PANG, Bamba TV, StarTimes, Zuku, GOtv, DStv, and SkyLife open streams play immediately with zero paywall.`
                  : 'All Signet, PANG, Bamba TV, StarTimes, Zuku, GOtv, DStv, SkyLife, and 7,500+ Global Free-to-Air feeds stream directly inside BWD-XMD without login or subscription.'}
              </p>
              {trialError && <p className="text-xs text-rose-400">{trialError}</p>}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {!hasTvPremiumAccess && !tvTrial && platformConfig.trialEnabled && (
                <button
                  type="button"
                  onClick={() => (user ? void handleStartTrial() : openLoginMenu('new_user'))}
                  disabled={trialLoading}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-xs hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {user
                    ? trialLoading
                      ? 'Activating...'
                      : `Start ${platformConfig.trialDays}-Day Pro Trial`
                    : `Sign In for ${platformConfig.trialDays}-Day Trial`}
                </button>
              )}
              {!isSubscriber && (
                <button
                  type="button"
                  onClick={() => onNavigate?.('payments')}
                  className="px-4 py-2.5 rounded-xl bg-[#040711] border border-[#00F0FF]/30 text-xs font-medium text-[#00F0FF] hover:bg-[#00F0FF]/10 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Basic · Pro · Premium
                </button>
              )}
            </div>
          </section>

          {/* Redesigned Global Free-to-Air Region/Genre Menu Strip */}
          <div className="rounded-2xl border border-[#00F0FF]/25 bg-[#090F22]/90 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-mono text-[#00F0FF]">
                <Globe className="w-4 h-4" />
                <span>
                  {selectedDecoder !== 'all'
                    ? `${DECODER_TASKBAR.find((d) => d.id === selectedDecoder)?.label.toUpperCase()} DECODER LIVE LINEUP`
                    : 'GLOBAL FREE-TO-AIR LIVE DIRECTORY'}
                </span>
                {selectedDecoder === 'all' && globalScope !== 'featured' ? (
                  <span className="text-slate-300 tabular-nums">
                    · {globalTotalAvailable.toLocaleString()} active feeds
                    {globalScope === 'all' && globalMasterCount > globalTotalAvailable
                      ? ` (${globalMasterCount.toLocaleString()} total)`
                      : ''}
                  </span>
                ) : (
                  <span className="text-slate-300 tabular-nums">
                    · {featuredFiltered.length} open channels
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                {selectedDecoder !== 'all' && DECODER_OFFICIAL_PORTALS[selectedDecoder] && (
                  <a
                    href={DECODER_OFFICIAL_PORTALS[selectedDecoder]!.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#040711] border border-white/15 text-xs text-slate-300 hover:border-[#00F0FF]/45 hover:text-white whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3 h-3 text-[#00F0FF]" />
                    {DECODER_OFFICIAL_PORTALS[selectedDecoder]!.label}
                  </a>
                )}
                {((globalLoading && selectedDecoder === 'all') || (decoderLoading && selectedDecoder !== 'all')) && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#00F0FF]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Loading live FTA feeds...
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {GLOBAL_FTA_SCOPES.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => {
                    setSelectedDecoder('all');
                    setGlobalScope(sc.id);
                    setPage(1);
                  }}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedDecoder === 'all' && globalScope === sc.id
                      ? 'bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] shadow-[0_0_18px_rgba(0,240,255,0.28)]'
                      : 'bg-[#040711] border border-white/10 text-slate-300 hover:border-[#00F0FF]/40 hover:text-white'
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>

            {/* Provider Tabs when in Featured mode */}
            {(selectedDecoder !== 'all' || globalScope === 'featured') && (
              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
                {PROVIDER_TABS.map((tab) => {
                  const isActiveTab =
                    selectedDecoder !== 'all' ? selectedDecoder === tab.id : providerTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setSelectedDecoder(tab.id === 'all' ? 'all' : tab.id);
                        setProviderTab(tab.id);
                        setPage(1);
                      }}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActiveTab
                          ? 'bg-[#EC4899]/20 border border-[#EC4899]/60 text-pink-200'
                          : 'bg-[#040711]/70 border border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Search + Region + Category Controls */}
            <div className="grid md:grid-cols-12 gap-3 pt-1">
              <div className="md:col-span-6 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search live global channels, countries, sports, news, or cinema..."
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-[#040711] border border-[#00F0FF]/25 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#00F0FF]"
                />
              </div>

              <select
                value={regionFilter}
                disabled={selectedDecoder === 'all' && globalScope !== 'featured'}
                onChange={(e) => {
                  setRegionFilter(e.target.value as 'all' | TvRegion);
                  setPage(1);
                }}
                aria-label="Filter by region"
                className="md:col-span-3 min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-xs text-white disabled:opacity-50"
              >
                {REGION_FILTERS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>

              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by category"
                className="md:col-span-3 min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-xs text-white"
              >
                {CATEGORY_FILTERS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Favorites & Recently Watched */}
          {(favorites.length > 0 || recent.length > 0) && (
            <section className="grid md:grid-cols-2 gap-4">
              {favorites.length > 0 && (
                <div className="rounded-xl border border-white/10 bg-[#090F22]/90 p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#00F0FF]">
                    <Heart className="w-3.5 h-3.5" />
                    Favorites ({favorites.length})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {favorites.slice(0, 6).map((f) => {
                      const ch =
                        channels.find((c) => c.id === f.channelId) ||
                        globalChannels.find((c) => c.id === f.channelId);
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => ch && void handleOpenChannel(ch)}
                          className="text-xs text-slate-300 hover:text-[#00F0FF] cursor-pointer"
                        >
                          {f.title} ·
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {recent.length > 0 && (
                <div className="rounded-xl border border-white/10 bg-[#090F22]/90 p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                    <Clock className="w-3.5 h-3.5 text-[#00F0FF]" />
                    Continue Watching ({recent.length})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {recent.slice(0, 6).map((r) => {
                      const ch =
                        channels.find((c) => c.id === r.channelId) ||
                        globalChannels.find((c) => c.id === r.channelId);
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => ch && void handleOpenChannel(ch)}
                          className="text-xs text-slate-400 hover:text-[#00F0FF] cursor-pointer"
                        >
                          {r.title} ·
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Direct Tap-to-Stream Channel Grid */}
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
            {paginated.map((item) => {
              const isFav = favorites.some((f) => f.channelId === item.id);
              const locked = isChannelLocked(item);
              const check = availabilityStatus[item.id];
              const isSelected = activeChannel?.id === item.id;

              return (
                <article
                  key={item.id}
                  onClick={() => {
                    if (!locked) void handleOpenChannel(item);
                  }}
                  className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-all ${
                    locked ? '' : 'cursor-pointer'
                  } ${
                    isSelected
                      ? 'border-[#00F0FF]/70 bg-[#00F0FF]/10 shadow-[0_0_24px_rgba(0,240,255,0.16)]'
                      : 'border-white/10 bg-[#090F22]/90 hover:border-[#00F0FF]/45'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs text-slate-400 min-w-0">
                        <ChannelLogo
                          logoUrl={item.logoUrl}
                          category={item.category}
                          isLive={item.isLive}
                          title={item.title}
                        />
                        <span className="truncate">
                          {(item.provider === 'free_tv' ? 'FTA LIVE' : item.provider || 'FTA LIVE').toUpperCase()} · {item.country}
                        </span>
                      </div>
                      <span
                        className={`text-xs font-medium shrink-0 ${
                          locked ? 'text-amber-300' : 'text-[#00F0FF]'
                        }`}
                      >
                        {locked ? 'Pro Tier' : 'Instant Play'}
                      </span>
                    </div>

                    <h3 className="font-display text-base font-semibold text-white">{item.title}</h3>
                    {item.currentProgram && (
                      <p className="text-xs font-medium text-[#00F0FF]/90">{item.currentProgram}</p>
                    )}
                    <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">{item.description}</p>
                    {check && (
                      <p className="text-[11px] font-mono text-slate-400">{check.message}</p>
                    )}
                  </div>

                  <div
                    className="flex items-center justify-between gap-2 pt-3 border-t border-white/10"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {locked ? (
                      <button
                        type="button"
                        onClick={() => onNavigate?.('payments')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500/15 border border-amber-400/35 text-amber-200 text-xs font-semibold hover:bg-amber-500/25 cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Unlock with Pro
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleOpenChannel(item)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        {isSelected ? 'Streaming' : 'Watch Live'}
                      </button>
                    )}

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleVerifyChannel(item)}
                        title="Check stream readiness"
                        className="p-2 rounded-lg bg-[#040711] border border-white/10 text-slate-400 hover:text-[#00F0FF] cursor-pointer"
                      >
                        <Activity className="w-4 h-4" />
                      </button>
                      {user && (
                        <button
                          type="button"
                          onClick={() => void toggleFavorite(item)}
                          aria-label="Toggle favorite"
                          className={`p-2 rounded-lg border border-white/10 cursor-pointer ${
                            isFav
                              ? 'text-rose-400 bg-rose-500/10'
                              : 'text-slate-400 bg-[#040711] hover:text-white'
                          }`}
                        >
                          <Heart className="w-4 h-4" />
                        </button>
                      )}
                      {isAdmin && globalScope === 'featured' && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteChannel(item.id)}
                          aria-label="Remove listing"
                          className="p-2 rounded-lg bg-[#040711] border border-white/10 text-slate-400 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {!globalLoading && paginated.length === 0 && (
            <div className="rounded-2xl border border-white/10 bg-[#090F22]/90 p-8 text-center space-y-2">
              <p className="font-display text-base font-semibold text-white">
                No channels matched your filter
              </p>
              <p className="text-xs text-slate-400">
                Try clearing search keywords or switching to another Global Free-to-Air region above.
              </p>
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage(1)}
                className="px-3 py-2 rounded-lg bg-[#090F22] border border-white/10 text-xs text-slate-300 disabled:opacity-40 cursor-pointer"
              >
                First
              </button>
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-4 py-2 rounded-lg bg-[#090F22] border border-white/10 text-xs text-slate-300 disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <span className="text-xs text-slate-300 font-mono tabular-nums px-2">
                Page {page.toLocaleString()} / {totalPages.toLocaleString()}
              </span>
              <button
                type="button"
                disabled={page === totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-4 py-2 rounded-lg bg-[#090F22] border border-white/10 text-xs text-slate-300 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
              <button
                type="button"
                disabled={page === totalPages}
                onClick={() => setPage(totalPages)}
                className="px-3 py-2 rounded-lg bg-[#090F22] border border-white/10 text-xs text-slate-300 disabled:opacity-40 cursor-pointer"
              >
                Last
              </button>
            </div>
          )}
        </>
      )}

      {/* Admin Add Channel Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl bg-[#090F22] border border-[#00F0FF]/35 p-6 space-y-4 my-8">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">Add TV / Cinema Listing</h2>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="p-2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleAddChannel(e)} className="space-y-3">
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Channel or Cinema Title"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-sm text-white"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={newProvider}
                  onChange={(e) => setNewProvider(e.target.value as TvProvider)}
                  className="px-3 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-xs text-white"
                >
                  <option value="free_tv">Free Worldwide TV</option>
                  <option value="international">International Free</option>
                  <option value="startimes">StarTimes</option>
                  <option value="zuku">Zuku</option>
                  <option value="dstv">DStv</option>
                  <option value="gotv">GOtv</option>
                  <option value="bambatv">Bamba TV</option>
                  <option value="pang">PANG</option>
                  <option value="signet">Signet</option>
                  <option value="skylife">SkyLife</option>
                  <option value="youtube">YouTube</option>
                  <option value="partner">Partner Platform</option>
                </select>
                <select
                  value={newRegion}
                  onChange={(e) => setNewRegion(e.target.value as TvRegion)}
                  className="px-3 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-xs text-white"
                >
                  {REGION_FILTERS.filter((r) => r.id !== 'all').map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value as ChannelItem['category'])}
                  className="px-3 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-xs text-white"
                >
                  {CATEGORY_FILTERS.filter((c) => c.id !== 'all').map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <select
                  value={newAccessTier}
                  onChange={(e) => setNewAccessTier(e.target.value as TvAccessTier)}
                  className="px-3 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-xs text-white"
                >
                  <option value="free">Basic (Open Access)</option>
                  <option value="trial_eligible">Trial Eligible (3-Day Pro Trial)</option>
                  <option value="premium">Pro / Admin Exclusive</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={newPlaybackMode}
                  onChange={(e) => setNewPlaybackMode(e.target.value as TvPlaybackMode)}
                  className="px-3 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-xs text-white"
                >
                  <option value="embedded_video">Direct Video / HLS Stream</option>
                  <option value="embedded_youtube">YouTube Live Embed</option>
                  <option value="official_portal">In-App Tunnel</option>
                </select>
                <select
                  value={streamType}
                  onChange={(e) => setStreamType(e.target.value as ChannelItem['streamType'])}
                  className="px-3 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-xs text-white"
                >
                  <option value="hls_verified">Verified HLS (.m3u8)</option>
                  <option value="mp4_verified">Verified MP4</option>
                  <option value="youtube_official">YouTube Live</option>
                  <option value="official_portal">Portal Stream</option>
                  <option value="drm_provider_portal">DRM Portal</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="Country"
                  className="px-3 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-xs text-white"
                />
                <input
                  required
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  placeholder="Language"
                  className="px-3 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-xs text-white"
                />
              </div>
              <input
                required
                type="url"
                value={officialUrl}
                onChange={(e) => setOfficialUrl(e.target.value)}
                placeholder="Stream Source URL (https://...)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-xs text-white"
              />
              <input
                type="url"
                value={streamUrl}
                onChange={(e) => setStreamUrl(e.target.value)}
                placeholder="Direct HLS (.m3u8) or MP4 Stream URL"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-xs text-white"
              />
              <input
                type="url"
                value={embedUrl}
                onChange={(e) => setEmbedUrl(e.target.value)}
                placeholder="Optional YouTube Embed URL"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-xs text-white"
              />
              <textarea
                required
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short verified description"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-xs text-white"
              />
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={isLive}
                  onChange={(e) => setIsLive(e.target.checked)}
                  className="accent-[#00F0FF]"
                />
                Live Broadcast Channel
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 rounded-xl bg-white/5 text-xs text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-xs cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Channel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
