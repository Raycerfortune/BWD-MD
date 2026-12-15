import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  QrCode,
  Command,
  RefreshCw,
  ArrowRight,
  Mail,
  ShieldCheck,
  Sparkles,
  BookOpen,
  Lock,
} from 'lucide-react';
import bwdEmblem from '../assets/images/bwd_xmd_emblem_1797162346057.jpg';
import botHubImg from '../assets/images/whatsapp_bot_hub_1797162347514.jpg';
import type { NavSection } from './HomeView.tsx';

export interface BotV2StatusPayload {
  id: string;
  name: string;
  online: boolean;
  connectionStatus: 'online' | 'partial_ai_only' | 'offline';
  aiEngineOnline: boolean;
  whatsappBridgeOnline: boolean;
  cloudApiConfigured: boolean;
  reason: string;
  latencyMs: number | null;
  lastCheckedAt: string;
  publicRoute: string;
  preferredPublicUrl: string;
  livePublicUrl: string;
  supportedFeatures: string[];
  commandSummary: {
    total?: number;
    totalRegistered?: number;
    working?: number;
    workingCount?: number;
    requiresConfig?: number;
    requiresConfigCount?: number;
    categories?: number;
    categoriesCount?: number;
  };
  missingEnv: string[];
}

interface PublicBotLandingViewProps {
  standalone?: boolean;
  onNavigate: (section: NavSection) => void;
}

export const PublicBotLandingView: React.FC<PublicBotLandingViewProps> = ({
  standalone = false,
  onNavigate,
}) => {
  const [status, setStatus] = useState<BotV2StatusPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedLive, setCopiedLive] = useState(false);
  const [copiedPreferred, setCopiedPreferred] = useState(false);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/bots/v2/status');
      if (res.ok) {
        setStatus((await res.json()) as BotV2StatusPayload);
      }
    } catch {
      // ignore offline
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStatus();
  }, []);

  const currentBotUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/bot` : '/bot';
  const preferredBotUrl = status?.preferredPublicUrl || 'https://www.bwdoficialsite.com/bot';

  const totalCmds = status?.commandSummary.totalRegistered ?? status?.commandSummary.total ?? 560;
  const workingCmds = status?.commandSummary.workingCount ?? status?.commandSummary.working ?? 540;
  const catCount = status?.commandSummary.categoriesCount ?? status?.commandSummary.categories ?? 20;

  const copyText = async (text: string, which: 'live' | 'preferred') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'live') {
        setCopiedLive(true);
        window.setTimeout(() => setCopiedLive(false), 2000);
      } else {
        setCopiedPreferred(true);
        window.setTimeout(() => setCopiedPreferred(false), 2000);
      }
    } catch {
      // ignore clipboard errors
    }
  };

  const statusLabel = !status
    ? 'Checking...'
    : status.connectionStatus === 'online'
      ? 'WhatsApp Bridge & AI Online'
      : status.connectionStatus === 'partial_ai_only'
        ? 'BUSH BRAIN Online · Bridge Pending'
        : 'Offline';

  return (
    <div className={standalone ? 'min-h-screen bg-[#040711] text-slate-100' : ''}>
      {standalone && (
        <header className="sticky top-0 z-30 h-14 sm:h-16 bg-[#040711]/95 backdrop-blur-xl border-b border-[#00F0FF]/20 px-4 sm:px-8 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            BWD-XMD
          </button>
          <div className="hidden sm:flex items-center gap-6 text-sm text-slate-300">
            <button
              type="button"
              onClick={() => onNavigate('commands')}
              className="hover:text-[#00F0FF] cursor-pointer whitespace-nowrap"
            >
              Commands
            </button>
            <button
              type="button"
              onClick={() => onNavigate('pairing')}
              className="hover:text-[#00F0FF] cursor-pointer whitespace-nowrap"
            >
              Pairing
            </button>
            <button
              type="button"
              onClick={() => onNavigate('entertainment')}
              className="hover:text-[#00F0FF] cursor-pointer whitespace-nowrap"
            >
              Universal TV
            </button>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-xs hover:brightness-110 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Full Ecosystem
          </button>
        </header>
      )}

      <div className={standalone ? 'max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-8' : 'space-y-8 pb-12'}>
        {/* Hero Flagship Cyber-Command Card */}
        <section className="relative rounded-2xl neon-panel bg-gradient-to-br from-[#090F22] via-[#0B122B] to-[#130B29] overflow-hidden grid lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-8 p-6 sm:p-8 space-y-5 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-mono tracking-wider text-[#00F0FF]">
                  OFFICIAL PUBLIC BOT PORTAL · /bot · 0768832979
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                    status?.online
                      ? 'text-emerald-400'
                      : status?.aiEngineOnline
                        ? 'text-amber-300'
                        : 'text-rose-400'
                  }`}
                >
                  {status?.online ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  )}
                  {statusLabel}
                </span>
              </div>

              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl overflow-hidden border border-[#00F0FF]/50 shrink-0 bg-[#040711] shadow-lg shadow-cyan-500/20">
                  <img
                    src={bwdEmblem}
                    alt="BWD-XMD V2.0 Emblem"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div>
                  <h1 className="font-display text-2xl sm:text-4xl font-bold text-white tracking-tight">
                    BWD-XMD V2.0
                  </h1>
                  <p className="text-xs sm:text-sm text-cyan-200/85">
                    Developer: GEORGE BUSH · {totalCmds}+ Emoji Dot-Commands · WhatsApp: 0768832979
                  </p>
                </div>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
                {status?.reason ||
                  'Checking real-time BWD-XMD V2.0 WhatsApp bridge and BUSH BRAIN AI operational status...'}
              </p>
            </div>

            {/* Direct URL Copy Box */}
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-[#060913]/90 border border-white/10 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-400">Live Public Bot URL</p>
                  <p className="font-mono text-xs text-cyan-300 truncate">{currentBotUrl}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void copyText(currentBotUrl, 'live')}
                  className="p-2 rounded-lg bg-white/5 border border-white/10 text-slate-200 hover:text-cyan-300 shrink-0 cursor-pointer"
                  aria-label="Copy live bot URL"
                >
                  {copiedLive ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-[#060913]/90 border border-white/10 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-400">Canonical Custom Domain Link</p>
                  <p className="font-mono text-xs text-slate-200 truncate">{preferredBotUrl}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void copyText(preferredBotUrl, 'preferred')}
                  className="p-2 rounded-lg bg-white/5 border border-white/10 text-slate-200 hover:text-cyan-300 shrink-0 cursor-pointer"
                  aria-label="Copy canonical bot URL"
                >
                  {copiedPreferred ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('pairing')}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 font-semibold text-sm hover:from-cyan-300 hover:to-blue-400 cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
                Pair Device / Link Session
              </button>
              <button
                type="button"
                onClick={() => onNavigate('commands')}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-white/5 border border-white/15 text-sm font-medium text-white hover:bg-white/10 cursor-pointer"
              >
                <Command className="w-4 h-4 text-cyan-400" />
                Explore {totalCmds}+ Commands
              </button>
              <button
                type="button"
                onClick={() => void loadStatus()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh Status
              </button>
            </div>
          </div>

          <div className="lg:col-span-4 relative min-h-[220px]">
            <img
              src={botHubImg}
              alt="BWD-XMD V2.0 Server Cluster"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-l from-transparent to-[#090F22]/90" />
            <div className="absolute bottom-4 left-4 right-4 p-4 rounded-xl bg-[#040711]/90 border border-[#00F0FF]/30 space-y-1">
              <p className="text-xs text-slate-400 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#00F0FF]" />
                Linked-User Gate Active
              </p>
              <p className="font-mono text-xs text-[#00F0FF] tabular-nums">
                AI: {status?.aiEngineOnline ? 'ACTIVE' : 'OFF'} · Bridge:{' '}
                {status?.whatsappBridgeOnline ? `CONNECTED (${status.latencyMs ?? 0}ms)` : 'READY TO PAIR'}
              </p>
            </div>
          </div>
        </section>

        {/* Live Metrics */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: 'Registered Commands',
              value: `${totalCmds}+`,
              sub: `Emoji-indexed across ${catCount} categories`,
            },
            {
              label: 'Verified Live Handlers',
              value: String(workingCmds),
              sub: 'Immediate web & WhatsApp API execution',
            },
            {
              label: 'Smart Friendly Q&A',
              value: status?.aiEngineOnline ? 'ACTIVE' : 'READY',
              sub: 'Answers only reliable, answerable queries',
            },
            {
              label: 'Linked-User Guard',
              value: 'ENFORCED',
              sub: 'Blocks unlinked senders automatically',
            },
          ].map((m) => (
            <div key={m.label} className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-5 space-y-1">
              <p className="text-xs text-slate-400">{m.label}</p>
              <p className="font-mono text-2xl font-bold text-white tabular-nums">{m.value}</p>
              <p className="text-xs text-cyan-300 truncate">{m.sub}</p>
            </div>
          ))}
        </section>

        {/* Supported Features & Documentation */}
        <section className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              Supported Capabilities
            </h2>
            <ul className="space-y-2.5 text-sm text-slate-300">
              {(status?.supportedFeatures || [
                '560+ Categorized Emoji Dot-Prefix (.) Commands',
                'Smart, Friendly BUSH BRAIN Q&A (Answerable Questions Only)',
                'Strict Linked-User Gate (Unlinked Senders Blocked)',
                'WhatsApp Pairing Code & QR Session Handshake',
                'In-App Live TV, Cinema & Multi-Site Audio Hub',
              ]).map((feat) => (
                <li key={feat} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => onNavigate('ai')}
              className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-300 hover:text-cyan-200 pt-2 cursor-pointer"
            >
              Open BUSH BRAIN AI Workspace
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-cyan-400" />
              Quick Start & Linked Protection
            </h2>
            <ol className="space-y-2.5 text-xs sm:text-sm text-slate-300 list-decimal list-inside leading-relaxed">
              <li>
                Link your device in{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('pairing')}
                  className="text-cyan-300 underline cursor-pointer"
                >
                  WhatsApp Pairing
                </button>{' '}
                or inside the Command Hub to unlock command execution.
              </li>
              <li>
                Explore {totalCmds}+ emoji-indexed commands in the{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('commands')}
                  className="text-cyan-300 underline cursor-pointer"
                >
                  Command Registry
                </button>{' '}
                with prefix <span className="font-mono">.</span> (e.g. <span className="font-mono">.ping</span>, <span className="font-mono">.math</span>, <span className="font-mono">.qrcode</span>).
              </li>
              <li>
                Ask normal friendly questions anytime once linked—unlinked users are safely blocked from commanding the bot.
              </li>
            </ol>

            <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="inline-flex items-center gap-2 text-slate-300">
                <Mail className="w-4 h-4 text-[#00F0FF]" />
                Developer: <strong className="text-white">GEORGE BUSH</strong> · WhatsApp: <span className="font-mono text-[#00F0FF]">0768832979</span> · <span className="font-mono text-white">bushgeorge477@gmail.com</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-emerald-400">
                <ShieldCheck className="w-4 h-4" />
                Linked-User &amp; RBAC Enforced
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
