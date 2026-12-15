import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Tv,
  Sparkles,
  Terminal,
  Compass,
  LogIn,
  X,
  ArrowRight,
  Play,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { getAuthHeaders } from '../lib/firebase.ts';
import type { AgentDefinition, ChannelItem } from '../data/seedCatalog.ts';
import type { NavSection } from './HomeView.tsx';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (section: NavSection, extra?: { agentId?: string; channelId?: string }) => void;
  agents: AgentDefinition[];
  channels: ChannelItem[];
}

interface PaletteEntry {
  id: string;
  group: 'Navigation' | 'Live TV & Decoders' | 'BUSH BRAIN Agents' | 'Account';
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  onNavigate,
  agents,
  channels,
}) => {
  const { user, isAdmin, isSubscriber, openLoginMenu, signOutUser } = useAuth();
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [cmdRunning, setCmdRunning] = useState(false);
  const [cmdOutput, setCmdOutput] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIdx(0);
      setCmdOutput(null);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const isDotCommand = query.trim().startsWith('.');

  const entries = useMemo<PaletteEntry[]>(() => {
    const navItems: Array<{ id: NavSection; title: string; subtitle: string }> = [
      { id: 'home', title: 'Home Overview', subtitle: 'Ecosystem hub & system health' },
      { id: 'entertainment', title: 'Universal Live TV & Decoders', subtitle: 'Citizen TV, DStv, GOtv, StarTimes, Zuku, YouTube' },
      { id: 'ai', title: 'BUSH BRAIN AI', subtitle: 'Multi-provider AI chat workspace' },
      { id: 'agents', title: 'BUSH BRAIN Specialized Agents', subtitle: `${agents.length} interactive AI agents` },
      { id: 'commands', title: 'Commands & BWD-XMD V2.0', subtitle: '560+ dot-prefix commands & smart bot responder' },
      { id: 'developer', title: 'Dev & Security Lab', subtitle: 'HTTP Header Inspector, JWT Decoder, Crypto & Regex' },
      { id: 'bots', title: 'WhatsApp Bots Registry', subtitle: 'Official bot apps & bridge probes' },
      { id: 'pairing', title: 'WhatsApp Pairing', subtitle: 'Link via Pairing Code or QR Code' },
      { id: 'downloads', title: 'Download Centre', subtitle: 'Inspect & download authorized public media' },
      { id: 'social', title: 'Social Media Hub', subtitle: 'Campaign drafts & content studio' },
      { id: 'payments', title: 'Plans & M-Pesa Access', subtitle: 'Basic · Pro · Premium tiers & 3-day trial' },
      { id: 'dashboard', title: 'User Dashboard', subtitle: 'Profile, credits, preferences & support' },
      { id: 'bot_public', title: 'Public Bot Landing (/bot)', subtitle: 'Shareable bot landing experience' },
    ];
    if (isAdmin) {
      navItems.push({ id: 'admin', title: 'Admin Control Panel', subtitle: 'Users, platform settings, audit logs & server diagnostics' });
    }

    const list: PaletteEntry[] = navItems.map((n) => ({
      id: `nav-${n.id}`,
      group: 'Navigation',
      title: n.title,
      subtitle: n.subtitle,
      icon: n.id === 'developer' || n.id === 'commands' ? Terminal : Compass,
      onSelect: () => {
        onNavigate(n.id);
        onClose();
      },
    }));

    channels.slice(0, 60).forEach((ch) => {
      list.push({
        id: `ch-${ch.id}`,
        group: 'Live TV & Decoders',
        title: ch.title,
        subtitle: `${(ch.provider || 'free_tv').toUpperCase()} · ${ch.country} · Instant Playback`,
        icon: Tv,
        onSelect: () => {
          onNavigate('entertainment', { channelId: ch.id });
          onClose();
        },
      });
    });

    agents.slice(0, 40).forEach((ag) => {
      list.push({
        id: `ag-${ag.id}`,
        group: 'BUSH BRAIN Agents',
        title: ag.name,
        subtitle: `${ag.category} · ${ag.description}`,
        icon: Sparkles,
        onSelect: () => {
          onNavigate('agents', { agentId: ag.id });
          onClose();
        },
      });
    });

    list.push({
      id: 'acc-login',
      group: 'Account',
      title: user ? `Switch Account / Role (${user.email})` : 'Open Login Menu (Any User, Member, Admin, Owner)',
      subtitle: 'Sign in with Email, Google, Admin, or Owner credentials',
      icon: LogIn,
      onSelect: () => {
        onClose();
        openLoginMenu(user ? 'returning' : 'new_user');
      },
    });

    if (user) {
      list.push({
        id: 'acc-signout',
        group: 'Account',
        title: 'Sign Out of Current Session',
        subtitle: `Signed in as ${user.displayName}`,
        icon: LogIn,
        onSelect: () => {
          onClose();
          void signOutUser();
        },
      });
    }

    return list;
  }, [agents, channels, isAdmin, user, onNavigate, onClose, openLoginMenu, signOutUser]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries.slice(0, 14);
    if (q.startsWith('.')) return entries.filter((e) => e.id === 'nav-commands' || e.id === 'nav-developer');
    return entries
      .filter(
        (e) =>
          e.title.toLowerCase().includes(q) ||
          e.subtitle.toLowerCase().includes(q) ||
          e.group.toLowerCase().includes(q),
      )
      .slice(0, 18);
  }, [entries, query]);

  const executeDotCommand = async () => {
    const raw = query.trim();
    if (!raw.startsWith('.')) return;
    const parts = raw.slice(1).split(/\s+/);
    const cmdName = parts[0]?.toLowerCase() || 'ping';
    const args = parts.slice(1).join(' ');
    setCmdRunning(true);
    setCmdOutput(null);
    try {
      const headers = user ? await getAuthHeaders() : {};
      const res = await fetch('/api/commands/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          command: cmdName,
          args,
          hasActivePass: isSubscriber,
          enforceLinked: false,
        }),
      });
      const data = (await res.json()) as { output?: string; error?: string };
      setCmdOutput(data.output || data.error || 'Command executed.');
    } catch (err) {
      setCmdOutput(err instanceof Error ? err.message : 'Execution failed.');
    } finally {
      setCmdRunning(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-md flex items-start justify-center pt-[10vh] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl neon-panel bg-[#090F22] border border-[#00F0FF]/35 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#00F0FF]/15 bg-[#040711]">
          <Search className="w-4 h-4 text-[#00F0FF] shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIdx(0);
              setCmdOutput(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIdx((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIdx((i) => Math.max(i - 1, 0));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                if (isDotCommand) {
                  void executeDotCommand();
                } else if (filtered[selectedIdx]) {
                  filtered[selectedIdx].onSelect();
                }
              }
            }}
            placeholder="Jump anywhere, search TV channels / AI agents, or run .ping / .math 42*8..."
            className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-400 focus:outline-none font-mono"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isDotCommand && (
          <div className="p-4 border-b border-white/10 bg-[#060B18] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-mono text-[#00F0FF]">
                Quick Dot-Command Runner: <strong className="text-white">{query.trim()}</strong>
              </span>
              <button
                type="button"
                onClick={() => void executeDotCommand()}
                disabled={cmdRunning}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-xs cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                {cmdRunning ? 'Running...' : 'Execute'}
              </button>
            </div>
            {cmdOutput && (
              <pre className="p-3 rounded-xl bg-[#040711] border border-[#00F0FF]/25 font-mono text-xs text-slate-200 whitespace-pre-wrap max-h-48 overflow-y-auto">
                {cmdOutput}
              </pre>
            )}
          </div>
        )}

        <div className="max-h-[52vh] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-400">
              No matching routes, channels, or agents. Try typing a dot command like <span className="font-mono text-[#00F0FF]">.ping</span>.
            </p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === selectedIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={item.onSelect}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#00F0FF]/15 border border-[#00F0FF]/40 text-white'
                      : 'border border-transparent text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#00F0FF]' : 'text-slate-400'}`} />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{item.title}</p>
                      <p className="text-[11px] text-slate-400 truncate">{item.subtitle}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-mono text-slate-500">{item.group}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-white/10 bg-[#040711] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
          <span>↑↓ Navigate · Enter Open / Run · Esc Close</span>
          <span>Ctrl+K / ⌘K</span>
        </div>
      </div>
    </div>
  );
};
