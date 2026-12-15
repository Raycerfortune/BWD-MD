import React, { useEffect, useState } from 'react';
import {
  Share2,
  Plus,
  ShieldCheck,
  Trash2,
  Sparkles,
  Users,
  Heart,
  Eye,
  MessageCircle,
  CheckCircle2,
  Clock,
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
import { db, getAuthHeaders } from '../lib/firebase.ts';
import { OperationType, handleFirestoreError } from '../lib/firestoreError.ts';
import { useAuth } from '../context/AuthContext.tsx';

type MetricType = 'followers' | 'likes' | 'views' | 'comments';

interface CampaignItem {
  id: string;
  platform: 'instagram' | 'facebook' | 'tiktok' | 'youtube' | 'x' | 'threads';
  handleOrUrl: string;
  objective:
    | 'reach'
    | 'video_views'
    | 'engagement'
    | 'authentic_followers'
    | 'profile_visits'
    | 'post_promotion'
    | 'analytics';
  metricType?: MetricType;
  targetCount?: number;
  currentCount?: number;
  targetAudience: string;
  durationDays: number;
  budgetKes: number;
  status: 'draft' | 'pending_oauth' | 'active' | 'paused' | 'completed';
  notes?: string;
}

interface SocialStatusPayload {
  metaConnected: boolean;
  tiktokConnected: boolean;
  youtubeConnected: boolean;
  xConnected: boolean;
  passwordRequired: boolean;
}

const METRIC_OPTIONS: Array<{
  id: MetricType;
  label: string;
  objective: CampaignItem['objective'];
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'followers', label: 'Followers', objective: 'authentic_followers', icon: Users },
  { id: 'likes', label: 'Likes', objective: 'engagement', icon: Heart },
  { id: 'views', label: 'Views', objective: 'video_views', icon: Eye },
  { id: 'comments', label: 'Comments', objective: 'post_promotion', icon: MessageCircle },
];

export const SocialMediaHubView: React.FC = () => {
  const { user, firebaseUser, openLoginMenu } = useAuth();
  const [campaigns, setCampaigns] = useState<CampaignItem[]>([]);
  const [platform, setPlatform] = useState<CampaignItem['platform']>('instagram');
  const [handleOrUrl, setHandleOrUrl] = useState('');
  const [metricType, setMetricType] = useState<MetricType>('followers');
  const [targetCount, setTargetCount] = useState(5000);
  const [targetAudience, setTargetAudience] = useState('');
  const [durationDays, setDurationDays] = useState(14);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [apiStatus, setApiStatus] = useState<SocialStatusPayload | null>(null);
  const [strategyByCampaign, setStrategyByCampaign] = useState<Record<string, string>>({});
  const [strategyLoadingId, setStrategyLoadingId] = useState<string | null>(null);

  useEffect(() => {
    const loadStatus = async () => {
      try {
        const res = await fetch('/api/social/status');
        if (res.ok) setApiStatus((await res.json()) as SocialStatusPayload);
      } catch {
        // ignore offline
      }
    };
    void loadStatus();
  }, []);

  useEffect(() => {
    if (!user) {
      setCampaigns([]);
      return;
    }
    if (!firebaseUser) {
      try {
        const raw = localStorage.getItem(`bwd_local_social_${user.uid}`);
        setCampaigns(raw ? (JSON.parse(raw) as CampaignItem[]) : []);
      } catch {
        setCampaigns([]);
      }
      return;
    }
    const loadCampaigns = async () => {
      try {
        const q = query(
          collection(db, 'social_campaigns'),
          where('ownerUid', '==', user.uid),
          orderBy('updatedAt', 'desc'),
          limit(25),
        );
        const snap = await getDocs(q);
        setCampaigns(snap.docs.map((d) => d.data() as CampaignItem));
      } catch {
        // Ignore on empty/index build
      }
    };
    void loadCampaigns();
  }, [user, firebaseUser]);

  const isPlatformApiConnected = (plat: CampaignItem['platform']): boolean => {
    if (!apiStatus) return false;
    if (plat === 'instagram' || plat === 'facebook' || plat === 'threads') return apiStatus.metaConnected;
    if (plat === 'tiktok') return apiStatus.tiktokConnected;
    if (plat === 'youtube') return apiStatus.youtubeConnected;
    if (plat === 'x') return apiStatus.xConnected;
    return false;
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openLoginMenu('new_user');
      return;
    }
    setSaving(true);
    const id = `cmp-${Date.now().toString(36)}`;
    const selectedMetric = METRIC_OPTIONS.find((m) => m.id === metricType) || METRIC_OPTIONS[0];
    const cleanHandle = handleOrUrl.trim().startsWith('http')
      ? handleOrUrl.trim()
      : `@${handleOrUrl.trim().replace(/^@+/, '')}`;

    const connected = isPlatformApiConnected(platform);
    const item: CampaignItem = {
      id,
      platform,
      handleOrUrl: cleanHandle,
      objective: selectedMetric.objective,
      metricType,
      targetCount: Math.max(10, Number(targetCount) || 1000),
      currentCount: 0,
      targetAudience: targetAudience.trim(),
      durationDays: Math.max(1, Number(durationDays) || 14),
      budgetKes: 0,
      status: connected ? 'active' : 'pending_oauth',
      notes: notes.trim(),
    };

    try {
      if (firebaseUser) {
        await setDoc(doc(db, 'social_campaigns', id), {
          ...item,
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const nextList = [item, ...campaigns].slice(0, 25);
        localStorage.setItem(`bwd_local_social_${user.uid}`, JSON.stringify(nextList));
      }
      setCampaigns((prev) => [item, ...prev]);
      setHandleOrUrl('');
      setTargetAudience('');
      setNotes('');
    } catch (err) {
      if (firebaseUser) {
        handleFirestoreError(err, OperationType.CREATE, `social_campaigns/${id}`);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (firebaseUser) {
      await deleteDoc(doc(db, 'social_campaigns', id));
    } else if (user) {
      const nextList = campaigns.filter((c) => c.id !== id);
      localStorage.setItem(`bwd_local_social_${user.uid}`, JSON.stringify(nextList));
    }
    setCampaigns((prev) => prev.filter((c) => c.id !== id));
  };

  const handleGenerateStrategy = async (c: CampaignItem) => {
    setStrategyLoadingId(c.id);
    try {
      const headers = user ? await getAuthHeaders() : {};
      const metricLabel = c.metricType || 'engagement';
      const target = c.targetCount || 1000;
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          prompt: `Build a real, ethical, organic + official ad growth plan for ${c.platform} account "${c.handleOrUrl}" targeting +${target.toLocaleString()} ${metricLabel} over ${c.durationDays} days. Audience: ${c.targetAudience}. Provide 4 specific content/hashtag/posting tactics with zero fake engagement.`,
          systemInstruction:
            'You are BUSH BRAIN Social Strategist. Provide practical, policy-compliant growth tactics without recommending bots or fake clicks.',
        }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      setStrategyByCampaign((prev) => ({
        ...prev,
        [c.id]: data.text || data.error || 'Unable to generate strategy right now.',
      }));
    } finally {
      setStrategyLoadingId(null);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <section className="rounded-2xl neon-panel bg-gradient-to-br from-[#090F22] via-[#0B122B] to-[#130B29] p-6 sm:p-8 space-y-4">
        <div className="space-y-1.5">
          <p className="text-xs font-mono tracking-wider text-[#00F0FF]">
            BWD-XMD SOCIAL MEDIA BOOST · ZERO PASSWORD REQUIRED
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Social Boost Target System
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl">
            Enter only your public <span className="font-mono text-[#00F0FF]">@username</span> and choose your boost target (<strong className="text-white">Followers, Likes, Views, or Comments</strong>). We never ask for passwords and never fabricate fake engagement numbers.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {[
            { name: 'Meta (IG / FB / Threads)', connected: Boolean(apiStatus?.metaConnected) },
            { name: 'TikTok Creator / Ads API', connected: Boolean(apiStatus?.tiktokConnected) },
            { name: 'YouTube Data API', connected: Boolean(apiStatus?.youtubeConnected) },
            { name: 'X Official API', connected: Boolean(apiStatus?.xConnected) },
          ].map((provider) => (
            <div
              key={provider.name}
              className="p-3 rounded-xl bg-[#040711]/90 border border-[#00F0FF]/15 flex items-center justify-between gap-2"
            >
              <span className="text-slate-300 truncate">{provider.name}</span>
              <span
                className={`inline-flex items-center gap-1 font-medium shrink-0 ${
                  provider.connected ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                {provider.connected ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" /> Connected
                  </>
                ) : (
                  <>
                    <Clock className="w-3.5 h-3.5" /> OAuth Pending
                  </>
                )}
              </span>
            </div>
          ))}
        </div>

        <div className="p-4 rounded-xl bg-[#060913] border border-cyan-400/20 flex items-start gap-3 text-xs text-slate-300">
          <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
          <span>
            Authentic Policy: Zero account passwords are requested. Targets sync with your main account automatically once official OAuth / Ad API keys for that platform are connected on the server; until then, targets are queued honestly in <strong>Pending OAuth</strong> with real BUSH BRAIN organic growth plans.
          </span>
        </div>
      </section>

      <div className="grid lg:grid-cols-12 gap-6">
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="lg:col-span-5 rounded-2xl border border-[#00F0FF]/20 bg-[#090F22]/90 p-6 space-y-4 h-fit"
        >
          <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#00F0FF]" />
            Set Username &amp; Boost Target
          </h2>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">Platform</label>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value as CampaignItem['platform'])}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#040711] border border-[#00F0FF]/20 text-sm text-white"
            >
              <option value="instagram">Instagram</option>
              <option value="tiktok">TikTok</option>
              <option value="youtube">YouTube</option>
              <option value="facebook">Facebook</option>
              <option value="x">X (Twitter)</option>
              <option value="threads">Threads</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">
              Public @Username (No Password Ever Asked)
            </label>
            <input
              required
              value={handleOrUrl}
              onChange={(e) => setHandleOrUrl(e.target.value)}
              placeholder="@yourusername"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#040711] border border-[#00F0FF]/20 font-mono text-sm text-white focus:outline-none focus:border-[#00F0FF]"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">Select Target Metric</label>
            <div className="grid grid-cols-2 gap-2">
              {METRIC_OPTIONS.map((m) => {
                const Icon = m.icon;
                const active = metricType === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMetricType(m.id)}
                    className={`flex items-center justify-center gap-2 min-h-[44px] px-3 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] border-transparent'
                        : 'bg-[#040711] border-white/15 text-slate-300 hover:text-white hover:border-[#00F0FF]/40'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">
                Target {METRIC_OPTIONS.find((m) => m.id === metricType)?.label}
              </label>
              <input
                type="number"
                required
                min={10}
                max={100000000}
                value={targetCount}
                onChange={(e) => setTargetCount(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#040711] border border-[#00F0FF]/20 font-mono text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">Duration (Days)</label>
              <input
                type="number"
                required
                min={1}
                max={365}
                value={durationDays}
                onChange={(e) => setDurationDays(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#040711] border border-[#00F0FF]/20 font-mono text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">Target Audience / Niche</label>
            <input
              required
              minLength={3}
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              placeholder="e.g. Tech creators & music fans in East Africa"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#040711] border border-[#00F0FF]/20 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">Post Link or Notes (Optional)</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Specific post/reel focus or campaign notes"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#040711] border border-[#00F0FF]/20 text-sm text-white"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[44px] py-2.5 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-sm hover:brightness-110 disabled:opacity-50 cursor-pointer"
          >
            {user ? (saving ? 'Saving Target...' : 'Queue Authentic Boost Target') : 'Sign In to Add Target'}
          </button>
        </form>

        <div className="lg:col-span-7 rounded-2xl border border-[#00F0FF]/20 bg-[#090F22]/90 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
              <Share2 className="w-4 h-4 text-[#00F0FF]" />
              Active &amp; Queued Targets ({campaigns.length})
            </h2>
          </div>

          {!user ? (
            <p className="text-sm text-slate-400">Sign in to manage your @username targets and sync OAuth status.</p>
          ) : campaigns.length === 0 ? (
            <p className="text-sm text-slate-400">
              No targets queued yet. Enter your @username and pick Followers, Likes, Views, or Comments to start.
            </p>
          ) : (
            <div className="divide-y divide-white/10">
              {campaigns.map((c) => {
                const metric = c.metricType || 'followers';
                const target = c.targetCount ?? 0;
                const current = c.currentCount ?? 0;
                const connected = isPlatformApiConnected(c.platform);

                return (
                  <article key={c.id} className="py-4 space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="text-cyan-300 font-semibold capitalize">{c.platform}</span>
                          <span className="text-slate-500">·</span>
                          <span className={connected ? 'text-emerald-400' : 'text-amber-300'}>
                            {connected ? 'Official API Synced' : 'Pending Official OAuth Sync'}
                          </span>
                        </div>
                        <h3 className="font-mono text-sm font-bold text-white truncate">{c.handleOrUrl}</h3>
                        <p className="text-xs text-slate-300">
                          Target: <strong className="text-white tabular-nums">+{target.toLocaleString()}</strong>{' '}
                          <span className="capitalize">{metric}</span> · {c.durationDays} days · {c.targetAudience}
                        </p>
                        <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                          Verified Delivered: {current.toLocaleString()} / {target.toLocaleString()} {metric}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleGenerateStrategy(c)}
                          disabled={strategyLoadingId === c.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/15 text-xs text-cyan-300 hover:bg-white/10 cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          {strategyLoadingId === c.id ? 'Drafting...' : 'AI Strategy'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(c.id)}
                          aria-label="Delete target"
                          className="p-2 rounded-lg bg-white/5 border border-white/10 text-slate-400 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {strategyByCampaign[c.id] && (
                      <div className="p-3.5 rounded-xl bg-[#060913] border border-cyan-400/25 text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
                        {strategyByCampaign[c.id]}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
