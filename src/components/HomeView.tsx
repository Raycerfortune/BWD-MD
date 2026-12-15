import React, { useMemo, useState } from 'react';
import {
  Search,
  Bot,
  Sparkles,
  Tv,
  Download,
  Share2,
  CreditCard,
  ArrowUpRight,
  CheckCircle2,
  AlertCircle,
  Megaphone,
  QrCode,
  ShieldCheck,
  Command,
  Globe,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import neonCityPreview from '../assets/images/colorful_neon_metropolis_1797242094716.jpg';
import type { AgentDefinition, BotSeedItem, ChannelItem } from '../data/seedCatalog.ts';

export type NavSection =
  | 'home'
  | 'login'
  | 'bots'
  | 'commands'
  | 'bot_public'
  | 'ai'
  | 'agents'
  | 'downloads'
  | 'entertainment'
  | 'pairing'
  | 'social'
  | 'payments'
  | 'dashboard'
  | 'support'
  | 'admin'
  | 'developer';

interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  priority: 'normal' | 'important' | 'maintenance';
  authorEmail: string;
}

interface HealthSummary {
  status: string;
  services: Record<string, string>;
}

interface HomeViewProps {
  onNavigate: (section: NavSection, extra?: { agentId?: string; channelId?: string }) => void;
  bots: BotSeedItem[];
  agents: AgentDefinition[];
  channels: ChannelItem[];
  announcements: AnnouncementItem[];
  health: HealthSummary | null;
  language: 'en' | 'sw' | 'fr';
}

const COPY = {
  en: {
    welcome: 'www.bwdoficialsite.com · Enterprise Digital Ecosystem',
    headline: 'Autonomous AI Intelligence, WhatsApp V2.0 & Global Live Media.',
    sub: 'Built by George Bush: deploy BUSH BRAIN with 12 specialized AI agents, operate BWD-XMD V2.0 WhatsApp automation across 550+ commands, stream Kenyan & global Free-to-Air television across 8 decoder lineups, and manage access seamlessly with Google or Email sign-in.',
    searchPlaceholder: 'Search bots, BUSH BRAIN agents, TV channels, or decoders...',
    payCta: 'Plans & Access Tiers',
    activeAccess: 'Pro Access Active',
  },
  sw: {
    welcome: 'www.bwdoficialsite.com · Mfumo Rasmi wa Kidijitali',
    headline: 'Akili Bandia, BWD-XMD V2.0 WhatsApp na TV ya Moja kwa Moja.',
    sub: 'Imeundwa na George Bush: tumia BUSH BRAIN na maajenti 12, endesha amri 550+ za WhatsApp V2.0, tazama TV ya bure kutoka Kenya na duniani, na ingia kwa urahisi kupitia Google au Barua Pepe.',
    searchPlaceholder: 'Tafuta boti, maajenti, chaneli za TV, au dekoda...',
    payCta: 'Mipango na Ufikiaji',
    activeAccess: 'Ufikiaji wa Pro Umewezeshwa',
  },
  fr: {
    welcome: 'www.bwdoficialsite.com · Écosystème Numérique Officiel',
    headline: 'Intelligence IA, Automatisation WhatsApp V2.0 & Médias en Direct.',
    sub: 'Conçu par George Bush : déployez BUSH BRAIN et ses 12 agents spécialisés, pilotez BWD-XMD V2.0 sur WhatsApp (550+ commandes), regardez la télévision en direct et connectez-vous via Google ou E-mail.',
    searchPlaceholder: 'Rechercher bots, agents IA, chaînes TV ou décodeurs...',
    payCta: 'Offres & Niveaux d’Accès',
    activeAccess: 'Accès Pro Actif',
  },
};

export const HomeView: React.FC<HomeViewProps> = ({
  onNavigate,
  bots,
  agents,
  channels,
  announcements,
  health,
  language,
}) => {
  const { user, isAdmin, isSubscriber, accessTierLabel, openLoginMenu } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const t = COPY[language] || COPY.en;

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;
    return {
      bots: bots.filter(
        (b) => b.name.toLowerCase().includes(q) || b.description.toLowerCase().includes(q),
      ),
      agents: agents.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.description.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q),
      ),
      channels: channels.filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          c.country.toLowerCase().includes(q),
      ),
    };
  }, [searchQuery, bots, agents, channels]);

  const serviceStatusRows = health
    ? [
        { label: 'BUSH BRAIN AI Engine', state: health.services.aiAssistant },
        { label: 'M-Pesa Daraja Gateway', state: health.services.mpesaDaraja },
        { label: 'WhatsApp Pairing Bridge', state: health.services.whatsappPairing },
        { label: 'Download & TV Proxy', state: health.services.downloadCentre },
      ]
    : [];

  return (
    <div className="space-y-10 pb-12">
      {/* Neon City Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl neon-panel bg-[#090F22]/90">
        <div className="grid lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <p className="text-xs font-medium tracking-wider text-[#00F0FF]">
                {t.welcome} · Powered by Bush
              </p>
              <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.1] text-balance">
                {t.headline}
              </h1>
              <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
                {t.sub}
              </p>
            </div>

            {/* Ecosystem Search */}
            <div className="space-y-4">
              <div className="relative max-w-xl">
                <Search className="w-4 h-4 text-[#00F0FF] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  aria-label="Search across BWD-XMD ecosystem"
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-[#040711]/90 border border-[#00F0FF]/25 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#00F0FF]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {!isSubscriber ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('payments')}
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-sm hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4" />
                    {t.payCta}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate('ai')}
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-sm hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    Launch BUSH BRAIN
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onNavigate('bot_public')}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#040711]/80 border border-[#00F0FF]/25 text-sm font-medium text-slate-100 hover:border-[#00F0FF]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Bot className="w-4 h-4 text-[#00F0FF]" />
                  BWD-XMD V2.0 (/bot)
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('entertainment')}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#040711]/80 border border-[#8B5CF6]/30 text-sm font-medium text-slate-100 hover:border-[#EC4899]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Tv className="w-4 h-4 text-[#EC4899]" />
                  Free Worldwide TV
                </button>

                {!user && (
                  <>
                    <button
                      type="button"
                      onClick={() => openLoginMenu('new_user')}
                      className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-white/5 border border-[#00F0FF]/35 text-sm font-medium text-slate-100 hover:bg-[#00F0FF]/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Sign In / Register
                    </button>
                    <button
                      type="button"
                      onClick={() => openLoginMenu('owner')}
                      className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#040711]/80 border border-[#8B5CF6]/40 text-sm font-medium text-slate-200 hover:border-[#00F0FF]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4 text-[#00F0FF]" />
                      Owner / Admin
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[260px] lg:min-h-full">
            <img
              src={neonCityPreview}
              alt="BWD-XMD Futuristic Colourful Neon Cyber City"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover saturate-125"
            />
            <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-l from-transparent via-[#090F22]/15 to-[#090F22]/85" />
            <div className="absolute bottom-4 left-4 right-4 p-4 rounded-xl bg-[#040711]/90 backdrop-blur-md border border-[#00F0FF]/25 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-slate-400">Account Tier</p>
                <p className="text-sm font-semibold text-white truncate">
                  {isAdmin
                    ? 'Premium · Owner & Admin Access'
                    : isSubscriber
                      ? `${accessTierLabel} · Active Subscriber`
                      : user
                        ? 'Basic · Standard Explorer'
                        : 'Basic · Guest Explorer'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="text-xs font-medium text-[#00F0FF] hover:text-cyan-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Dashboard
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Official Developer & WhatsApp Line */}
      <section className="rounded-2xl border border-[#00F0FF]/20 bg-[#090F22]/85 px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-slate-200">
          <span className="font-semibold text-[#00F0FF]">Developer: GEORGE BUSH</span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span className="font-mono text-white">WhatsApp / Phone: 0768832979 (+254768832979)</span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span className="font-mono text-slate-300">bushgeorge477@gmail.com</span>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('pairing')}
          className="text-xs font-semibold text-[#00F0FF] hover:text-[#EC4899] whitespace-nowrap cursor-pointer"
        >
          Link WhatsApp Session &rarr;
        </button>
      </section>

      {!user && (
        <section className="rounded-2xl border border-[#8B5CF6]/30 bg-gradient-to-r from-[#090F22]/95 via-[#0E1330]/95 to-[#160D2E]/95 px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="font-display text-base font-semibold text-white">
              Just Downloaded BWD-XMD? Open the New User Login Menu
            </p>
            <p className="text-xs text-slate-300">
              Set your display name &amp; language, claim 20 free BUSH BRAIN AI credits, and sync your account across mobile and desktop.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => openLoginMenu('new_user')}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-xs hover:brightness-110 whitespace-nowrap cursor-pointer"
            >
              Open Login Menu
            </button>
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#040711] border border-[#00F0FF]/25 text-xs font-medium text-slate-200 hover:border-[#00F0FF]/60 whitespace-nowrap cursor-pointer"
            >
              Full Login Page
            </button>
          </div>
        </section>
      )}

      {/* Live Ecosystem Search Results */}
      {searchResults && (
        <section className="rounded-2xl border border-cyan-400/30 bg-[#0B1222]/90 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">
              Search Results for &ldquo;{searchQuery}&rdquo;
            </h2>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs text-cyan-300 hover:underline cursor-pointer"
            >
              Clear Search
            </button>
          </div>
          <div className="grid md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-400">
                WhatsApp Bots ({searchResults.bots.length})
              </p>
              {searchResults.bots.slice(0, 4).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onNavigate('bots')}
                  className="w-full text-left p-3 rounded-xl bg-white/5 border border-white/10 hover:border-cyan-400/40 transition-colors cursor-pointer"
                >
                  <p className="text-sm font-medium text-white truncate">{b.name}</p>
                  <p className="text-xs text-slate-400 truncate">{b.integrationType}</p>
                </button>
              ))}
              {searchResults.bots.length === 0 && (
                <p className="text-xs text-slate-500">No matching bots found.</p>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-400">
                AI Agents ({searchResults.agents.length})
              </p>
              {searchResults.agents.slice(0, 4).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onNavigate('agents', { agentId: a.id })}
                  className="w-full text-left p-3 rounded-xl bg-white/5 border border-white/10 hover:border-cyan-400/40 transition-colors cursor-pointer"
                >
                  <p className="text-sm font-medium text-white truncate">{a.name}</p>
                  <p className="text-xs text-slate-400 truncate">{a.category}</p>
                </button>
              ))}
              {searchResults.agents.length === 0 && (
                <p className="text-xs text-slate-500">No matching agents found.</p>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-400">
                Channels & Media ({searchResults.channels.length})
              </p>
              {searchResults.channels.slice(0, 4).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onNavigate('entertainment', { channelId: c.id })}
                  className="w-full text-left p-3 rounded-xl bg-white/5 border border-white/10 hover:border-cyan-400/40 transition-colors cursor-pointer"
                >
                  <p className="text-sm font-medium text-white truncate">{c.title}</p>
                  <p className="text-xs text-slate-400 truncate">
                    {c.country} · {c.category}
                  </p>
                </button>
              ))}
              {searchResults.channels.length === 0 && (
                <p className="text-xs text-slate-500">No matching channels found.</p>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Quick-Access Ecosystem Modules */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-white">Quick-Access Ecosystem</h2>
          <span className="text-xs text-slate-400 tabular-nums">10 Core Services</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
          {[
            {
              id: 'ai' as const,
              title: 'BUSH BRAIN AI',
              desc: 'Core intelligent assistant with file analysis & coding',
              icon: Sparkles,
            },
            {
              id: 'agents' as const,
              title: 'BUSH BRAIN Agents',
              desc: `${agents.length} specialized agents including Coder, Security & Business`,
              icon: ShieldCheck,
            },
            {
              id: 'bots' as const,
              title: 'BWD-XMD WhatsApp Bots',
              desc: `Featured BWD-XMD V2.0 + ${bots.length} registered integrations`,
              icon: Bot,
            },
            {
              id: 'commands' as const,
              title: 'V2.0 Command Registry',
              desc: '550+ emoji-indexed .commands & friendly AI responder across 20 categories',
              icon: Command,
            },
            {
              id: 'bot_public' as const,
              title: 'Public /bot Portal',
              desc: 'Direct shareable BWD-XMD V2.0 landing page & live diagnostics',
              icon: Globe,
            },
            {
              id: 'pairing' as const,
              title: 'WhatsApp Pairing',
              desc: 'Country code selector, Pairing Code & QR Code linked sessions',
              icon: QrCode,
            },
            {
              id: 'entertainment' as const,
              title: 'Live TV, Cinema & Audio',
              desc: 'In-app Live TV, Cinejoy cinema & multi-site radio/music streaming',
              icon: Tv,
            },
            {
              id: 'downloads' as const,
              title: 'Download Centre',
              desc: 'Public-domain media search & direct mobile downloads',
              icon: Download,
            },
            {
              id: 'social' as const,
              title: 'Social Media Hub',
              desc: 'Target followers, likes, views & comments via public @username',
              icon: Share2,
            },
            {
              id: 'payments' as const,
              title: 'Basic · Pro · Premium',
              desc: 'Basic & Pro access tiers, plus Admin & Owner exclusive Premium tier',
              icon: CreditCard,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="group text-left p-5 rounded-2xl bg-[#090F22]/90 border border-[#00F0FF]/15 hover:border-[#00F0FF]/55 hover:shadow-[0_0_24px_rgba(0,240,255,0.12)] transition-all flex flex-col justify-between gap-4 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#00F0FF]/15 to-[#8B5CF6]/15 border border-[#00F0FF]/30 flex items-center justify-center text-[#00F0FF]">
                    <Icon className="w-5 h-5" />
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-[#00F0FF] transition-colors" />
                </div>
                <div>
                  <h3 className="font-display text-base font-semibold text-white">{item.title}</h3>
                  <p className="mt-1 text-xs text-slate-400 leading-relaxed">{item.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Access Tiers Overview (No Prices Displayed — Premium Admin/Owner Only) */}
      <section className="rounded-2xl neon-panel bg-[#090F22]/90 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">BWD-XMD Access Tiers</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Clean tier structure across the ecosystem. Premium controls are reserved exclusively for Admins &amp; Owner.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('payments')}
            className="text-xs font-medium text-[#00F0FF] hover:text-cyan-200 cursor-pointer"
          >
            Open Tier Access &rarr;
          </button>
        </div>
        <div className="grid md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-white/10 bg-[#040711] p-5 space-y-2">
            <p className="font-display text-base font-bold text-white">Basic</p>
            <p className="text-xs text-[#00F0FF]">Open Ecosystem Explorer</p>
            <p className="text-xs text-slate-300 leading-relaxed">
              Includes Free Worldwide Live TV, Audio &amp; Music Hub, Public AI Agents, and core BWD-XMD V2.0 tools.
            </p>
          </div>
          <div className="rounded-xl border border-[#00F0FF]/35 bg-[#040711] p-5 space-y-2">
            <p className="font-display text-base font-bold text-white">Pro</p>
            <p className="text-xs text-[#00F0FF]">Full Subscriber Workspace</p>
            <p className="text-xs text-slate-300 leading-relaxed">
              Unlocks specialized BUSH BRAIN AI agents, extended WhatsApp pairing &amp; subscriber bot commands, and priority TV listings.
            </p>
          </div>
          <div className="rounded-xl border border-[#8B5CF6]/45 bg-[#040711] p-5 space-y-2">
            <p className="font-display text-base font-bold text-white">Premium</p>
            <p className="text-xs text-[#EC4899]">Admin &amp; Owner Exclusive</p>
            <p className="text-xs text-slate-300 leading-relaxed">
              {isAdmin
                ? 'Active on your verified Admin / Owner account — unrestricted system controls and unlimited AI execution.'
                : 'Strictly restricted to verified BWD-XMD Administrators and Owner.'}
            </p>
          </div>
        </div>
      </section>

      {/* Featured AI Agents & Featured Bots Split */}
      <section className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Featured AI Agents</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Specialized assistants configured in the BWD-XMD Marketplace
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('agents')}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap cursor-pointer"
            >
              View All ({agents.length})
            </button>
          </div>
          <div className="divide-y divide-white/10">
            {agents.slice(0, 4).map((agent) => (
              <div key={agent.id} className="py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white truncate">{agent.name}</p>
                  <p className="text-xs text-slate-400 truncate">
                    {agent.category} · {agent.tierRequired} Tier · {agent.dailyLimit}/day
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('agents', { agentId: agent.id })}
                  className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs font-medium text-slate-200 hover:border-cyan-400/40 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">WhatsApp Bot Centre</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Existing Google AI Studio bots & API integrations
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('bots')}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap cursor-pointer"
            >
              Manage Bots
            </button>
          </div>
          {bots.length > 0 ? (
            <div className="divide-y divide-white/10">
              {bots.slice(0, 4).map((bot) => (
                <div key={bot.id} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{bot.name}</p>
                    <p className="text-xs text-slate-400 truncate">
                      {bot.integrationType.replace(/_/g, ' ')} · {bot.connectionStatus}
                    </p>
                  </div>
                  <a
                    href={bot.accessUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 whitespace-nowrap shrink-0"
                  >
                    Launch
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-6 space-y-3">
              <p className="text-sm text-slate-300">
                No WhatsApp bots registered yet. Administrators can connect existing Google AI Studio bots in seconds.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('bots')}
                className="px-4 py-2 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 transition-colors cursor-pointer"
              >
                Open Bot Integration Manager
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Announcements & System Health */}
      <section className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Megaphone className="w-4 h-4 text-cyan-400" />
            <h2 className="font-display text-lg font-semibold text-white">Latest Announcements</h2>
          </div>
          <div className="divide-y divide-white/10">
            {announcements.map((item) => (
              <article key={item.id} className="py-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                  <span className="text-xs text-cyan-300 capitalize">{item.priority}</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{item.body}</p>
              </article>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">System Status</h2>
            <button
              type="button"
              onClick={() => onNavigate('support')}
              className="text-xs text-cyan-300 hover:underline cursor-pointer"
            >
              Full Status
            </button>
          </div>
          <div className="divide-y divide-white/10">
            {serviceStatusRows.map((row) => {
              const isOk = row.state === 'operational' || row.state.startsWith('configured');
              return (
                <div key={row.label} className="py-3 flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-300">{row.label}</span>
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                      isOk ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    {isOk ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5" />
                    )}
                    {row.state.replace(/_/g, ' ')}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
