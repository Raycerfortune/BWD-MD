import React, { useEffect, useState } from 'react';
import {
  Bot,
  Plus,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Activity,
  Trash2,
  Edit3,
  Power,
  X,
  Globe,
  Command,
  QrCode,
  Copy,
  Check,
} from 'lucide-react';
import {
  doc,
  setDoc,
  deleteDoc,
  serverTimestamp,
  collection,
} from 'firebase/firestore';
import { db, getAuthHeaders } from '../lib/firebase.ts';
import { OperationType, handleFirestoreError } from '../lib/firestoreError.ts';
import { useAuth } from '../context/AuthContext.tsx';
import botHubImg from '../assets/images/whatsapp_bot_hub_1797162347514.jpg';
import bwdEmblem from '../assets/images/bwd_xmd_emblem_1797162346057.jpg';
import type { BotSeedItem } from '../data/seedCatalog.ts';
import type { NavSection } from './HomeView.tsx';
import type { BotV2StatusPayload } from './PublicBotLandingView.tsx';

interface WhatsAppBotsViewProps {
  bots: BotSeedItem[];
  onNavigate?: (section: NavSection) => void;
}

const INTEGRATION_LABELS: Record<BotSeedItem['integrationType'], string> = {
  google_ai_studio_app: 'Google AI Studio App',
  whatsapp_cloud_api: 'WhatsApp Business Cloud API',
  webhook_bridge: 'Webhook / Bridge API',
  external_web: 'External Bot Web Application',
};

export const WhatsAppBotsView: React.FC<WhatsAppBotsViewProps> = ({ bots, onNavigate }) => {
  const { user, firebaseUser, isAdmin, isSubscriber } = useAuth();
  const [botV2, setBotV2] = useState<BotV2StatusPayload | null>(null);
  const [copiedBotLink, setCopiedBotLink] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [accessUrl, setAccessUrl] = useState('');
  const [apiEndpoint, setApiEndpoint] = useState('');
  const [integrationType, setIntegrationType] =
    useState<BotSeedItem['integrationType']>('google_ai_studio_app');
  const [visibility, setVisibility] = useState<BotSeedItem['visibility']>('public');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [probingId, setProbingId] = useState<string | null>(null);
  const [probeResult, setProbeResult] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const loadV2 = async () => {
      try {
        const res = await fetch('/api/bots/v2/status');
        if (res.ok) setBotV2((await res.json()) as BotV2StatusPayload);
      } catch {
        // ignore
      }
    };
    void loadV2();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setLogoUrl('');
    setAccessUrl('');
    setApiEndpoint('');
    setIntegrationType('google_ai_studio_app');
    setVisibility('public');
    setIsActive(true);
    setFormError('');
  };

  const openCreate = () => {
    resetForm();
    setShowForm(true);
  };

  const openEdit = (bot: BotSeedItem) => {
    setEditingId(bot.id);
    setName(bot.name);
    setDescription(bot.description);
    setLogoUrl(bot.logoUrl || '');
    setAccessUrl(bot.accessUrl);
    setApiEndpoint(bot.apiEndpoint || '');
    setIntegrationType(bot.integrationType);
    setVisibility(bot.visibility);
    setIsActive(bot.isActive);
    setFormError('');
    setShowForm(true);
  };

  const logAudit = async (action: string, target: string, details: string) => {
    if (!user || !firebaseUser) return;
    const logRef = doc(collection(db, 'audit_logs'));
    await setDoc(logRef, {
      id: logRef.id,
      actorUid: user.uid,
      actorEmail: user.email || 'admin@bwdxmd.co.ke',
      action,
      target,
      details,
      createdAt: serverTimestamp(),
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) return;
    if (!firebaseUser) {
      setFormError('Sign in with your verified Google Admin account to publish changes to the shared Firestore catalog.');
      return;
    }
    setFormError('');

    if (!/^https?:\/\/.+/.test(accessUrl.trim())) {
      setFormError('Access URL must start with http:// or https://');
      return;
    }

    setSaving(true);
    const botId =
      editingId ||
      `${name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32)}-${Date.now().toString(36)}`;

    const ref = doc(db, 'whatsapp_bots', botId);
    try {
      const payload: Record<string, unknown> = {
        id: botId,
        name: name.trim(),
        description: description.trim(),
        logoUrl: logoUrl.trim(),
        accessUrl: accessUrl.trim(),
        apiEndpoint: apiEndpoint.trim(),
        integrationType,
        connectionStatus: 'untested',
        isActive,
        visibility,
        ownerUid: user.uid,
        updatedAt: serverTimestamp(),
      };
      if (!editingId) {
        payload.createdAt = serverTimestamp();
      } else {
        const existing = bots.find((b) => b.id === editingId);
        payload.createdAt = (existing as unknown as { createdAt?: unknown })?.createdAt || serverTimestamp();
        payload.connectionStatus = existing?.connectionStatus || 'untested';
      }

      await setDoc(ref, payload, { merge: Boolean(editingId) });
      await logAudit(
        editingId ? 'UPDATE_WHATSAPP_BOT' : 'ADD_WHATSAPP_BOT',
        botId,
        `${name.trim()} (${integrationType})`,
      );
      setShowForm(false);
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save bot.');
      handleFirestoreError(err, OperationType.WRITE, `whatsapp_bots/${botId}`);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (bot: BotSeedItem) => {
    if (!isAdmin || !firebaseUser) return;
    try {
      await setDoc(
        doc(db, 'whatsapp_bots', bot.id),
        {
          ...bot,
          isActive: !bot.isActive,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      await logAudit('TOGGLE_WHATSAPP_BOT', bot.id, `Active=${!bot.isActive}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `whatsapp_bots/${bot.id}`);
    }
  };

  const handleDelete = async (bot: BotSeedItem) => {
    if (!isAdmin || !firebaseUser) return;
    try {
      await deleteDoc(doc(db, 'whatsapp_bots', bot.id));
      await logAudit('DELETE_WHATSAPP_BOT', bot.id, bot.name);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `whatsapp_bots/${bot.id}`);
    }
  };

  const handleProbe = async (bot: BotSeedItem) => {
    if (!isAdmin) return;
    setProbingId(bot.id);
    const targetToProbe = bot.apiEndpoint || bot.accessUrl;
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/bots/probe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ url: targetToProbe }),
      });
      const data = (await res.json()) as {
        reachable?: boolean;
        statusCode?: number;
        latencyMs?: number;
        error?: string;
      };
      const nextStatus: BotSeedItem['connectionStatus'] = data.reachable
        ? 'reachable'
        : 'unreachable';

      if (firebaseUser) {
        await setDoc(
          doc(db, 'whatsapp_bots', bot.id),
          {
            ...bot,
            connectionStatus: nextStatus,
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
      }

      setProbeResult((prev) => ({
        ...prev,
        [bot.id]: data.reachable
          ? `HTTP ${data.statusCode} · ${data.latencyMs}ms`
          : data.error || 'Endpoint unreachable',
      }));
    } catch (err) {
      setProbeResult((prev) => ({
        ...prev,
        [bot.id]: err instanceof Error ? err.message : 'Probe error',
      }));
    } finally {
      setProbingId(null);
    }
  };

  const visibleBots = bots.filter((b) => {
    if (isAdmin) return true;
    if (!b.isActive) return false;
    if (b.visibility === 'admin') return false;
    if (b.visibility === 'subscribers' && !isSubscriber) return true; // shown with upgrade prompt
    return true;
  });

  return (
    <div className="space-y-8 pb-12">
      {/* Header Banner */}
      <section className="rounded-2xl neon-panel bg-gradient-to-br from-[#090F22] via-[#0B122B] to-[#130B29] overflow-hidden grid lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <p className="text-xs font-mono tracking-wider text-[#00F0FF]">
              BWD-XMD WHATSAPP COMMAND CENTER · LINE: 0768832979
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white text-balance">
              Bot Integration &amp; Automation Hub
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">
              Manage BWD-XMD V2.0 with {(botV2?.commandSummary.totalRegistered ?? botV2?.commandSummary.total ?? 560)}+ categorized emoji commands, smart friendly Q&amp;A, strict linked-user protection, and external webhook bridges. Developer: <strong className="text-white">GEORGE BUSH</strong> (0768832979 · bushgeorge477@gmail.com).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {isAdmin ? (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-sm hover:brightness-110 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                ADD NEW WHATSAPP BOT
              </button>
            ) : (
              <span className="text-xs text-slate-400">
                Sign in as administrator ({'bushgeorge477@gmail.com'}) to register or configure bot integrations.
              </span>
            )}
          </div>
        </div>
        <div className="lg:col-span-4 min-h-[180px] relative">
          <img
            src={botHubImg}
            alt="WhatsApp bot server modules"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-l from-transparent to-[#090F22]/85" />
        </div>
      </section>

      {/* Featured Flagship: BWD-XMD V2.0 */}
      <section className="rounded-2xl neon-panel bg-gradient-to-r from-[#090F22] to-[#0E1532] p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl overflow-hidden border border-[#00F0FF]/50 shrink-0">
              <img
                src={bwdEmblem}
                alt="BWD-XMD V2.0"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="font-display text-xl font-bold text-white">BWD-XMD V2.0 Flagship Bot</h2>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                    botV2?.online
                      ? 'text-emerald-400'
                      : botV2?.aiEngineOnline
                        ? 'text-amber-300'
                        : 'text-slate-400'
                  }`}
                >
                  {botV2?.online ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  )}
                  {botV2
                    ? botV2.online
                      ? 'Online & Linked'
                      : botV2.aiEngineOnline
                        ? 'BUSH BRAIN Online · Linked-User Gate Active'
                        : 'Offline'
                    : 'Checking Live Status...'}
                </span>
              </div>
              <p className="text-xs text-slate-300 max-w-2xl">
                {botV2?.reason ||
                  'Native flagship bot with 560+ categorized emoji dot-commands across 20 categories, smart friendly Q&A, and linked-user protection.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate?.('bot_public')}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-xs hover:brightness-110 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              Open /bot Page
            </button>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(`${window.location.origin}/bot`);
                setCopiedBotLink(true);
                window.setTimeout(() => setCopiedBotLink(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#040711]/80 border border-[#00F0FF]/25 text-xs text-slate-200 hover:border-[#00F0FF]/60 cursor-pointer"
            >
              {copiedBotLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              Copy /bot Link
            </button>
            <button
              type="button"
              onClick={() => onNavigate?.('commands')}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#040711]/80 border border-[#00F0FF]/25 text-xs text-slate-200 hover:border-[#00F0FF]/60 cursor-pointer"
            >
              <Command className="w-3.5 h-3.5 text-[#00F0FF]" />
              {botV2?.commandSummary.totalRegistered ?? botV2?.commandSummary.total ?? 560}+ Commands
            </button>
            <button
              type="button"
              onClick={() => onNavigate?.('pairing')}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#040711]/80 border border-[#8B5CF6]/30 text-xs text-slate-200 hover:border-[#EC4899]/60 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5 text-[#EC4899]" />
              Pair Device
            </button>
          </div>
        </div>
      </section>

      {/* Bots Grid */}
      {visibleBots.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-10 text-center space-y-4">
          <Bot className="w-10 h-10 text-cyan-400 mx-auto" />
          <h2 className="font-display text-lg font-semibold text-white">No WhatsApp Bots Registered Yet</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Paste your existing Google AI Studio bot URL or external WhatsApp bridge endpoint to register it in the BWD-XMD ecosystem.
          </p>
          {isAdmin && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-sm hover:bg-cyan-400 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              ADD NEW WHATSAPP BOT
            </button>
          )}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {visibleBots.map((bot) => {
            const lockedForTier = bot.visibility === 'subscribers' && !isSubscriber;
            return (
              <article
                key={bot.id}
                className="rounded-2xl border border-[#00F0FF]/15 bg-[#090F22]/90 p-6 flex flex-col justify-between gap-5 hover:border-[#00F0FF]/45 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl overflow-hidden bg-cyan-500/10 border border-white/10 shrink-0 flex items-center justify-center">
                        {bot.logoUrl ? (
                          <img
                            src={bot.logoUrl}
                            alt={bot.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Bot className="w-5 h-5 text-cyan-300" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-semibold text-white truncate">
                          {bot.name}
                        </h3>
                        <p className="text-xs text-slate-400 truncate">
                          {INTEGRATION_LABELS[bot.integrationType]}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium shrink-0 ${
                        bot.connectionStatus === 'reachable' || bot.connectionStatus === 'verified'
                          ? 'text-emerald-400'
                          : bot.connectionStatus === 'unreachable'
                            ? 'text-rose-400'
                            : 'text-amber-300'
                      }`}
                    >
                      {bot.connectionStatus === 'reachable' || bot.connectionStatus === 'verified' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      )}
                      {bot.connectionStatus}
                    </span>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">{bot.description}</p>

                  <div className="text-xs text-slate-400 space-y-1">
                    <p className="truncate">
                      Access URL: <span className="font-mono text-slate-300">{bot.accessUrl}</span>
                    </p>
                    {bot.apiEndpoint && (
                      <p className="truncate">
                        API Endpoint: <span className="font-mono text-slate-300">{bot.apiEndpoint}</span>
                      </p>
                    )}
                    <p>
                      Visibility: <span className="capitalize text-slate-200">{bot.visibility}</span> ·{' '}
                      State: <span className="text-slate-200">{bot.isActive ? 'Active' : 'Paused'}</span>
                    </p>
                    {probeResult[bot.id] && (
                      <p className="font-mono text-cyan-300">Probe: {probeResult[bot.id]}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10">
                  {lockedForTier ? (
                    <span className="text-xs text-amber-300">Subscriber access required</span>
                  ) : (
                    <a
                      href={bot.accessUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 transition-colors"
                    >
                      Launch Bot
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}

                  {isAdmin && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleProbe(bot)}
                        disabled={probingId === bot.id}
                        title="Verify connection reachability"
                        className="p-2 rounded-lg bg-white/5 border border-white/10 text-slate-300 hover:text-cyan-300 hover:border-cyan-400/30 cursor-pointer"
                      >
                        <Activity className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(bot)}
                        title={bot.isActive ? 'Deactivate bot' : 'Activate bot'}
                        className="p-2 rounded-lg bg-white/5 border border-white/10 text-slate-300 hover:text-emerald-300 cursor-pointer"
                      >
                        <Power className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(bot)}
                        title="Edit bot configuration"
                        className="p-2 rounded-lg bg-white/5 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(bot)}
                        title="Remove bot"
                        className="p-2 rounded-lg bg-white/5 border border-white/10 text-slate-300 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add/Edit Bot Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-2xl bg-[#0B1222] border border-white/15 p-6 space-y-5 my-8">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-white">
                {editingId ? 'Edit WhatsApp Bot Integration' : 'Add New WhatsApp Bot'}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">Bot Name</label>
                  <input
                    required
                    minLength={2}
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. BWD-XMD Core Bot"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Integration Type
                  </label>
                  <select
                    value={integrationType}
                    onChange={(e) =>
                      setIntegrationType(e.target.value as BotSeedItem['integrationType'])
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="google_ai_studio_app">Google AI Studio App Link</option>
                    <option value="whatsapp_cloud_api">WhatsApp Business Cloud API</option>
                    <option value="webhook_bridge">Webhook / Bridge API</option>
                    <option value="external_web">External Bot Web App</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Bot Access URL (Paste Google AI Studio or Bot URL)
                </label>
                <input
                  required
                  type="url"
                  value={accessUrl}
                  onChange={(e) => setAccessUrl(e.target.value)}
                  placeholder="https://aistudio.google.com/... or https://your-bot-url.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                />
                <p className="mt-1 text-xs text-slate-400">
                  Note: A Google AI Studio share URL opens the hosted bot app; provide a separate API Endpoint below only if the bot exposes a REST/webhook endpoint.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    API Endpoint (Optional)
                  </label>
                  <input
                    type="url"
                    value={apiEndpoint}
                    onChange={(e) => setApiEndpoint(e.target.value)}
                    placeholder="https://api.yourdomain.com/whatsapp"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Logo Image URL (Optional)
                  </label>
                  <input
                    value={logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    placeholder="/src/assets/images/... or https://..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Description</label>
                <textarea
                  required
                  minLength={4}
                  maxLength={500}
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe what this WhatsApp bot automates and who can access it."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4 items-center">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">Visibility</label>
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as BotSeedItem['visibility'])}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="public">Public (All visitors)</option>
                    <option value="subscribers">Subscribers & Admins</option>
                    <option value="admin">Admin Only</option>
                  </select>
                </div>
                <label className="flex items-center gap-2.5 pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="w-4 h-4 accent-cyan-400"
                  />
                  <span className="text-sm text-slate-200">Active & Enabled</span>
                </label>
              </div>

              {formError && (
                <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-sm text-slate-300 hover:bg-white/10 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-sm hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : editingId ? 'Update Bot' : 'Register Bot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
