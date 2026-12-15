import React, { useCallback, useEffect, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db } from './lib/firebase.ts';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { IntroSplash } from './components/IntroSplash.tsx';
import { EcosystemLayout } from './components/EcosystemLayout.tsx';
import { HomeView, type NavSection } from './components/HomeView.tsx';
import { WhatsAppBotsView } from './components/WhatsAppBotsView.tsx';
import { AIAssistantView } from './components/AIAssistantView.tsx';
import { DownloadCentreView } from './components/DownloadCentreView.tsx';
import { EntertainmentView } from './components/EntertainmentView.tsx';
import { WhatsAppPairingView } from './components/WhatsAppPairingView.tsx';
import { SocialMediaHubView } from './components/SocialMediaHubView.tsx';
import { PaymentView } from './components/PaymentView.tsx';
import { UserDashboardView } from './components/UserDashboardView.tsx';
import { AdminPanelView } from './components/AdminPanelView.tsx';
import { CommandRegistryView } from './components/CommandRegistryView.tsx';
import { PublicBotLandingView } from './components/PublicBotLandingView.tsx';
import { LoginMenu } from './components/LoginMenu.tsx';
import { DevWorkbenchView } from './components/DevWorkbenchView.tsx';
import { CommandPalette } from './components/CommandPalette.tsx';
import {
  DEFAULT_AGENTS,
  DEFAULT_ANNOUNCEMENTS,
  DEFAULT_CHANNELS,
  type AgentDefinition,
  type BotSeedItem,
  type ChannelItem,
} from './data/seedCatalog.ts';

interface AnnouncementData {
  id: string;
  title: string;
  body: string;
  priority: 'normal' | 'important' | 'maintenance';
  isPublished: boolean;
  authorEmail: string;
}

function isBotPathname(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.replace(/\/+$/, '') === '/bot';
}

function EcosystemAppInner() {
  const { isAdmin, platformConfig, user, firebaseUser, openLoginMenu } = useAuth();
  const [standaloneBotRoute, setStandaloneBotRoute] = useState<boolean>(() => isBotPathname());
  const [showIntro, setShowIntro] = useState(() => !isBotPathname());
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<NavSection>(() =>
    isBotPathname() ? 'bot_public' : 'home',
  );
  const [selectedAgentId, setSelectedAgentId] = useState<string | undefined>(undefined);
  const [selectedChannelId, setSelectedChannelId] = useState<string | undefined>(undefined);

  const [bots, setBots] = useState<BotSeedItem[]>([]);
  const [agents, setAgents] = useState<AgentDefinition[]>(DEFAULT_AGENTS);
  const [channels, setChannels] = useState<ChannelItem[]>(DEFAULT_CHANNELS);
  const [announcements, setAnnouncements] = useState<AnnouncementData[]>(DEFAULT_ANNOUNCEMENTS);
  const [health, setHealth] = useState<{
    status: string;
    uptimeSeconds?: number;
    services: Record<string, string>;
  } | null>(null);

  const [language, setLanguage] = useState<'en' | 'sw' | 'fr'>(() => {
    try {
      const saved = localStorage.getItem('bwd_xmd_lang');
      return saved === 'sw' || saved === 'fr' ? saved : 'en';
    } catch {
      return 'en';
    }
  });
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    try {
      return localStorage.getItem('bwd_xmd_reduced_motion') === 'true';
    } catch {
      return false;
    }
  });
  const [highContrast, setHighContrast] = useState<boolean>(() => {
    try {
      return localStorage.getItem('bwd_xmd_high_contrast') === 'true';
    } catch {
      return false;
    }
  });

  // Capture legitimate referral query parameter and sync browser history for /bot
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref');
    if (ref && /^[a-zA-Z0-9_-]{4,24}$/.test(ref)) {
      localStorage.setItem('bwd_xmd_ref', ref);
    }
    const handlePopState = () => {
      const onBot = isBotPathname();
      setStandaloneBotRoute(onBot);
      if (onBot) setActiveSection('bot_public');
      else if (activeSection === 'bot_public') setActiveSection('home');
    };
    window.addEventListener('popstate', handlePopState);
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeSection]);

  // Apply accessibility classes
  useEffect(() => {
    document.documentElement.classList.toggle('reduced-motion', reducedMotion);
    localStorage.setItem('bwd_xmd_reduced_motion', String(reducedMotion));
  }, [reducedMotion]);

  useEffect(() => {
    document.documentElement.classList.toggle('high-contrast', highContrast);
    localStorage.setItem('bwd_xmd_high_contrast', String(highContrast));
  }, [highContrast]);

  useEffect(() => {
    document.title =
      activeSection === 'bot_public' || standaloneBotRoute
        ? 'www.bwdoficialsite.com/bot | BWD-XMD V2.0'
        : 'www.bwdoficialsite.com | BWD-XMD Official Site';
  }, [activeSection, standaloneBotRoute]);

  // Fetch live backend system health
  useEffect(() => {
    const fetchHealth = async () => {
      try {
        const res = await fetch('/api/health');
        if (res.ok) setHealth(await res.json());
      } catch {
        // ignore offline
      }
    };
    void fetchHealth();
  }, []);

  // Live Firestore subscriptions for bots, agents, channels, announcements
  useEffect(() => {
    const unsubBots = onSnapshot(
      query(collection(db, 'whatsapp_bots'), limit(50)),
      (snap) => {
        setBots(snap.docs.map((d) => d.data() as BotSeedItem));
      },
      () => {
        // Public query filtered by rules when signed out
      },
    );

    const unsubAgents = onSnapshot(
      query(collection(db, 'ai_agents'), limit(60)),
      (snap) => {
        if (!snap.empty) {
          const custom = snap.docs.map((d) => d.data() as AgentDefinition);
          const mergedMap = new Map<string, AgentDefinition>();
          for (const a of DEFAULT_AGENTS) mergedMap.set(a.id, a);
          for (const c of custom) mergedMap.set(c.id, c);
          setAgents(Array.from(mergedMap.values()));
        }
      },
      () => {
        // Keep DEFAULT_AGENTS fallback
      },
    );

    const unsubChannels = onSnapshot(
      query(collection(db, 'channels'), limit(100)),
      (snap) => {
        if (!snap.empty) {
          const stored = snap.docs.map((d) => d.data() as ChannelItem);
          const mergedMap = new Map<string, ChannelItem>();
          for (const c of DEFAULT_CHANNELS) mergedMap.set(c.id, c);
          for (const s of stored) {
            const existing = mergedMap.get(s.id);
            if (existing) {
              mergedMap.set(s.id, {
                ...s,
                accessTier: 'free',
                decoders: existing.decoders || s.decoders,
                streamUrl: s.streamUrl || existing.streamUrl,
                embedUrl: existing.embedUrl || s.embedUrl,
                playbackMode: existing.streamUrl || existing.embedUrl ? existing.playbackMode : s.playbackMode,
                streamType: existing.streamUrl || existing.embedUrl ? existing.streamType : s.streamType,
              });
            } else {
              mergedMap.set(s.id, { ...s, accessTier: 'free' });
            }
          }
          setChannels(Array.from(mergedMap.values()));
        }
      },
      () => {
        // Keep DEFAULT_CHANNELS fallback
      },
    );

    const unsubAnn = onSnapshot(
      query(collection(db, 'announcements'), limit(20)),
      (snap) => {
        if (!snap.empty) {
          setAnnouncements(snap.docs.map((d) => d.data() as AnnouncementData));
        }
      },
      () => {
        // Keep DEFAULT_ANNOUNCEMENTS fallback
      },
    );

    return () => {
      unsubBots();
      unsubAgents();
      unsubChannels();
      unsubAnn();
    };
  }, []);

  // Seed default announcements/config once when admin first visits
  useEffect(() => {
    if (!isAdmin || !user || !firebaseUser) return;
    const seededKey = 'bwd_xmd_admin_seeded_v1';
    if (localStorage.getItem(seededKey) === 'true') return;
    localStorage.setItem(seededKey, 'true');

    const seedDefaults = async () => {
      try {
        await setDoc(
          doc(db, 'announcements', DEFAULT_ANNOUNCEMENTS[0].id),
          {
            ...DEFAULT_ANNOUNCEMENTS[0],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
      } catch {
        // non-blocking
      }
    };
    void seedDefaults();
  }, [isAdmin, user, firebaseUser]);

  const handleNavigate = (section: NavSection, extra?: { agentId?: string; channelId?: string }) => {
    setSelectedAgentId(extra?.agentId);
    setSelectedChannelId(extra?.channelId);
    setActiveSection(section);
    setStandaloneBotRoute(false);
    if (section === 'bot_public') {
      if (window.location.pathname !== '/bot') {
        window.history.pushState({}, '', '/bot');
      }
    } else if (window.location.pathname === '/bot') {
      window.history.pushState({}, '', '/');
    }
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  const handleIntroComplete = useCallback(() => {
    setShowIntro(false);
  }, []);

  if (platformConfig.maintenanceMode && !isAdmin) {
    return (
      <div className="min-h-screen bg-[#040711] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-[#090F22] border border-[#00F0FF]/25 p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-white">BWD-XMD Maintenance</h1>
          <p className="text-sm text-slate-300">{platformConfig.maintenanceMessage}</p>
          <button
            type="button"
            onClick={() => openLoginMenu('owner')}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-xs cursor-pointer"
          >
            Administrator Sign In
          </button>
        </div>
      </div>
    );
  }

  if (standaloneBotRoute && activeSection === 'bot_public') {
    return <PublicBotLandingView standalone onNavigate={handleNavigate} />;
  }

  return (
    <>
      {showIntro && <IntroSplash onComplete={handleIntroComplete} />}
      <EcosystemLayout
        activeSection={activeSection}
        onNavigate={handleNavigate}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        announcementsCount={announcements.length}
        announcements={announcements}
      >
        {activeSection === 'home' && (
          <HomeView
            onNavigate={handleNavigate}
            bots={bots}
            agents={agents}
            channels={channels}
            announcements={announcements}
            health={health}
            language={language}
          />
        )}
        {activeSection === 'login' && (
          <LoginMenu
            variant="page"
            onNavigate={handleNavigate}
            onLanguageSync={(lang) => {
              setLanguage(lang);
              localStorage.setItem('bwd_xmd_lang', lang);
            }}
          />
        )}
        {activeSection === 'bots' && (
          <WhatsAppBotsView bots={bots} onNavigate={handleNavigate} />
        )}
        {activeSection === 'commands' && <CommandRegistryView />}
        {activeSection === 'bot_public' && (
          <PublicBotLandingView onNavigate={handleNavigate} />
        )}
        {(activeSection === 'ai' || activeSection === 'agents') && (
          <AIAssistantView
            mode={activeSection === 'agents' ? 'agents' : 'assistant'}
            agents={agents}
            initialAgentId={selectedAgentId}
            onUpgradeClick={() => handleNavigate('payments')}
          />
        )}
        {activeSection === 'downloads' && <DownloadCentreView />}
        {activeSection === 'entertainment' && (
          <EntertainmentView
            channels={channels}
            initialChannelId={selectedChannelId}
            onNavigate={handleNavigate}
          />
        )}
        {activeSection === 'pairing' && <WhatsAppPairingView />}
        {activeSection === 'social' && <SocialMediaHubView />}
        {activeSection === 'payments' && <PaymentView />}
        {(activeSection === 'dashboard' || activeSection === 'support') && (
          <UserDashboardView
            mode={activeSection === 'support' ? 'support' : 'dashboard'}
            language={language}
            onLanguageChange={(lang) => {
              setLanguage(lang);
              localStorage.setItem('bwd_xmd_lang', lang);
            }}
            reducedMotion={reducedMotion}
            onToggleReducedMotion={() => setReducedMotion((v) => !v)}
            highContrast={highContrast}
            onToggleHighContrast={() => setHighContrast((v) => !v)}
            health={health}
            onNavigate={handleNavigate}
          />
        )}
        {activeSection === 'developer' && (
          <DevWorkbenchView onNavigate={handleNavigate} />
        )}
        {activeSection === 'admin' && (
          <AdminPanelView
            mode="admin"
            bots={bots}
            agents={agents}
            channels={channels}
          />
        )}
      </EcosystemLayout>
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={handleNavigate}
        agents={agents}
        channels={channels}
      />
      <LoginMenu
        variant="modal"
        onNavigate={handleNavigate}
        onLanguageSync={(lang) => {
          setLanguage(lang);
          localStorage.setItem('bwd_xmd_lang', lang);
        }}
      />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <EcosystemAppInner />
      </AuthProvider>
    </ErrorBoundary>
  );
}
