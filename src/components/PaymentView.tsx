import React, { useEffect, useState } from 'react';
import {
  CreditCard,
  Smartphone,
  CheckCircle2,
  AlertTriangle,
  Clock,
  RefreshCw,
  Sparkles,
  Lock,
  Crown,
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
import { db, getAuthHeaders } from '../lib/firebase.ts';
import { useAuth } from '../context/AuthContext.tsx';

interface MpesaConfigInfo {
  configured: boolean;
  env: string;
  callbackUrlReady: boolean;
  missingKeys: string[];
}

type PlanApiType = 'basic' | 'tv_premium' | 'all_access' | 'one_time_pass' | 'monthly_subscription';

interface PaymentRecordItem {
  id: string;
  phoneMasked: string;
  amountKes: number;
  planType: PlanApiType;
  checkoutRequestId: string;
  mpesaReceipt?: string;
  status: 'PENDING' | 'VERIFIED' | 'FAILED';
  providerMessage: string;
}

type AccessTierId = 'basic' | 'pro' | 'premium';

const ACCESS_TIERS: Array<{
  id: AccessTierId;
  name: 'Basic' | 'Pro' | 'Premium';
  badge: string;
  audience: string;
  description: string;
  features: string[];
  adminOnly?: boolean;
}> = [
  {
    id: 'basic',
    name: 'Basic',
    badge: 'Open Access',
    audience: 'All Visitors & Explorers',
    description:
      'Immediate access to Free Worldwide Live TV, Cinema portals, Audio & Music Hub, public BUSH BRAIN chat, and public BWD-XMD V2.0 tools.',
    features: [
      'In-App Live TV, Cinema & Audio Hub',
      'BUSH BRAIN Core AI & Public Agents',
      'BWD-XMD V2.0 Public Commands & Tools',
      '3-Day TV Preview Trial Eligible',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    badge: 'Subscriber Tier',
    audience: 'Builders, Creators & Subscribers',
    description:
      'Unlocks specialized BUSH BRAIN AI agents, extended WhatsApp pairing & subscriber commands, and full provider TV & Social Hub tools.',
    features: [
      'All 12+ BUSH BRAIN Specialized AI Agents',
      'WhatsApp Pairing & Subscriber Bot Commands',
      'Full Live TV, Cinema & Audio Streaming',
      'Social Media Target Campaigns & Priority Support',
    ],
  },
  {
    id: 'premium',
    name: 'Premium',
    badge: 'Admin & Owner Exclusive',
    audience: 'Authorized Administrators & Owner Only',
    description:
      'Reserved strictly for verified BWD-XMD Administrators and Owner (bushgeorge477@gmail.com) with full platform governance.',
    features: [
      'Admin Control Panel & RBAC Governance',
      'Unlimited BUSH BRAIN AI & Command Suite',
      'Developer Diagnostics, Webhook & Bridge Controls',
      'Live Platform Configuration & Audit Logs',
    ],
    adminOnly: true,
  },
];

export const PaymentView: React.FC = () => {
  const {
    user,
    firebaseUser,
    isAdmin,
    isSubscriber,
    accessTierLabel,
    platformConfig,
    tvTrial,
    trialActive,
    activateFreeTrial,
    openLoginMenu,
    refreshSessionPass,
  } = useAuth();

  const [mpesaConfig, setMpesaConfig] = useState<MpesaConfigInfo | null>(null);
  const [selectedTier, setSelectedTier] = useState<AccessTierId>(isAdmin ? 'premium' : 'pro');
  const [phone, setPhone] = useState('07');
  const [submitting, setSubmitting] = useState(false);
  const [activeTx, setActiveTx] = useState<PaymentRecordItem | null>(null);
  const [checking, setChecking] = useState(false);
  const [trialLoading, setTrialLoading] = useState(false);
  const [trialMessage, setTrialMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [history, setHistory] = useState<PaymentRecordItem[]>([]);

  useEffect(() => {
    const loadConfig = async () => {
      try {
        const res = await fetch('/api/mpesa/config');
        if (res.ok) setMpesaConfig((await res.json()) as MpesaConfigInfo);
      } catch {
        // ignore
      }
    };
    void loadConfig();
  }, []);

  useEffect(() => {
    if (!user) {
      setHistory([]);
      return;
    }
    const localKey = `bwd_local_payments_${user.uid}`;
    if (!firebaseUser) {
      try {
        const raw = localStorage.getItem(localKey);
        setHistory(raw ? (JSON.parse(raw) as PaymentRecordItem[]) : []);
      } catch {
        setHistory([]);
      }
      return;
    }
    const loadPayments = async () => {
      try {
        const q = query(
          collection(db, 'payment_records'),
          where('ownerUid', '==', user.uid),
          orderBy('createdAt', 'desc'),
          limit(20),
        );
        const snap = await getDocs(q);
        setHistory(snap.docs.map((d) => d.data() as PaymentRecordItem));
      } catch {
        // ignore
      }
    };
    void loadPayments();
  }, [user, firebaseUser]);

  const handleActivatePro = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedTier === 'basic') {
      setErrorMsg('Basic tier is already open to all visitors with no activation needed.');
      return;
    }
    if (selectedTier === 'premium') {
      setErrorMsg('Premium tier is strictly restricted to verified BWD-XMD Admins and Owner.');
      return;
    }
    if (!user) {
      openLoginMenu('new_user');
      return;
    }
    setErrorMsg('');
    setSubmitting(true);

    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/mpesa/stk-push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          phone: phone.trim(),
          amountKes: platformConfig.accessFeeKes,
          planType: 'basic',
        }),
      });
      const data = (await res.json()) as {
        transaction?: {
          checkoutRequestId: string;
          phoneMasked: string;
          amountKes: number;
          planType: PlanApiType;
          status: 'PENDING' | 'VERIFIED' | 'FAILED';
          providerMessage: string;
        };
        error?: string;
      };
      if (!res.ok || !data.transaction) {
        throw new Error(data.error || 'Failed to initiate M-Pesa activation prompt.');
      }

      const id = `pay-${Date.now().toString(36)}`;
      const record: PaymentRecordItem = {
        id,
        phoneMasked: data.transaction.phoneMasked,
        amountKes: data.transaction.amountKes,
        planType: data.transaction.planType,
        checkoutRequestId: data.transaction.checkoutRequestId,
        status: 'PENDING',
        providerMessage: data.transaction.providerMessage,
      };
      if (firebaseUser) {
        await setDoc(doc(db, 'payment_records', id), {
          ...record,
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setActiveTx(record);
      setHistory((prev) => {
        const next = [record, ...prev];
        if (!firebaseUser) {
          try {
            localStorage.setItem(`bwd_local_payments_${user.uid}`, JSON.stringify(next.slice(0, 20)));
          } catch {
            // ignore
          }
        }
        return next;
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Activation prompt failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyStatus = async () => {
    if (!activeTx || !user) return;
    setChecking(true);
    setErrorMsg('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(
        `/api/mpesa/status/${encodeURIComponent(activeTx.checkoutRequestId)}`,
        { headers },
      );
      const data = (await res.json()) as {
        transaction?: {
          status: 'PENDING' | 'VERIFIED' | 'FAILED';
          mpesaReceipt?: string;
          providerMessage: string;
        };
        activePass?: { receipt: string } | null;
        error?: string;
      };
      if (!res.ok || !data.transaction) {
        throw new Error(data.error || 'Unable to verify activation status.');
      }
      setActiveTx((prev) =>
        prev
          ? {
              ...prev,
              status: data.transaction!.status,
              mpesaReceipt: data.transaction!.mpesaReceipt,
              providerMessage: data.transaction!.providerMessage,
            }
          : null,
      );
      if (data.transaction.status === 'VERIFIED' || data.activePass) {
        refreshSessionPass(true);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setChecking(false);
    }
  };

  const handleActivateTrial = async () => {
    setTrialLoading(true);
    setTrialMessage('');
    try {
      await activateFreeTrial();
      setTrialMessage(`Your ${platformConfig.trialDays}-day Universal TV preview trial is now active.`);
    } catch (err) {
      setTrialMessage(err instanceof Error ? err.message : 'Unable to activate trial.');
    } finally {
      setTrialLoading(false);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      {/* 3 Tiers Grid: Basic, Pro, Premium (Admin & Owner Only) — No Prices on Main Site */}
      <section className="rounded-2xl neon-panel bg-gradient-to-br from-[#090F22] via-[#0B122B] to-[#130B29] p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-mono tracking-wider text-[#00F0FF]">
              BWD-XMD ACCESS TIERS · CURRENT: {accessTierLabel.toUpperCase()}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Basic · Pro · Premium
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl">
              Explore the ecosystem on Basic, unlock full subscriber agents &amp; tools on Pro, or operate system controls on Premium (exclusively restricted to Admins and the Platform Owner).
            </p>
          </div>
          {platformConfig.trialEnabled && !tvTrial && !isSubscriber && (
            <button
              type="button"
              onClick={() => void handleActivateTrial()}
              disabled={trialLoading}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#00F0FF]/15 border border-[#00F0FF]/40 text-xs font-semibold text-[#00F0FF] hover:bg-[#00F0FF]/25 shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              {user
                ? trialLoading
                  ? 'Activating...'
                  : `Activate ${platformConfig.trialDays}-Day TV Preview`
                : `Sign In for ${platformConfig.trialDays}-Day Preview`}
            </button>
          )}
        </div>

        {trialMessage && <p className="text-xs text-[#00F0FF]">{trialMessage}</p>}
        {trialActive && tvTrial && (
          <div className="p-3.5 rounded-xl bg-[#00F0FF]/10 border border-[#00F0FF]/35 text-xs text-cyan-200">
            TV Preview Trial active until {new Date(tvTrial.expiresAtIso).toLocaleString()}.
          </div>
        )}

        <div className="grid md:grid-cols-3 gap-5">
          {ACCESS_TIERS.map((tier) => {
            const active = selectedTier === tier.id;
            const lockedAdminTier = Boolean(tier.adminOnly && !isAdmin);
            return (
              <button
                key={tier.id}
                type="button"
                onClick={() => setSelectedTier(tier.id)}
                className={`text-left p-6 rounded-2xl border transition-all flex flex-col justify-between gap-5 cursor-pointer ${
                  active
                    ? tier.adminOnly
                      ? 'bg-[#8B5CF6]/15 border-[#EC4899] shadow-[0_0_24px_rgba(236,72,153,0.18)]'
                      : 'bg-[#00F0FF]/10 border-[#00F0FF] shadow-[0_0_24px_rgba(0,240,255,0.15)]'
                    : 'bg-[#040711]/90 border-white/10 hover:border-[#00F0FF]/40'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-mono uppercase tracking-wider ${
                        tier.adminOnly ? 'text-purple-300' : 'text-cyan-300'
                      }`}
                    >
                      {tier.badge}
                    </span>
                    {tier.adminOnly && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-300">
                        {isAdmin ? <Crown className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                        {isAdmin ? 'Admin Active' : 'Restricted'}
                      </span>
                    )}
                  </div>
                  <p className="font-display text-2xl font-bold text-white">{tier.name}</p>
                  <p className="text-[11px] text-slate-400">{tier.audience}</p>
                  <p className="text-xs text-slate-300 leading-relaxed">{tier.description}</p>
                  <ul className="space-y-2 pt-2 text-xs text-slate-300">
                    {tier.features.map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <CheckCircle2
                          className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                            tier.adminOnly ? 'text-purple-400' : 'text-emerald-400'
                          }`}
                        />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <span
                  className={`text-xs font-semibold ${
                    lockedAdminTier
                      ? 'text-purple-300'
                      : active
                        ? 'text-cyan-300'
                        : 'text-slate-400'
                  }`}
                >
                  {lockedAdminTier
                    ? 'Admins & Owner Only'
                    : active
                      ? `${tier.name} Selected`
                      : `Select ${tier.name}`}
                </span>
              </button>
            );
          })}
        </div>

        {isAdmin && (
          <div className="p-4 rounded-xl bg-purple-500/10 border border-purple-400/30 flex items-center gap-3 text-sm text-purple-200">
            <Crown className="w-5 h-5 shrink-0 text-purple-300" />
            <span>
              Premium Tier is unlocked on your verified Admin / Owner account.
            </span>
          </div>
        )}

        {!isAdmin && isSubscriber && (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-400/30 flex items-center gap-3 text-sm text-emerald-300">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>Your account holds active Pro tier access.</span>
          </div>
        )}

        {selectedTier === 'pro' && mpesaConfig && !mpesaConfig.configured && (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-400/30 flex items-start gap-3 text-xs text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
            <div className="space-y-1">
              <p className="font-semibold">M-Pesa Daraja Activation Gateway Pending Setup</p>
              <p className="text-amber-100/85">
                Missing server environment keys:{' '}
                <span className="font-mono">{mpesaConfig.missingKeys.join(', ')}</span>. Configure these in Secrets to enable live Pro activation prompts.
              </p>
            </div>
          </div>
        )}

        <div className="grid lg:grid-cols-12 gap-6">
          <form
            onSubmit={(e) => void handleActivatePro(e)}
            className="lg:col-span-6 p-6 rounded-xl bg-[#060913] border border-white/10 space-y-4"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-medium">Selected Access Tier</span>
              <span className="font-display font-bold text-cyan-300">
                {selectedTier === 'basic'
                  ? 'Basic'
                  : selectedTier === 'pro'
                    ? 'Pro'
                    : 'Premium (Admin & Owner Only)'}
              </span>
            </div>

            {selectedTier === 'pro' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  M-Pesa Phone Number for Pro Activation
                </label>
                <div className="relative">
                  <Smartphone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0768832979 or 254768832979"
                    className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-xl bg-[#090F22] border border-[#00F0FF]/25 font-mono text-sm text-white focus:outline-none focus:border-[#00F0FF]"
                  />
                </div>
              </div>
            )}

            {selectedTier === 'premium' && !isAdmin && (
              <div className="p-3.5 rounded-xl bg-purple-500/10 border border-[#EC4899]/35 text-xs text-purple-200 flex items-start gap-2">
                <Lock className="w-4 h-4 shrink-0 mt-0.5 text-[#EC4899]" />
                <span>
                  Premium tier cannot be purchased or unlocked by standard accounts—it is strictly reserved for verified Admins and the Owner (GEORGE BUSH · 0768832979).
                </span>
              </div>
            )}

            {errorMsg && (
              <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg p-3">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || (selectedTier === 'premium' && !isAdmin)}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-sm hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              <CreditCard className="w-4 h-4" />
              {selectedTier === 'basic'
                ? 'Basic Tier Active'
                : selectedTier === 'premium'
                  ? isAdmin
                    ? 'Premium Active (Owner / Admin)'
                    : 'Restricted to Admins & Owner'
                  : user
                    ? submitting
                      ? 'Sending Activation Prompt...'
                      : 'Activate Pro via M-Pesa'
                    : 'Sign In to Activate Pro'}
            </button>
          </form>

          <div className="lg:col-span-6 p-6 rounded-xl bg-[#060913] border border-white/10 space-y-4">
            <h2 className="font-display text-base font-semibold text-white">
              Tier Verification Status
            </h2>
            {activeTx ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Reference</span>
                  <span className="font-mono text-slate-200">{activeTx.checkoutRequestId}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Status</span>
                  <span
                    className={`inline-flex items-center gap-1.5 font-semibold ${
                      activeTx.status === 'VERIFIED'
                        ? 'text-emerald-400'
                        : activeTx.status === 'FAILED'
                          ? 'text-rose-400'
                          : 'text-amber-300'
                    }`}
                  >
                    {activeTx.status === 'VERIFIED' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <Clock className="w-3.5 h-3.5" />
                    )}
                    {activeTx.status}
                  </span>
                </div>
                <p className="text-xs text-slate-300">{activeTx.providerMessage}</p>
                {activeTx.mpesaReceipt && (
                  <p className="text-xs font-mono text-emerald-300">
                    Receipt: {activeTx.mpesaReceipt}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => void handleVerifyStatus()}
                  disabled={checking}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/10 border border-white/15 text-xs font-medium text-white hover:bg-white/15 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {checking ? 'Querying Daraja...' : 'Verify Activation Status'}
                </button>
              </div>
            ) : (
              <ol className="space-y-2 text-xs text-slate-300 list-decimal list-inside leading-relaxed">
                <li><strong>Basic</strong> is immediately open across Free Worldwide TV, Audio Hub, and core AI.</li>
                <li><strong>Pro</strong> unlocks specialized AI agents, WhatsApp pairing &amp; subscriber bot features.</li>
                <li><strong>Premium</strong> is permanently locked to verified Admins and the Platform Owner.</li>
              </ol>
            )}
          </div>
        </div>
      </section>

      {/* Activation History */}
      <section className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-white">Activation History</h2>
        {history.length === 0 ? (
          <p className="text-xs text-slate-400">No tier activation records on this account yet.</p>
        ) : (
          <div className="divide-y divide-white/10">
            {history.map((tx) => (
              <div key={tx.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-medium text-white">
                    Pro Tier Activation · {tx.planType.replace(/_/g, ' ').toUpperCase()}
                  </p>
                  <p className="text-slate-400 font-mono">
                    {tx.phoneMasked} · Ref: {tx.mpesaReceipt || tx.checkoutRequestId}
                  </p>
                </div>
                <span
                  className={`font-semibold ${
                    tx.status === 'VERIFIED'
                      ? 'text-emerald-400'
                      : tx.status === 'FAILED'
                        ? 'text-rose-400'
                        : 'text-amber-300'
                  }`}
                >
                  {tx.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
