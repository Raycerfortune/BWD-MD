import React, { useEffect, useState } from 'react';
import {
  Download,
  Search,
  FileText,
  Film,
  Music,
  Image as ImageIcon,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  HardDriveDownload,
} from 'lucide-react';
import {
  collection,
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

interface InspectedFile {
  url: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
}

interface ArchiveResult {
  id: string;
  title: string;
  creator: string;
  mediaType: 'video' | 'audio' | 'image' | 'texts';
  description: string;
  archiveUrl: string;
}

interface DownloadHistoryItem {
  id: string;
  sourceUrl: string;
  title: string;
  format: string;
  fileSizeLabel: string;
  status: string;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return 'Stream / Unknown';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(1)} ${units[idx]}`;
}

export const DownloadCentreView: React.FC = () => {
  const { user, firebaseUser } = useAuth();
  const [urlInput, setUrlInput] = useState('');
  const [inspecting, setInspecting] = useState(false);
  const [inspected, setInspected] = useState<InspectedFile | null>(null);
  const [inspectError, setInspectError] = useState('');
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [mediaFilter, setMediaFilter] = useState<string>('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<ArchiveResult[]>([]);
  const [searchError, setSearchError] = useState('');

  const [history, setHistory] = useState<DownloadHistoryItem[]>([]);

  useEffect(() => {
    if (!user) {
      setHistory([]);
      return;
    }
    if (!firebaseUser) {
      try {
        const raw = localStorage.getItem(`bwd_local_downloads_${user.uid}`);
        setHistory(raw ? (JSON.parse(raw) as DownloadHistoryItem[]) : []);
      } catch {
        setHistory([]);
      }
      return;
    }
    const loadHistory = async () => {
      try {
        const q = query(
          collection(db, 'downloads'),
          where('ownerUid', '==', user.uid),
          orderBy('createdAt', 'desc'),
          limit(20),
        );
        const snap = await getDocs(q);
        setHistory(snap.docs.map((d) => d.data() as DownloadHistoryItem));
      } catch {
        // Ignore on empty/index build
      }
    };
    void loadHistory();
  }, [user, firebaseUser]);

  const handleInspect = async (e: React.FormEvent) => {
    e.preventDefault();
    setInspectError('');
    setInspected(null);
    if (!urlInput.trim()) return;
    setInspecting(true);

    try {
      const res = await fetch('/api/downloads/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlInput.trim() }),
      });
      const data = (await res.json()) as InspectedFile & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not verify media URL.');
      }
      setInspected(data);
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : 'Inspection failed.');
    } finally {
      setInspecting(false);
    }
  };

  const handleSaveToDevice = async (file: InspectedFile) => {
    setDownloadProgress(25);
    const proxyUrl = `/api/downloads/proxy?url=${encodeURIComponent(file.url)}`;
    const link = document.createElement('a');
    link.href = proxyUrl;
    link.download = file.fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setDownloadProgress(100);

    if (user) {
      const id = `dl-${Date.now().toString(36)}`;
      const entry: DownloadHistoryItem = {
        id,
        sourceUrl: file.url,
        title: file.fileName.slice(0, 140),
        format: file.contentType.split('/')[1]?.split(';')[0]?.toUpperCase() || 'FILE',
        fileSizeLabel: formatBytes(file.sizeBytes),
        status: 'completed',
      };
      try {
        if (firebaseUser) {
          await setDoc(doc(db, 'downloads', id), {
            ...entry,
            ownerUid: user.uid,
            createdAt: serverTimestamp(),
          });
        } else {
          const nextList = [entry, ...history].slice(0, 20);
          localStorage.setItem(`bwd_local_downloads_${user.uid}`, JSON.stringify(nextList));
        }
        setHistory((prev) => [entry, ...prev]);
      } catch {
        // Non-blocking history write
      }
    }

    window.setTimeout(() => setDownloadProgress(null), 2000);
  };

  const handleSearchArchive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    setSearchError('');
    try {
      const params = new URLSearchParams({ q: searchQuery.trim() });
      if (mediaFilter) params.set('mediaType', mediaFilter);
      const res = await fetch(`/api/downloads/search?${params.toString()}`);
      const data = (await res.json()) as { items?: ArchiveResult[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Search failed.');
      setSearchResults(data.items || []);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Archive search failed.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <section className="rounded-2xl neon-panel bg-gradient-to-br from-[#090F22] via-[#0B122B] to-[#130B29] p-6 sm:p-8 space-y-5">
        <div className="space-y-1.5">
          <p className="text-xs font-mono tracking-wider text-[#00F0FF]">BWD-XMD DOWNLOAD CENTRE</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Authorized Media & Document Downloader
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl">
            Inspect direct public video, audio, image, and PDF URLs or search verified public-domain collections. Optimized for direct Android and mobile device storage without bypassing DRM or copyright protections.
          </p>
        </div>

        {/* Direct URL Inspector */}
        <form onSubmit={(e) => void handleInspect(e)} className="flex flex-col sm:flex-row gap-3">
          <input
            type="url"
            required
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="Paste direct public media URL (e.g. https://.../sample.mp4, .mp3, .pdf, .jpg)"
            className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#040711] border border-[#00F0FF]/25 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#00F0FF]"
          />
          <button
            type="submit"
            disabled={inspecting}
            className="min-h-[46px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-sm hover:brightness-110 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            {inspecting ? 'Inspecting...' : 'Inspect & Prepare'}
          </button>
        </form>

        {inspectError && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{inspectError}</span>
          </div>
        )}

        {inspected && (
          <div className="p-5 rounded-xl bg-[#060913] border border-cyan-400/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 text-emerald-400 text-xs font-medium">
                <CheckCircle2 className="w-4 h-4" />
                Verified Public Asset
              </div>
              <p className="text-sm font-semibold text-white truncate">{inspected.fileName}</p>
              <p className="text-xs text-slate-400 font-mono tabular-nums">
                {inspected.contentType} · {formatBytes(inspected.sizeBytes)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleSaveToDevice(inspected)}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 font-semibold text-sm hover:from-cyan-300 hover:to-blue-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HardDriveDownload className="w-4 h-4" />
              Save to Device
            </button>
          </div>
        )}

        {downloadProgress !== null && (
          <div className="space-y-1.5">
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-cyan-400 transition-all duration-300"
                style={{ width: `${downloadProgress}%` }}
              />
            </div>
            <p className="text-xs text-cyan-300 tabular-nums">
              Download stream initiated ({downloadProgress}%)
            </p>
          </div>
        )}
      </section>

      {/* Public Domain Search */}
      <section className="rounded-2xl border border-[#00F0FF]/20 bg-[#090F22]/90 p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              Search Public-Domain Media (Internet Archive)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Discover legal public-domain videos, audio recordings, books, and historical photography.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#040711] border border-[#00F0FF]/20">
            {[
              { id: '', label: 'All' },
              { id: 'movies', label: 'Video' },
              { id: 'audio', label: 'Audio' },
              { id: 'texts', label: 'Docs' },
              { id: 'image', label: 'Images' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMediaFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  mediaFilter === tab.id
                    ? 'bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={(e) => void handleSearchArchive(e)} className="flex gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search public-domain films, jazz, space audio, or textbooks..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-400"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white/10 border border-white/15 text-sm font-medium text-white hover:bg-white/15 whitespace-nowrap cursor-pointer"
          >
            {searching ? 'Searching...' : 'Search'}
          </button>
        </form>

        {searchError && <p className="text-xs text-rose-400">{searchError}</p>}

        {searchResults.length > 0 && (
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
            {searchResults.map((item) => {
              const Icon =
                item.mediaType === 'video'
                  ? Film
                  : item.mediaType === 'audio'
                    ? Music
                    : item.mediaType === 'image'
                      ? ImageIcon
                      : FileText;
              return (
                <article
                  key={item.id}
                  className="p-4 rounded-xl bg-[#060913] border border-white/10 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-cyan-300">
                      <span className="inline-flex items-center gap-1.5 capitalize">
                        <Icon className="w-3.5 h-3.5" />
                        {item.mediaType}
                      </span>
                      <span className="text-slate-400 truncate max-w-[140px]">{item.creator}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-white line-clamp-1">{item.title}</h3>
                    <p className="text-xs text-slate-400 line-clamp-2">{item.description}</p>
                  </div>
                  <a
                    href={item.archiveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200"
                  >
                    Open & Download Formats
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Download History */}
      <section className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-white">Download History</h2>
          <span className="text-xs text-slate-400 tabular-nums">{history.length} saved</span>
        </div>
        {history.length === 0 ? (
          <p className="text-xs text-slate-400">
            {user
              ? 'Files you download through the BWD-XMD Download Centre appear here.'
              : 'Sign in with Google to persist your download history across devices.'}
          </p>
        ) : (
          <div className="divide-y divide-white/10">
            {history.map((item) => (
              <div key={item.id} className="py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white truncate">{item.title}</p>
                  <p className="text-xs text-slate-400 font-mono tabular-nums truncate">
                    {item.format} · {item.fileSizeLabel} · {item.status}
                  </p>
                </div>
                <a
                  href={`/api/downloads/proxy?url=${encodeURIComponent(item.sourceUrl)}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs text-cyan-300 hover:bg-white/10 whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Again
                </a>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
