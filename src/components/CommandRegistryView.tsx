import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Play,
  Shield,
  RefreshCw,
  Power,
  Link2,
  Unlink,
  MessageSquareHeart,
  Lock,
  CheckCircle2,
  Send,
  Terminal,
  Sparkles,
} from 'lucide-react';
import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, getAuthHeaders } from '../lib/firebase.ts';
import { useAuth } from '../context/AuthContext.tsx';

export interface CommandItem {
  id: string;
  name: string;
  emoji?: string;
  aliases: string[];
  category: string;
  description: string;
  usage: string;
  example: string;
  permission: 'public' | 'subscribers' | 'admin';
  status: 'working' | 'requires_config' | 'in_development' | 'unsupported';
  requiresEnv?: string[];
}

interface CommandOverride {
  id: string;
  enabled: boolean;
  permission: 'public' | 'subscribers' | 'admin';
}

interface CommandStats {
  total?: number;
  totalRegistered?: number;
  working?: number;
  workingCount?: number;
  requiresConfig?: number;
  requiresConfigCount?: number;
  categories?: number;
  categoriesCount?: number;
}

interface CommandResponsePayload {
  categories: string[];
  categoryEmojis?: Record<string, string>;
  stats: CommandStats;
  commands: CommandItem[];
}

export const CommandRegistryView: React.FC = () => {
  const { user, firebaseUser, isAdmin, isSubscriber, openLoginMenu } = useAuth();
  const [categories, setCategories] = useState<string[]>([]);
  const [categoryEmojis, setCategoryEmojis] = useState<Record<string, string>>({});
  const [commands, setCommands] = useState<CommandItem[]>([]);
  const [stats, setStats] = useState<CommandStats | null>(null);
  const [overrides, setOverrides] = useState<Record<string, CommandOverride>>({});
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Linked-user security gate state
  const [isLinked, setIsLinked] = useState(false);
  const [linkPhone, setLinkPhone] = useState('+254768832979');
  const [linkLoading, setLinkLoading] = useState(false);

  // Workbench tab: .command runner vs Smart Friendly Chat
  const [workbenchTab, setWorkbenchTab] = useState<'command' | 'chat'>('command');

  // Execution tester
  const [selectedCmd, setSelectedCmd] = useState<CommandItem | null>(null);
  const [argsInput, setArgsInput] = useState('');
  const [argsHistory, setArgsHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const [running, setRunning] = useState(false);
  const [execResult, setExecResult] = useState<{
    ok: boolean;
    blocked?: boolean;
    command: string;
    status: string;
    output: string;
    data?: Record<string, unknown>;
  } | null>(null);

  // Friendly Smart Bot Chat
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatHistory, setChatHistory] = useState<
    Array<{ id: string; role: 'user' | 'bot'; text: string; blocked?: boolean }>
  >([
    {
      id: 'welcome-msg',
      role: 'bot',
      text: '👋 Hi! I am BWD-XMD V2.0 powered by Bush. Link your session above to run any of 560+ dot-prefix commands (.ping, .math, .qrcode) or ask me any friendly answerable question!',
    },
  ]);

  // Admin test suite
  const [suiteLoading, setSuiteLoading] = useState(false);
  const [suiteSummary, setSuiteSummary] = useState<{
    totalChecked: number;
    failed: number;
    results: Array<{ name: string; category: string; status: string; passed: boolean; message: string }>;
  } | null>(null);

  useEffect(() => {
    const loadRegistry = async () => {
      try {
        const res = await fetch('/api/commands');
        if (res.ok) {
          const data = (await res.json()) as CommandResponsePayload;
          setCategories(data.categories || []);
          setCategoryEmojis(data.categoryEmojis || {});
          setCommands(data.commands || []);
          setStats(data.stats || null);
          if (data.commands?.length) {
            setSelectedCmd(data.commands[0]);
          }
        }
      } catch {
        // ignore offline
      }
    };
    void loadRegistry();
  }, []);

  useEffect(() => {
    const syncLinkedStatus = async () => {
      try {
        const headers = user ? await getAuthHeaders() : {};
        const res = await fetch('/api/whatsapp/linked-status', { headers });
        if (res.ok) {
          const data = (await res.json()) as { linked?: boolean };
          setIsLinked(Boolean(data.linked) || Boolean(isAdmin));
        }
      } catch {
        // ignore
      }
    };
    void syncLinkedStatus();
  }, [user, isAdmin]);

  useEffect(() => {
    if (!user) return;
    const localKey = `bwd_local_linked_${user.uid}`;
    if (!firebaseUser) {
      try {
        const raw = localStorage.getItem(localKey);
        if (raw) {
          const parsed = JSON.parse(raw) as { isLinked?: boolean; phoneNumber?: string };
          if (parsed.isLinked) {
            setIsLinked(true);
            if (parsed.phoneNumber) setLinkPhone(parsed.phoneNumber);
          }
        }
      } catch {
        // ignore localStorage errors
      }
      return;
    }

    const unsubLink = onSnapshot(
      doc(db, 'whatsapp_linked_users', user.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as { isLinked?: boolean; phoneNumber?: string };
          if (data.isLinked) {
            setIsLinked(true);
            if (data.phoneNumber) setLinkPhone(data.phoneNumber);
            // Re-sync server store on page reload if Firestore says linked
            void (async () => {
              const headers = await getAuthHeaders();
              await fetch('/api/whatsapp/link', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...headers },
                body: JSON.stringify({ phoneNumber: data.phoneNumber || linkPhone, linkedMethod: 'web_session' }),
              });
            })();
          }
        }
      },
      () => undefined,
    );
    return unsubLink;
  }, [user, firebaseUser]);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'commands'),
      (snap) => {
        const map: Record<string, CommandOverride> = {};
        snap.forEach((d) => {
          const val = d.data() as CommandOverride;
          map[d.id] = val;
        });
        setOverrides(map);
      },
      () => undefined,
    );
    return unsub;
  }, []);

  const enrichedCommands = useMemo(() => {
    return commands.map((cmd) => {
      const ov = overrides[cmd.id];
      return {
        ...cmd,
        enabled: ov ? ov.enabled : true,
        effectivePermission: ov?.permission || cmd.permission,
      };
    });
  }, [commands, overrides]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^\./, '');
    return enrichedCommands.filter((c) => {
      if (!isAdmin && !c.enabled) return false;
      if (activeCategory !== 'All' && c.category !== activeCategory) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [enrichedCommands, activeCategory, searchQuery, isAdmin]);

  const handleLinkSession = async () => {
    if (!user) {
      openLoginMenu('new_user');
      return;
    }
    setLinkLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/whatsapp/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ phoneNumber: linkPhone.trim(), linkedMethod: 'web_session' }),
      });
      if (res.ok) {
        const cleanPhone = linkPhone.trim() || 'web-session';
        if (firebaseUser) {
          await setDoc(doc(db, 'whatsapp_linked_users', user.uid), {
            uid: user.uid,
            phoneNumber: cleanPhone,
            linkedMethod: 'web_session',
            isLinked: true,
            linkedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          try {
            localStorage.setItem(
              `bwd_local_linked_${user.uid}`,
              JSON.stringify({ isLinked: true, phoneNumber: cleanPhone }),
            );
          } catch {
            // ignore
          }
        }
        setIsLinked(true);
      }
    } finally {
      setLinkLoading(false);
    }
  };

  const handleUnlinkSession = async () => {
    if (!user) return;
    setLinkLoading(true);
    try {
      const headers = await getAuthHeaders();
      await fetch('/api/whatsapp/unlink', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ phoneNumber: linkPhone.trim() }),
      });
      if (firebaseUser) {
        await deleteDoc(doc(db, 'whatsapp_linked_users', user.uid)).catch(() => undefined);
      } else {
        try {
          localStorage.removeItem(`bwd_local_linked_${user.uid}`);
        } catch {
          // ignore
        }
      }
      setIsLinked(Boolean(isAdmin));
    } finally {
      setLinkLoading(false);
    }
  };

  const handleRunCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCmd) return;
    let targetCmdName = selectedCmd.name;
    let targetArgs = argsInput;
    const rawTrimmed = argsInput.trim();
    if (rawTrimmed.startsWith('.')) {
      const parts = rawTrimmed.slice(1).split(/\s+/);
      const typedCmd = parts[0]?.toLowerCase();
      if (typedCmd) {
        targetCmdName = typedCmd;
        targetArgs = parts.slice(1).join(' ');
      }
    }
    if (rawTrimmed) {
      setArgsHistory((prev) => [rawTrimmed, ...prev.filter((x) => x !== rawTrimmed)].slice(0, 25));
      setHistoryIdx(-1);
    }
    setRunning(true);
    setExecResult(null);
    try {
      const headers = user ? await getAuthHeaders() : {};
      const res = await fetch('/api/commands/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          command: targetCmdName,
          args: targetArgs,
          hasActivePass: isSubscriber,
          phoneNumber: linkPhone.trim(),
          enforceLinked: true,
        }),
      });
      const data = await res.json();
      setExecResult(data);
    } catch (err) {
      setExecResult({
        ok: false,
        command: targetCmdName,
        status: 'error',
        output: err instanceof Error ? err.message : 'Execution failed.',
      });
    } finally {
      setRunning(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || chatLoading) return;
    setChatInput('');
    setChatHistory((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text }]);
    setChatLoading(true);
    try {
      const headers = user ? await getAuthHeaders() : {};
      const res = await fetch('/api/whatsapp/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          message: text,
          phoneNumber: linkPhone.trim(),
          hasActivePass: isSubscriber,
        }),
      });
      const data = (await res.json()) as { output?: string; error?: string; blocked?: boolean };
      setChatHistory((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          role: 'bot',
          text: data.output || data.error || 'No response received.',
          blocked: Boolean(data.blocked || res.status === 403),
        },
      ]);
    } catch (err) {
      setChatHistory((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'bot',
          text: err instanceof Error ? err.message : 'Request failed.',
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleAdminToggleCommand = async (
    cmd: CommandItem & { enabled: boolean; effectivePermission: CommandOverride['permission'] },
  ) => {
    if (!isAdmin) return;
    const nextEnabled = !cmd.enabled;
    setOverrides((prev) => ({
      ...prev,
      [cmd.id]: {
        id: cmd.id,
        name: cmd.name,
        category: cmd.category,
        enabled: nextEnabled,
        permission: cmd.effectivePermission,
      },
    }));
    if (firebaseUser) {
      await setDoc(doc(db, 'commands', cmd.id), {
        id: cmd.id,
        name: cmd.name,
        category: cmd.category,
        enabled: nextEnabled,
        permission: cmd.effectivePermission,
        updatedAt: serverTimestamp(),
      });
    }
  };

  const handleAdminCyclePermission = async (
    cmd: CommandItem & { enabled: boolean; effectivePermission: CommandOverride['permission'] },
  ) => {
    if (!isAdmin) return;
    const order: Array<'public' | 'subscribers' | 'admin'> = ['public', 'subscribers', 'admin'];
    const nextPerm = order[(order.indexOf(cmd.effectivePermission) + 1) % order.length];
    setOverrides((prev) => ({
      ...prev,
      [cmd.id]: {
        id: cmd.id,
        name: cmd.name,
        category: cmd.category,
        enabled: cmd.enabled,
        permission: nextPerm,
      },
    }));
    if (firebaseUser) {
      await setDoc(doc(db, 'commands', cmd.id), {
        id: cmd.id,
        name: cmd.name,
        category: cmd.category,
        enabled: cmd.enabled,
        permission: nextPerm,
        updatedAt: serverTimestamp(),
      });
    }
  };

  const handleRunSuite = async () => {
    if (!isAdmin) return;
    setSuiteLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/commands/test-suite', {
        method: 'POST',
        headers,
      });
      if (res.ok) {
        setSuiteSummary(await res.json());
      }
    } finally {
      setSuiteLoading(false);
    }
  };

  const totalCount = stats?.totalRegistered ?? stats?.total ?? commands.length;
  const workingCount = stats?.workingCount ?? stats?.working ?? commands.filter((c) => c.status === 'working').length;
  const categoriesCount = stats?.categoriesCount ?? stats?.categories ?? 20;

  return (
    <div className="space-y-6 pb-12">
      {/* Cyber-Command Header Banner */}
      <section className="relative overflow-hidden rounded-2xl neon-panel bg-gradient-to-br from-[#090F22] via-[#0B122A] to-[#130B29] p-6 sm:p-8">
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <p className="text-xs font-mono tracking-wider text-[#00F0FF]">
              BWD-XMD V2.0 · PREFIX (.) · OFFICIAL LINE: 0768832979
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white text-balance">
              WhatsApp Bot Command Hub & Smart AI Responder
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl">
              {totalCount}+ compact emoji-indexed <span className="font-mono text-[#00F0FF]">.commands</span> across {categoriesCount} categories, plus friendly BUSH BRAIN Q&amp;A. Developer: <strong className="text-white">GEORGE BUSH</strong> (0768832979 · bushgeorge477@gmail.com).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="px-4 py-2.5 rounded-xl bg-[#040711]/90 border border-[#00F0FF]/25 text-xs">
              <span className="font-mono text-white font-bold tabular-nums">{totalCount}</span>{' '}
              <span className="text-[#00F0FF]">Total</span> ·{' '}
              <span className="font-mono text-emerald-400 font-bold tabular-nums">{workingCount}</span>{' '}
              <span className="text-slate-400">Live</span>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => void handleRunSuite()}
                disabled={suiteLoading}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-xs hover:brightness-110 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${suiteLoading ? 'animate-spin' : ''}`} />
                {suiteLoading ? 'Verifying...' : 'Run Admin Test Suite'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Linked-User Security Gate Bar */}
      <section className="rounded-2xl border border-[#00F0FF]/20 bg-[#090F22]/90 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          {isLinked ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <Lock className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
          )}
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-white">
              {isLinked
                ? isAdmin
                  ? 'Admin Authorized Session (Unrestricted Bot Access)'
                  : 'WhatsApp Session Linked · Commands Unlocked'
                : 'Unlinked Session — Bot Commands & Chat Blocked'}
            </p>
            <p className="text-xs text-slate-400">
              {isLinked
                ? 'You can execute any permitted .command or ask smart friendly questions below.'
                : 'To protect the WhatsApp bot, unlinked users are blocked with HTTP 403 until linked.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            value={linkPhone}
            onChange={(e) => setLinkPhone(e.target.value)}
            placeholder="+254768832979"
            aria-label="WhatsApp phone number"
            className="w-40 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#040711] border border-[#00F0FF]/25 font-mono text-xs text-white focus:outline-none focus:border-[#00F0FF]"
          />
          {!isLinked ? (
            <button
              type="button"
              onClick={() => void handleLinkSession()}
              disabled={linkLoading}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-xs hover:brightness-110 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              {user ? (linkLoading ? 'Linking...' : 'Link Session to Bot') : 'Sign In & Link'}
            </button>
          ) : (
            !isAdmin && (
              <button
                type="button"
                onClick={() => void handleUnlinkSession()}
                disabled={linkLoading}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-rose-500/15 border border-rose-400/35 text-rose-200 text-xs font-medium hover:bg-rose-500/25 cursor-pointer"
              >
                <Unlink className="w-3.5 h-3.5" />
                Unlink Session
              </button>
            )
          )}
        </div>
      </section>

      {suiteSummary && (
        <section className="rounded-2xl border border-cyan-400/30 bg-[#0B1222] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-white">
              Automated Verification ({suiteSummary.totalChecked} checked · {suiteSummary.failed} failed)
            </h2>
            <button
              type="button"
              onClick={() => setSuiteSummary(null)}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 max-h-56 overflow-y-auto text-xs">
            {suiteSummary.results.map((r) => (
              <div key={r.name} className="p-2 rounded-lg bg-[#060913] border border-white/10 flex items-center justify-between gap-2">
                <span className="font-mono text-cyan-300 truncate">.{r.name}</span>
                <span className={r.passed ? 'text-emerald-400' : 'text-rose-400'}>
                  {r.passed ? 'OK' : 'FAIL'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Main Split: Compact Emoji Command Grid + Interactive Workbench */}
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: Space-Saving Emoji Command Matrix */}
        <div className="lg:col-span-7 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search 560+ dot commands (e.g. .ai, .math, .qrcode, .cinejoy)..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-[#0B1222] border border-white/15 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-400"
            />
          </div>

          {/* Categorized Emoji Filter Tabs */}
          <div className="flex flex-wrap gap-1.5">
            {['All', ...categories].map((cat) => {
              const catEmoji = cat === 'All' ? '🌐' : categoryEmojis[cat] || '⚡';
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    activeCategory === cat
                      ? 'bg-[#00F0FF] text-[#040711] font-semibold'
                      : 'bg-[#090F22] border border-white/10 text-slate-300 hover:text-white hover:border-[#00F0FF]/40'
                  }`}
                >
                  {catEmoji} {cat}
                </button>
              );
            })}
          </div>

          {/* Compact Emoji-Indexed Grid (No verbose explanation clutter) */}
          <div className="rounded-2xl border border-[#00F0FF]/15 bg-[#090F22]/85 p-3">
            <div className="flex items-center justify-between px-1 pb-2 mb-2 border-b border-white/10 text-xs text-slate-400">
              <span>
                Showing <strong className="text-white tabular-nums">{filtered.length}</strong> commands
              </span>
              <span>Prefix: . · Emoji Key Saves Space</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[600px] overflow-y-auto pr-1">
              {filtered.map((cmd) => {
                const selected = selectedCmd?.id === cmd.id;
                return (
                  <div
                    key={cmd.id}
                    onClick={() => {
                      setSelectedCmd(cmd);
                      setArgsInput(cmd.example.replace(new RegExp(`^\\.${cmd.name}\\s*`, 'i'), ''));
                      setExecResult(null);
                      setWorkbenchTab('command');
                    }}
                    title={`${cmd.category} · ${cmd.usage}`}
                    className={`group px-3 py-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      selected
                        ? 'bg-[#00F0FF]/15 border-[#00F0FF]/65 shadow-[0_0_16px_rgba(0,240,255,0.18)]'
                        : 'bg-[#040711]/90 border-white/10 hover:border-[#00F0FF]/40'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-base leading-none shrink-0" aria-hidden="true">
                        {cmd.emoji || categoryEmojis[cmd.category] || '⚡'}
                      </span>
                      <span className="font-mono text-xs font-semibold text-white truncate">
                        .{cmd.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className={`text-[10px] font-mono ${
                          cmd.status === 'working' ? 'text-emerald-400' : 'text-amber-300'
                        }`}
                      >
                        {cmd.status === 'working' ? 'ON' : 'CFG'}
                      </span>
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleAdminCyclePermission(cmd);
                            }}
                            title={`Tier: ${cmd.effectivePermission}`}
                            className="p-1 rounded bg-white/5 text-slate-400 hover:text-[#00F0FF] cursor-pointer"
                          >
                            <Shield className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleAdminToggleCommand(cmd);
                            }}
                            title={cmd.enabled ? 'Disable' : 'Enable'}
                            className={`p-1 rounded bg-white/5 cursor-pointer ${
                              cmd.enabled ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            <Power className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Dual Cyber Workbench (Command Runner + Friendly Smart Chat) */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl neon-panel bg-[#090F22]/95 p-5 sm:p-6 space-y-4 sticky top-20">
            {/* Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#040711] border border-[#00F0FF]/20">
              <button
                type="button"
                onClick={() => setWorkbenchTab('command')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  workbenchTab === 'command'
                    ? 'bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Terminal className="w-3.5 h-3.5" />
                Run .Command
              </button>
              <button
                type="button"
                onClick={() => setWorkbenchTab('chat')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  workbenchTab === 'chat'
                    ? 'bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <MessageSquareHeart className="w-3.5 h-3.5" />
                Friendly Bot Q&amp;A
              </button>
            </div>

            {workbenchTab === 'command' ? (
              selectedCmd ? (
                <>
                  <div className="p-3.5 rounded-xl bg-[#060913] border border-white/10 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-white flex items-center gap-2">
                        <span>{selectedCmd.emoji || '⚡'}</span>.{selectedCmd.name}
                      </span>
                      <span className="text-cyan-300 capitalize">{selectedCmd.category}</span>
                    </div>
                    <p className="font-mono text-slate-400">Usage: {selectedCmd.usage}</p>
                    {selectedCmd.requiresEnv && selectedCmd.requiresEnv.length > 0 && (
                      <p className="text-amber-300">
                        Requires server config: {selectedCmd.requiresEnv.join(', ')}
                      </p>
                    )}
                  </div>

                  <form onSubmit={(e) => void handleRunCommand(e)} className="space-y-3">
                    <input
                      value={argsInput}
                      onChange={(e) => setArgsInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowUp' && argsHistory.length > 0) {
                          e.preventDefault();
                          const next = Math.min(historyIdx + 1, argsHistory.length - 1);
                          setHistoryIdx(next);
                          setArgsInput(argsHistory[next]);
                        } else if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          const next = historyIdx - 1;
                          if (next < 0) {
                            setHistoryIdx(-1);
                            setArgsInput('');
                          } else {
                            setHistoryIdx(next);
                            setArgsInput(argsHistory[next]);
                          }
                        }
                      }}
                      placeholder={`${selectedCmd.usage} (or type any .command · ↑/↓ history)`}
                      aria-label="Command arguments"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 font-mono text-xs text-white focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      type="submit"
                      disabled={running}
                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 font-semibold text-sm hover:from-cyan-300 hover:to-blue-400 disabled:opacity-50 cursor-pointer"
                    >
                      <Play className="w-4 h-4" />
                      {running ? 'Running...' : `Execute .${selectedCmd.name}`}
                    </button>
                  </form>

                  {execResult && (
                    <div
                      className={`p-4 rounded-xl border space-y-2.5 text-xs ${
                        execResult.blocked
                          ? 'bg-rose-500/10 border-rose-400/40'
                          : execResult.ok
                            ? 'bg-[#060913] border-cyan-400/35'
                            : 'bg-amber-500/10 border-amber-400/35'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-white">.{execResult.command}</span>
                        <span
                          className={
                            execResult.blocked
                              ? 'text-rose-300'
                              : execResult.ok
                                ? 'text-emerald-400'
                                : 'text-amber-300'
                          }
                        >
                          {execResult.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <pre className="whitespace-pre-wrap font-mono text-xs text-slate-200 leading-relaxed max-h-64 overflow-y-auto">
                        {execResult.output}
                      </pre>
                      {typeof execResult.data?.qrDataUrl === 'string' && (
                        <img
                          src={execResult.data.qrDataUrl}
                          alt="Generated QR Code"
                          className="w-40 h-40 rounded-xl bg-white p-2 mx-auto"
                        />
                      )}
                    </div>
                  )}
                </>
              ) : (
                <p className="text-xs text-slate-400">Tap any emoji command tile to execute it.</p>
              )
            ) : (
              /* Smart Friendly WhatsApp Q&A Responder */
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs text-cyan-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Answers only genuinely answerable questions · Respects Linked Gate</span>
                </div>

                <div className="h-72 overflow-y-auto space-y-2.5 p-3 rounded-xl bg-[#060913] border border-white/10">
                  {chatHistory.map((m) => (
                    <div
                      key={m.id}
                      className={`p-3 rounded-xl text-xs leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-cyan-500/15 border border-cyan-400/30 text-white ml-6'
                          : m.blocked
                            ? 'bg-rose-500/15 border border-rose-400/40 text-rose-200 mr-6'
                            : 'bg-white/5 border border-white/10 text-slate-200 mr-6'
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{m.text}</p>
                    </div>
                  ))}
                </div>

                <form onSubmit={(e) => void handleSendChat(e)} className="flex gap-2">
                  <input
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Ask an answerable question or type .ping"
                    className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-[#060913] border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="submit"
                    disabled={chatLoading}
                    aria-label="Send message to bot"
                    className="min-h-[42px] px-4 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
