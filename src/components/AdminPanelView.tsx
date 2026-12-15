import React, { useEffect, useState } from 'react';
import {
  Shield,
  Users,
  CreditCard,
  Bot,
  Sparkles,
  Megaphone,
  Settings,
  Terminal,
  Download,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Trash2,
  Tv,
  Command,
  FileText,
  RefreshCw,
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
} from 'firebase/firestore';
import { db, getAuthHeaders, PRIMARY_ADMIN_EMAIL } from '../lib/firebase.ts';
import { useAuth, type TvTrialRecord, type UserProfile } from '../context/AuthContext.tsx';
import type { AgentDefinition, BotSeedItem, ChannelItem } from '../data/seedCatalog.ts';
import { CommandRegistryView } from './CommandRegistryView.tsx';
import { DevWorkbenchView } from './DevWorkbenchView.tsx';

interface AdminPanelViewProps {
  mode: 'admin' | 'developer';
  bots: BotSeedItem[];
  agents: AgentDefinition[];
  channels: ChannelItem[];
}

type AdminTab =
  | 'analytics'
  | 'users'
  | 'payments'
  | 'tv_trials'
  | 'commands'
  | 'ai_settings'
  | 'announcements'
  | 'security'
  | 'logs'
  | 'developer';

interface DiagnosticsResponse {
  ai: {
    gemini: { configured: boolean; models: string[]; defaultModel: string };
    openai: { configured: boolean; models: string[] };
    anthropic: { configured: boolean; models: string[] };
  };
  mpesa: { configured: boolean; env: string; callbackUrl: string; missingKeys: string[] };
  whatsapp: { cloudApiConfigured: boolean; bridgeConfigured: boolean; missingEnv: string[] };
  appUrl: string;
  nodeVersion: string;
}

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  mode,
  bots,
  agents,
  channels,
}) => {
  const { user, firebaseUser, isAdmin, platformConfig, openLoginMenu } = useAuth();
  const [tab, setTab] = useState<AdminTab>(mode === 'developer' ? 'developer' : 'analytics');
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [paymentsList, setPaymentsList] = useState<
    Array<{
      id: string;
      ownerUid: string;
      phoneMasked: string;
      amountKes: number;
      planType: string;
      checkoutRequestId: string;
      mpesaReceipt?: string;
      status: 'PENDING' | 'VERIFIED' | 'FAILED';
    }>
  >([]);
  const [auditLogs, setAuditLogs] = useState<
    Array<{ id: string; actorEmail: string; action: string; target: string; details: string }>
  >([]);
  const [integrations, setIntegrations] = useState<
    Array<{
      id: string;
      category: string;
      name: string;
      endpointUrl: string;
      authMode: string;
      lastTestStatus: string;
      lastTestMessage: string;
    }>
  >([]);
  const [diagnostics, setDiagnostics] = useState<DiagnosticsResponse | null>(null);
  const [trialsList, setTrialsList] = useState<TvTrialRecord[]>([]);
  const [serverLogs, setServerLogs] = useState<
    Array<{ id: string; level: string; source: string; message: string; timestamp: string }>
  >([]);
  const [channelChecks, setChannelChecks] = useState<Record<string, string>>({});

  // Platform settings editable state
  const [feeKes, setFeeKes] = useState(platformConfig.accessFeeKes);
  const [tvPremiumFeeKes, setTvPremiumFeeKes] = useState(platformConfig.tvPremiumFeeKes);
  const [allAccessFeeKes, setAllAccessFeeKes] = useState(platformConfig.allAccessFeeKes);
  const [trialEnabled, setTrialEnabled] = useState(platformConfig.trialEnabled);
  const [trialDays, setTrialDays] = useState(platformConfig.trialDays);
  const [billingMode, setBillingMode] = useState(platformConfig.billingMode);
  const [aiProvider, setAiProvider] = useState(platformConfig.defaultAiProvider);
  const [aiModel, setAiModel] = useState(platformConfig.defaultAiModel);
  const [maintenanceMode, setMaintenanceMode] = useState(platformConfig.maintenanceMode);
  const [maintenanceMessage, setMaintenanceMessage] = useState(platformConfig.maintenanceMessage);
  const [savingConfig, setSavingConfig] = useState(false);
  const [configSavedMsg, setConfigSavedMsg] = useState('');

  // New announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPriority, setAnnPriority] = useState<'normal' | 'important' | 'maintenance'>('normal');

  // New integration metadata form
  const [intCategory, setIntCategory] = useState<
    'ai_provider' | 'whatsapp' | 'mpesa' | 'streaming' | 'social' | 'webhook' | 'google_ai_studio'
  >('google_ai_studio');
  const [intName, setIntName] = useState('');
  const [intUrl, setIntUrl] = useState('');
  const [intAuthMode, setIntAuthMode] = useState('Server Env Secret');

  useEffect(() => {
    setTab(mode === 'developer' ? 'developer' : 'analytics');
  }, [mode]);

  useEffect(() => {
    setFeeKes(platformConfig.accessFeeKes);
    setTvPremiumFeeKes(platformConfig.tvPremiumFeeKes);
    setAllAccessFeeKes(platformConfig.allAccessFeeKes);
    setTrialEnabled(platformConfig.trialEnabled);
    setTrialDays(platformConfig.trialDays);
    setBillingMode(platformConfig.billingMode);
    setAiProvider(platformConfig.defaultAiProvider);
    setAiModel(platformConfig.defaultAiModel);
    setMaintenanceMode(platformConfig.maintenanceMode);
    setMaintenanceMessage(platformConfig.maintenanceMessage);
  }, [platformConfig]);

  const loadServerLogs = async () => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/logs', { headers });
      if (res.ok) {
        const data = (await res.json()) as {
          logs?: Array<{ id: string; level: string; source: string; message: string; timestamp: string }>;
        };
        setServerLogs(data.logs || []);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    const loadAdminData = async () => {
      if (firebaseUser) {
        try {
          const [uSnap, pSnap, aSnap, iSnap, tSnap] = await Promise.all([
            getDocs(query(collection(db, 'users'), limit(100))),
            getDocs(query(collection(db, 'payment_records'), orderBy('createdAt', 'desc'), limit(50))),
            getDocs(query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(40))),
            getDocs(query(collection(db, 'integrations'), limit(30))),
            getDocs(query(collection(db, 'tv_trials'), limit(50))),
          ]);
          setUsersList(uSnap.docs.map((d) => d.data() as UserProfile));
          setPaymentsList(pSnap.docs.map((d) => d.data() as (typeof paymentsList)[number]));
          setAuditLogs(aSnap.docs.map((d) => d.data() as (typeof auditLogs)[number]));
          setIntegrations(iSnap.docs.map((d) => d.data() as (typeof integrations)[number]));
          setTrialsList(tSnap.docs.map((d) => d.data() as TvTrialRecord));
        } catch (err) {
          console.error('Admin data load error:', err);
        }
      }

      try {
        const headers = await getAuthHeaders();
        const res = await fetch('/api/integrations/diagnostics', { headers });
        if (res.ok) {
          setDiagnostics((await res.json()) as DiagnosticsResponse);
        }
      } catch {
        // ignore
      }
      await loadServerLogs();
    };
    void loadAdminData();
  }, [isAdmin, firebaseUser]);

  if (!user) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-10 text-center space-y-4">
        <Shield className="w-10 h-10 text-cyan-400 mx-auto" />
        <h1 className="font-display text-2xl font-bold text-white">Owner &amp; Administrator Access</h1>
        <p className="text-sm text-slate-300 max-w-md mx-auto">
          Sign in via Owner / Admin credentials ({PRIMARY_ADMIN_EMAIL}) or verified Google Account to open the BWD-XMD Control Panel.
        </p>
        <button
          type="button"
          onClick={() => openLoginMenu('owner')}
          className="px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-sm hover:bg-cyan-400 cursor-pointer"
        >
          Open Owner / Admin Login
        </button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-[#0B1222]/90 p-10 text-center space-y-3">
        <AlertTriangle className="w-10 h-10 text-rose-400 mx-auto" />
        <h1 className="font-display text-xl font-bold text-white">Access Restricted</h1>
        <p className="text-sm text-slate-300 max-w-md mx-auto">
          Your account ({user.email}) does not hold administrator privileges. Server-side and Firestore security rules enforce strict role-based access.
        </p>
      </div>
    );
  }

  const writeAudit = async (action: string, target: string, details: string) => {
    if (!firebaseUser) return;
    const logRef = doc(collection(db, 'audit_logs'));
    await setDoc(logRef, {
      id: logRef.id,
      actorUid: user.uid,
      actorEmail: user.email || PRIMARY_ADMIN_EMAIL,
      action,
      target,
      details,
      createdAt: serverTimestamp(),
    });
  };

  const handleSavePlatformConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      setConfigSavedMsg('Sign in with your verified Google Admin account to persist shared platform configuration to Firestore.');
      return;
    }
    setSavingConfig(true);
    setConfigSavedMsg('');
    try {
      await setDoc(doc(db, 'platform_config', 'global'), {
        accessFeeKes: Number(feeKes) || 150,
        tvPremiumFeeKes: Number(tvPremiumFeeKes) || 350,
        allAccessFeeKes: Number(allAccessFeeKes) || 500,
        trialEnabled: Boolean(trialEnabled),
        trialDays: Math.min(7, Math.max(1, Number(trialDays) || 3)),
        billingMode,
        defaultAiName: 'BUSH BRAIN',
        defaultAiProvider: aiProvider,
        defaultAiModel: aiModel,
        maintenanceMode,
        maintenanceMessage: maintenanceMessage.trim() || 'Maintenance mode active.',
        updatedBy: user.email || PRIMARY_ADMIN_EMAIL,
        updatedAt: serverTimestamp(),
      });
      await writeAudit(
        'UPDATE_PLATFORM_CONFIG',
        'global',
        `Basic=KSh ${feeKes}, TV=KSh ${tvPremiumFeeKes}, All=KSh ${allAccessFeeKes}, Trial=${trialEnabled}/${trialDays}d`,
      );
      setConfigSavedMsg('Platform configuration saved and applied live.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleUpdateUserRole = async (u: UserProfile, role: UserProfile['role']) => {
    const subStatus = role === 'USER' ? 'FREE' : 'ACTIVE';
    if (firebaseUser) {
      await setDoc(
        doc(db, 'users', u.uid),
        {
          ...u,
          role,
          subscriptionStatus: subStatus,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      await writeAudit('UPDATE_USER_ROLE', u.email, `Role -> ${role}`);
    }
    setUsersList((prev) =>
      prev.map((item) => (item.uid === u.uid ? { ...item, role, subscriptionStatus: subStatus } : item)),
    );
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    const id = `ann-${Date.now().toString(36)}`;
    await setDoc(doc(db, 'announcements', id), {
      id,
      title: annTitle.trim(),
      body: annBody.trim(),
      priority: annPriority,
      isPublished: true,
      authorEmail: user.email || PRIMARY_ADMIN_EMAIL,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAudit('PUBLISH_ANNOUNCEMENT', id, annTitle.trim());
    setAnnTitle('');
    setAnnBody('');
  };

  const handleAddIntegration = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = `int-${Date.now().toString(36)}`;
    const record = {
      id,
      category: intCategory,
      name: intName.trim(),
      endpointUrl: intUrl.trim(),
      authMode: intAuthMode.trim(),
      isConfigured: true,
      lastTestStatus: 'untested',
      lastTestMessage: 'Registered by administrator',
      updatedBy: user.email || PRIMARY_ADMIN_EMAIL,
    };
    if (firebaseUser) {
      await setDoc(doc(db, 'integrations', id), {
        ...record,
        updatedAt: serverTimestamp(),
      });
      await writeAudit('ADD_INTEGRATION_META', id, `${record.name} (${record.category})`);
    }
    setIntegrations((prev) => [record, ...prev]);
    setIntName('');
    setIntUrl('');
  };

  const handleTestIntegration = async (item: (typeof integrations)[number]) => {
    if (!item.endpointUrl) return;
    const headers = await getAuthHeaders();
    const res = await fetch('/api/bots/probe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ url: item.endpointUrl }),
    });
    const data = (await res.json()) as { reachable?: boolean; statusCode?: number; latencyMs?: number; error?: string };
    const status = data.reachable ? 'healthy' : 'error';
    const message = data.reachable
      ? `HTTP ${data.statusCode} in ${data.latencyMs}ms`
      : data.error || 'Connection failed';
    if (firebaseUser) {
      await setDoc(
        doc(db, 'integrations', item.id),
        {
          ...item,
          isConfigured: true,
          lastTestStatus: status,
          lastTestMessage: message,
          updatedBy: user.email || PRIMARY_ADMIN_EMAIL,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }
    setIntegrations((prev) =>
      prev.map((x) => (x.id === item.id ? { ...x, lastTestStatus: status, lastTestMessage: message } : x)),
    );
  };

  const handleExportBackup = () => {
    const backup = {
      exportedAt: new Date().toISOString(),
      platformConfig,
      bots,
      agents,
      channelsCount: channels.length,
      usersCount: usersList.length,
      paymentsCount: paymentsList.length,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bwd-xmd-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeSubscribers = usersList.filter((u) => u.subscriptionStatus === 'ACTIVE').length;
  const pendingPayments = paymentsList.filter((p) => p.status === 'PENDING').length;
  const verifiedPayments = paymentsList.filter((p) => p.status === 'VERIFIED');
  const verifiedRevenue = verifiedPayments.reduce((sum, p) => sum + (p.amountKes || 0), 0);

  return (
    <div className="space-y-6 pb-12">
      {/* Admin & Developer Header */}
      <section className="rounded-2xl neon-panel bg-gradient-to-br from-[#090F22] via-[#0B122B] to-[#130B29] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono tracking-wider text-[#00F0FF]">
              PREMIUM ADMIN &amp; OWNER EXCLUSIVE CONSOLE
            </p>
            <h1 className="font-display text-2xl font-bold text-white">
              BWD-XMD Control & Developer Centre
            </h1>
          </div>
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#040711] border border-[#00F0FF]/25 text-xs font-medium text-slate-200 hover:border-[#00F0FF]/60 cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#00F0FF]" />
            Export JSON Backup
          </button>
        </div>

        {/* Admin & Developer Identity Card */}
        <div className="rounded-xl bg-[#040711]/90 border border-[#00F0FF]/20 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="text-slate-400">
              Developer: <strong className="text-white">GEORGE BUSH</strong>
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="text-slate-400">
              Phone / WhatsApp: <strong className="font-mono text-[#00F0FF]">0768832979</strong>
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="text-slate-400">
              Gmail: <strong className="font-mono text-white">bushgeorge477@gmail.com</strong>
            </span>
          </div>
          <span className="text-[#EC4899] font-semibold">Premium Tier Active</span>
        </div>
      </section>

      {/* Neon Cyber-Rail Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-[#040711] border border-[#00F0FF]/15">
        {[
          { id: 'analytics' as const, label: 'Analytics', icon: Shield },
          { id: 'users' as const, label: 'User Management', icon: Users },
          { id: 'payments' as const, label: 'Plans & Tiers', icon: CreditCard },
          { id: 'tv_trials' as const, label: 'TV & Trials', icon: Tv },
          { id: 'commands' as const, label: 'Commands', icon: Command },
          { id: 'ai_settings' as const, label: 'BUSH BRAIN AI', icon: Sparkles },
          { id: 'announcements' as const, label: 'Announcements', icon: Megaphone },
          { id: 'security' as const, label: 'Security & Audit', icon: Settings },
          { id: 'logs' as const, label: 'Server Logs', icon: FileText },
          { id: 'developer' as const, label: 'Developer & APIs', icon: Terminal },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold'
                  : 'bg-[#090F22]/60 text-slate-300 hover:text-white hover:bg-[#090F22]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'analytics' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Registered Users', val: usersList.length },
            { label: 'Active Subscribers', val: activeSubscribers },
            { label: 'Pending Payments', val: pendingPayments },
            { label: 'Verified Revenue (KSh)', val: verifiedRevenue.toLocaleString() },
            { label: 'Active WhatsApp Bots', val: bots.filter((b) => b.isActive).length },
            { label: 'AI Agents Configured', val: agents.length },
            { label: 'Entertainment Listings', val: channels.length },
            { label: 'Verified Payments', val: verifiedPayments.length },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-5">
              <p className="text-xs text-slate-400">{stat.label}</p>
              <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">{stat.val}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'users' && (
        <div className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 overflow-x-auto">
          <h2 className="font-display text-lg font-semibold text-white mb-4">
            Registered Users ({usersList.length})
          </h2>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                <th className="py-2.5 pr-4">User</th>
                <th className="py-2.5 pr-4">Role</th>
                <th className="py-2.5 pr-4">Subscription</th>
                <th className="py-2.5 pr-4">Credits</th>
                <th className="py-2.5 text-right">Assign Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {usersList.map((u) => (
                <tr key={u.uid}>
                  <td className="py-3 pr-4">
                    <p className="font-medium text-white">{u.displayName}</p>
                    <p className="text-slate-400">{u.email}</p>
                  </td>
                  <td className="py-3 pr-4 font-mono text-cyan-300">{u.role}</td>
                  <td className="py-3 pr-4">{u.subscriptionStatus}</td>
                  <td className="py-3 pr-4 font-mono tabular-nums">{u.credits}</td>
                  <td className="py-3 text-right">
                    <select
                      value={u.role}
                      onChange={(e) => void handleUpdateUserRole(u, e.target.value as UserProfile['role'])}
                      className="px-2.5 py-1.5 rounded-lg bg-[#060913] border border-white/15 text-xs text-white"
                    >
                      <option value="USER">USER</option>
                      <option value="SUBSCRIBER">SUBSCRIBER</option>
                      <option value="ADMIN">ADMIN</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(tab === 'payments' || tab === 'ai_settings' || tab === 'security') && (
        <form
          onSubmit={(e) => void handleSavePlatformConfig(e)}
          className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 space-y-5"
        >
          <h2 className="font-display text-lg font-semibold text-white">
            {tab === 'payments'
              ? 'Subscription Pricing & Billing Mode'
              : tab === 'ai_settings'
                ? 'Dynamic AI Provider & Model Configuration'
                : 'Security & Maintenance Settings'}
          </h2>

          {tab === 'payments' && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1.5">Basic Plan Fee (KSh)</label>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={feeKes}
                  onChange={(e) => setFeeKes(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 font-mono text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1.5">TV Premium Fee (KSh)</label>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={tvPremiumFeeKes}
                  onChange={(e) => setTvPremiumFeeKes(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 font-mono text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1.5">All Access Fee (KSh)</label>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={allAccessFeeKes}
                  onChange={(e) => setAllAccessFeeKes(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 font-mono text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1.5">Access Pass Type</label>
                <select
                  value={billingMode}
                  onChange={(e) =>
                    setBillingMode(e.target.value as 'one_time_pass' | 'monthly_subscription')
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white"
                >
                  <option value="one_time_pass">One-Time Access Pass</option>
                  <option value="monthly_subscription">Recurring Monthly Subscription</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1.5">Free Trial Duration (Days)</label>
                <input
                  type="number"
                  min={1}
                  max={7}
                  value={trialDays}
                  onChange={(e) => setTrialDays(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 font-mono text-sm text-white"
                />
              </div>
              <label className="flex items-center gap-2.5 pt-6 cursor-pointer text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={trialEnabled}
                  onChange={(e) => setTrialEnabled(e.target.checked)}
                  className="w-4 h-4 accent-cyan-400"
                />
                Enable 3-Day Free TV Trial
              </label>
            </div>
          )}

          {tab === 'ai_settings' && (
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1.5">Active AI Provider</label>
                <select
                  value={aiProvider}
                  onChange={(e) => setAiProvider(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white"
                >
                  <option value="gemini">Google Gemini (@google/genai)</option>
                  <option value="openai">OpenAI (Requires OPENAI_API_KEY)</option>
                  <option value="anthropic">Anthropic (Requires ANTHROPIC_API_KEY)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1.5">Active Model</label>
                <select
                  value={aiModel}
                  onChange={(e) => setAiModel(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 font-mono text-sm text-white"
                >
                  <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Default · Fast)</option>
                  <option value="gemini-4-hydrogen">gemini-4-hydrogen (Experimental)</option>
                  <option value="gpt-4o-mini">gpt-4o-mini (OpenAI)</option>
                  <option value="claude-3-5-haiku-latest">claude-3-5-haiku-latest (Anthropic)</option>
                </select>
              </div>
            </div>
          )}

          {tab === 'security' && (
            <div className="space-y-4">
              <label className="flex items-center gap-3 p-4 rounded-xl bg-[#060913] border border-white/10 cursor-pointer">
                <input
                  type="checkbox"
                  checked={maintenanceMode}
                  onChange={(e) => setMaintenanceMode(e.target.checked)}
                  className="w-4 h-4 accent-cyan-400"
                />
                <div>
                  <p className="text-sm font-medium text-white">Enable Maintenance Mode</p>
                  <p className="text-xs text-slate-400">
                    Pauses public workspace access while keeping Administrator access active.
                  </p>
                </div>
              </label>
              <div>
                <label className="block text-xs text-slate-300 mb-1.5">Maintenance Notice</label>
                <input
                  value={maintenanceMessage}
                  onChange={(e) => setMaintenanceMessage(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white"
                />
              </div>
            </div>
          )}

          {configSavedMsg && <p className="text-xs text-emerald-400">{configSavedMsg}</p>}

          <button
            type="submit"
            disabled={savingConfig}
            className="px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-sm hover:bg-cyan-400 cursor-pointer"
          >
            {savingConfig ? 'Applying...' : 'Save Configuration Live'}
          </button>

          {tab === 'security' && (
            <div className="pt-6 border-t border-white/10 space-y-3">
              <h3 className="font-display text-base font-semibold text-white">
                Immutable Audit Logs ({auditLogs.length})
              </h3>
              <div className="divide-y divide-white/10 max-h-64 overflow-y-auto text-xs">
                {auditLogs.map((log) => (
                  <div key={log.id} className="py-2.5 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-mono text-cyan-300">{log.action}</p>
                      <p className="text-slate-400">
                        {log.actorEmail} · {log.details}
                      </p>
                    </div>
                    <span className="font-mono text-slate-500">{log.target}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      )}

      {tab === 'announcements' && (
        <form
          onSubmit={(e) => void handlePublishAnnouncement(e)}
          className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 space-y-4 max-w-2xl"
        >
          <h2 className="font-display text-lg font-semibold text-white">Publish Announcement</h2>
          <input
            required
            value={annTitle}
            onChange={(e) => setAnnTitle(e.target.value)}
            placeholder="Announcement Headline"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white"
          />
          <select
            value={annPriority}
            onChange={(e) => setAnnPriority(e.target.value as 'normal' | 'important' | 'maintenance')}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white"
          >
            <option value="normal">Normal Update</option>
            <option value="important">Important Notice</option>
            <option value="maintenance">Maintenance Window</option>
          </select>
          <textarea
            required
            rows={4}
            value={annBody}
            onChange={(e) => setAnnBody(e.target.value)}
            placeholder="Announcement message body..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white"
          />
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-sm hover:bg-cyan-400 cursor-pointer"
          >
            Publish Live
          </button>
        </form>
      )}

      {tab === 'developer' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-white">
              Server Environment & Integration Diagnostics
            </h2>
            {diagnostics ? (
              <div className="grid md:grid-cols-3 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-[#060913] border border-white/10 space-y-1.5">
                  <p className="font-semibold text-white">Gemini AI SDK</p>
                  <p className={diagnostics.ai.gemini.configured ? 'text-emerald-400' : 'text-amber-300'}>
                    {diagnostics.ai.gemini.configured ? 'Configured & Ready' : 'Missing GEMINI_API_KEY'}
                  </p>
                  <p className="text-slate-400 font-mono">
                    OpenAI: {diagnostics.ai.openai.configured ? 'Ready' : 'Not set'} · Anthropic:{' '}
                    {diagnostics.ai.anthropic.configured ? 'Ready' : 'Not set'}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#060913] border border-white/10 space-y-1.5">
                  <p className="font-semibold text-white">M-Pesa Daraja ({diagnostics.mpesa.env})</p>
                  <p className={diagnostics.mpesa.configured ? 'text-emerald-400' : 'text-amber-300'}>
                    {diagnostics.mpesa.configured ? 'Credentials Configured' : 'Missing Env Keys'}
                  </p>
                  {diagnostics.mpesa.missingKeys.length > 0 && (
                    <p className="text-slate-400 font-mono break-all">
                      Missing: {diagnostics.mpesa.missingKeys.join(', ')}
                    </p>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-[#060913] border border-white/10 space-y-1.5">
                  <p className="font-semibold text-white">WhatsApp Bridge & Cloud API</p>
                  <p
                    className={
                      diagnostics.whatsapp.bridgeConfigured || diagnostics.whatsapp.cloudApiConfigured
                        ? 'text-emerald-400'
                        : 'text-amber-300'
                    }
                  >
                    {diagnostics.whatsapp.bridgeConfigured ? 'Bridge Connected' : 'Bridge Not Configured'}
                  </p>
                  {diagnostics.whatsapp.missingEnv.length > 0 && (
                    <p className="text-slate-400 font-mono break-all">
                      Env: {diagnostics.whatsapp.missingEnv.join(', ')}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400">Loading server diagnostics...</p>
            )}
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            <form
              onSubmit={(e) => void handleAddIntegration(e)}
              className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 space-y-4 h-fit"
            >
              <h3 className="font-display text-base font-semibold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-cyan-400" />
                Register Endpoint / Webhook Metadata
              </h3>
              <select
                value={intCategory}
                onChange={(e) => setIntCategory(e.target.value as typeof intCategory)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white"
              >
                <option value="google_ai_studio">Google AI Studio App</option>
                <option value="whatsapp">WhatsApp Integration</option>
                <option value="mpesa">M-Pesa Daraja Callback</option>
                <option value="ai_provider">AI API Provider</option>
                <option value="webhook">Webhook Endpoint</option>
                <option value="streaming">Streaming Source Metadata</option>
                <option value="social">Social Platform API</option>
              </select>
              <input
                required
                value={intName}
                onChange={(e) => setIntName(e.target.value)}
                placeholder="Integration Name"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white"
              />
              <input
                type="url"
                value={intUrl}
                onChange={(e) => setIntUrl(e.target.value)}
                placeholder="https://endpoint-or-webhook-url"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white"
              />
              <input
                required
                value={intAuthMode}
                onChange={(e) => setIntAuthMode(e.target.value)}
                placeholder="Auth Mode (e.g. Server Env Secret / OAuth)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-sm hover:bg-cyan-400 cursor-pointer"
              >
                Save Integration Record
              </button>
            </form>

            <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 space-y-4">
              <h3 className="font-display text-base font-semibold text-white">
                Registered Integrations ({integrations.length})
              </h3>
              {integrations.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No custom endpoints registered yet. Secrets remain stored exclusively in server environment Secrets.
                </p>
              ) : (
                <div className="divide-y divide-white/10">
                  {integrations.map((item) => (
                    <div key={item.id} className="py-3.5 flex items-center justify-between gap-4 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-white">{item.name}</p>
                        <p className="text-slate-400 font-mono truncate">{item.endpointUrl || 'Server Env Only'}</p>
                        <p className="text-cyan-300 mt-0.5">
                          {item.lastTestStatus === 'healthy' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 inline mr-1 text-emerald-400" />
                          ) : null}
                          {item.lastTestMessage}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {item.endpointUrl && (
                          <button
                            type="button"
                            onClick={() => void handleTestIntegration(item)}
                            className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-cyan-300 hover:bg-white/10 cursor-pointer"
                          >
                            Test
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            if (firebaseUser) {
                              await deleteDoc(doc(db, 'integrations', item.id));
                            }
                            setIntegrations((prev) => prev.filter((x) => x.id !== item.id));
                          }}
                          className="p-1.5 rounded-lg bg-white/5 text-slate-400 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <DevWorkbenchView embedded />
        </div>
      )}

      {tab === 'tv_trials' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-white">
              Active & Historical 3-Day TV Trials ({trialsList.length})
            </h2>
            {trialsList.length === 0 ? (
              <p className="text-xs text-slate-400">No user TV trials recorded yet.</p>
            ) : (
              <div className="divide-y divide-white/10 text-xs">
                {trialsList.map((tr) => (
                  <div key={tr.uid} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-white">{tr.email}</p>
                      <p className="font-mono text-slate-400">
                        {tr.status} · Expires {new Date(tr.expiresAtIso).toLocaleString()}
                      </p>
                    </div>
                    {tr.status === 'ACTIVE' && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (firebaseUser) {
                            await setDoc(
                              doc(db, 'tv_trials', tr.uid),
                              { ...tr, status: 'REVOKED', updatedAt: serverTimestamp() },
                              { merge: true },
                            );
                          }
                          setTrialsList((prev) =>
                            prev.map((x) => (x.uid === tr.uid ? { ...x, status: 'REVOKED' } : x)),
                          );
                          await writeAudit('REVOKE_TV_TRIAL', tr.email, `UID=${tr.uid}`);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 cursor-pointer"
                      >
                        Revoke Trial
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-white">
              TV Channel Availability Health Check ({channels.length})
            </h2>
            <div className="divide-y divide-white/10 max-h-96 overflow-y-auto text-xs">
              {channels.map((ch) => (
                <div key={ch.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-white truncate">{ch.title}</p>
                    <p className="text-slate-400 truncate">
                      {(ch.provider || 'free_tv').toUpperCase()} · {ch.accessTier || 'free'} · {ch.officialUrl}
                    </p>
                    {channelChecks[ch.id] && (
                      <p className="font-mono text-cyan-300 mt-0.5">{channelChecks[ch.id]}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch('/api/tv/check-availability', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ url: ch.streamUrl || ch.officialUrl }),
                      });
                      const data = (await res.json()) as { checkStatus?: string; note?: string };
                      setChannelChecks((prev) => ({
                        ...prev,
                        [ch.id]: `${data.checkStatus || 'checked'} — ${data.note || ''}`,
                      }));
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-cyan-300 hover:bg-white/10 shrink-0 cursor-pointer"
                  >
                    Verify Endpoint
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'commands' && <CommandRegistryView />}

      {tab === 'logs' && (
        <div className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">
              Real-Time Server Activity & Error Logs ({serverLogs.length})
            </h2>
            <button
              type="button"
              onClick={() => void loadServerLogs()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs text-cyan-300 hover:bg-white/10 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh Logs
            </button>
          </div>
          {serverLogs.length === 0 ? (
            <p className="text-xs text-slate-400">No runtime operational events recorded yet.</p>
          ) : (
            <div className="divide-y divide-white/10 max-h-96 overflow-y-auto text-xs font-mono">
              {serverLogs.map((log) => (
                <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span
                      className={`mr-2 uppercase font-bold ${
                        log.level === 'error'
                          ? 'text-rose-400'
                          : log.level === 'warn'
                            ? 'text-amber-300'
                            : 'text-emerald-400'
                      }`}
                    >
                      [{log.level}]
                    </span>
                    <span className="text-cyan-300 mr-2">{log.source}:</span>
                    <span className="text-slate-200">{log.message}</span>
                  </div>
                  <span className="text-slate-500">{new Date(log.timestamp).toLocaleTimeString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
