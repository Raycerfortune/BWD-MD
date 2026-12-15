import React, { useState } from 'react';
import {
  Home,
  Bot,
  Sparkles,
  Grid,
  Download,
  Tv,
  QrCode,
  Share2,
  CreditCard,
  User,
  LifeBuoy,
  Shield,
  Terminal,
  Bell,
  Menu,
  X,
  Command,
  Globe,
  LogIn,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton.tsx';
import neonCityBackdrop from '../assets/images/colorful_neon_metropolis_1797242094716.jpg';
import type { NavSection } from './HomeView.tsx';

interface EcosystemLayoutProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onOpenCommandPalette?: () => void;
  announcementsCount: number;
  announcements: Array<{ id: string; title: string; body: string }>;
  children: React.ReactNode;
}

const SIDEBAR_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}> = [
  { id: 'home', label: 'Home Overview', icon: Home },
  { id: 'login', label: 'Sign In & Access Portal', icon: LogIn },
  { id: 'bots', label: 'BWD-XMD WhatsApp Bots', icon: Bot },
  { id: 'commands', label: 'Commands & V2.0', icon: Command },
  { id: 'bot_public', label: 'Public Bot (/bot)', icon: Globe },
  { id: 'ai', label: 'BUSH BRAIN AI', icon: Sparkles },
  { id: 'agents', label: 'BUSH BRAIN Agents', icon: Grid },
  { id: 'downloads', label: 'Download Centre', icon: Download },
  { id: 'entertainment', label: 'Universal Live TV', icon: Tv },
  { id: 'pairing', label: 'WhatsApp Pairing', icon: QrCode },
  { id: 'social', label: 'Social Media Hub', icon: Share2 },
  { id: 'payments', label: 'Plans & M-Pesa Access', icon: CreditCard },
  { id: 'dashboard', label: 'User Dashboard', icon: User },
  { id: 'support', label: 'Support & Status', icon: LifeBuoy },
  { id: 'admin', label: 'Admin Control Panel', icon: Shield, adminOnly: true },
  { id: 'developer', label: 'Dev & Security Lab', icon: Terminal },
];

export const EcosystemLayout: React.FC<EcosystemLayoutProps> = ({
  activeSection,
  onNavigate,
  onOpenCommandPalette,
  announcementsCount,
  announcements,
  children,
}) => {
  const { user, isAdmin, accessTierLabel, openLoginMenu } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const visibleSidebarItems = SIDEBAR_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  return (
    <div className="min-h-screen bg-[#040711] text-slate-100 flex flex-col relative">
      {/* Futuristic Colourful Neon Cyber City Backdrop */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <img
          src={neonCityBackdrop}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-[0.26] saturate-150"
        />
        <div className="absolute inset-0 bg-cyber-grid opacity-35" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#040711]/55 via-[#040711]/80 to-[#040711]/95" />
      </div>

      {/* Strict 3-Zone Neon Top Bar */}
      <header className="sticky top-0 z-40 h-14 sm:h-16 bg-[#040711]/90 backdrop-blur-xl border-b border-[#00F0FF]/20 px-4 sm:px-6 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          BWD-XMD
        </button>

        {/* Zone 2: 5 concise single-line text nav links */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-300">
          {[
            { id: 'home' as const, label: 'Home' },
            { id: 'bots' as const, label: 'WhatsApp Bots' },
            { id: 'ai' as const, label: 'BUSH BRAIN' },
            { id: 'entertainment' as const, label: 'Universal TV' },
            { id: 'dashboard' as const, label: 'Dashboard' },
          ].map((link) => (
            <button
              key={link.id}
              type="button"
              onClick={() => onNavigate(link.id)}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeSection === link.id
                  ? 'text-[#00F0FF] border-[#00F0FF]'
                  : 'border-transparent hover:text-white hover:border-[#8B5CF6]/60'
              }`}
            >
              {link.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: 1 primary CTA (plus compact mobile drawer trigger on small screens) */}
        <div className="flex items-center gap-2 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => openLoginMenu('returning')}
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-xs hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAdmin ? 'Premium · Admin' : `${accessTierLabel} · Account`}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openLoginMenu('new_user')}
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-xs hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              Login Menu
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-[#090F22] border border-[#00F0FF]/25 text-[#00F0FF] cursor-pointer"
            aria-label="Toggle ecosystem menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Main Workspace Frame */}
      <div className="relative z-10 flex-1 flex max-w-[1440px] w-full mx-auto">
        {/* Desktop Cyber-Rail Sidebar */}
        <aside className="hidden lg:flex flex-col justify-between w-64 shrink-0 border-r border-[#00F0FF]/15 bg-[#090F22]/75 backdrop-blur-xl p-4">
          <div className="space-y-1">
            {visibleSidebarItems.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all text-left cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-[#00F0FF]/20 via-[#8B5CF6]/15 to-transparent border border-[#00F0FF]/45 text-white shadow-[0_0_20px_rgba(0,240,255,0.12)]'
                      : 'text-slate-300 hover:bg-[#00F0FF]/5 hover:text-white border border-transparent'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#00F0FF]' : 'text-slate-400'}`} />
                  <span className="truncate">
                    {item.id === 'login' && user ? 'Account & Login Menu' : item.label}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="pt-4 border-t border-[#00F0FF]/15 space-y-3">
            {onOpenCommandPalette && (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl bg-[#040711]/85 border border-[#00F0FF]/25 text-xs text-slate-200 hover:border-[#00F0FF]/55 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Command className="w-3.5 h-3.5 text-[#00F0FF]" />
                  Quick Jump / Run
                </span>
                <span className="font-mono text-[11px] text-[#00F0FF]">⌘K</span>
              </button>
            )}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl bg-[#040711]/70 border border-[#00F0FF]/20 text-xs text-slate-200 hover:border-[#00F0FF]/45 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Bell className="w-3.5 h-3.5 text-[#00F0FF]" />
                  Notifications
                </span>
                <span className="font-mono text-[#00F0FF] tabular-nums">{announcementsCount}</span>
              </button>

              {notifOpen && (
                <div className="absolute bottom-12 left-0 right-0 rounded-xl bg-[#090F22] border border-[#00F0FF]/30 p-3 shadow-xl space-y-2 z-50">
                  <div className="flex items-center justify-between text-xs font-semibold text-white">
                    <span>Notifications</span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                  {announcements.slice(0, 3).map((a) => (
                    <div key={a.id} className="text-xs border-t border-white/10 pt-2">
                      <p className="font-medium text-[#00F0FF]">{a.title}</p>
                      <p className="text-slate-400 line-clamp-2">{a.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <PWAInstallButton />

            <div className="px-1 space-y-0.5 text-[11px] text-slate-400">
              <p className="font-semibold text-slate-200">Developer: GEORGE BUSH</p>
              <p className="font-mono text-[#00F0FF]">WhatsApp: 0768832979</p>
              <p className="truncate text-slate-400">bushgeorge477@gmail.com</p>
            </div>
          </div>
        </aside>

        {/* Main Viewport */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-black/80 backdrop-blur-md flex">
          <div className="w-72 max-w-[85vw] bg-[#090F22] border-r border-[#00F0FF]/25 p-4 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-1">
              <div className="flex items-center justify-between pb-3 mb-2 border-b border-[#00F0FF]/15">
                <span className="font-display font-bold text-white">BWD-XMD Menu</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {visibleSidebarItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium text-left cursor-pointer ${
                      activeSection === item.id
                        ? 'bg-gradient-to-r from-[#00F0FF]/20 to-[#8B5CF6]/15 text-white border border-[#00F0FF]/40'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0 text-[#00F0FF]" />
                    <span>{item.id === 'login' && user ? 'Account & Login Menu' : item.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="pt-4 border-t border-[#00F0FF]/15 space-y-2">
              <PWAInstallButton />
              <p className="text-[11px] text-slate-400 px-1">
                GEORGE BUSH · 0768832979 · bushgeorge477@gmail.com
              </p>
            </div>
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Mobile Bottom Thumb Dock (compact height <= 56px) */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#040711]/95 backdrop-blur-xl border-t border-[#00F0FF]/20 grid grid-cols-5 items-center"
      >
        {[
          { id: 'home' as const, label: 'Home', icon: Home },
          { id: 'bots' as const, label: 'Bots', icon: Bot },
          { id: 'ai' as const, label: 'AI', icon: Sparkles },
          { id: 'entertainment' as const, label: 'Live TV', icon: Tv },
          { id: 'payments' as const, label: 'Tiers', icon: CreditCard },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onNavigate(tab.id)}
              className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                active ? 'text-[#00F0FF]' : 'text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <OfflineIndicator />
    </div>
  );
};
