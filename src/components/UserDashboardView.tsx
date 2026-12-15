import React, { useEffect, useState } from 'react';
import {
  User,
  Copy,
  Check,
  LifeBuoy,
  MessageSquarePlus,
  Activity,
  Sliders,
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
import { db } from '../lib/firebase.ts';
import { useAuth } from '../context/AuthContext.tsx';
import type { NavSection } from './HomeView.tsx';

interface UserDashboardViewProps {
  mode: 'dashboard' | 'support';
  language: 'en' | 'sw' | 'fr';
  onLanguageChange: (lang: 'en' | 'sw' | 'fr') => void;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
  highContrast: boolean;
  onToggleHighContrast: () => void;
  health: { status: string; uptimeSeconds?: number; services: Record<string, string> } | null;
  onNavigate: (section: NavSection) => void;
}

export const UserDashboardView: React.FC<UserDashboardViewProps> = ({
  mode,
  language,
  onLanguageChange,
  reducedMotion,
  onToggleReducedMotion,
  highContrast,
  onToggleHighContrast,
  health,
  onNavigate,
}) => {
  const { user, firebaseUser, profile, isAdmin, isSubscriber, accessTierLabel, tvTrial, trialActive, hasTvPremiumAccess, openLoginMenu, updateProfilePreferences, signOutUser } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);

  // Support ticket state
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketCategory, setTicketCategory] = useState<'billing' | 'bots' | 'ai' | 'streaming' | 'account' | 'other'>('account');
  const [ticketMessage, setTicketMessage] = useState('');
  const [tickets, setTickets] = useState<Array<{ id: string; subject: string; status: string; category: string }>>([]);
  const [ticketSaved, setTicketSaved] = useState(false);

  // Feedback state
  const [rating, setRating] = useState(5);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);

  useEffect(() => {
    if (profile?.displayName) setDisplayName(profile.displayName);
  }, [profile?.displayName]);

  useEffect(() => {
    if (!user) return;
    if (!firebaseUser) {
      try {
        const raw = localStorage.getItem(`bwd_local_tickets_${user.uid}`);
        setTickets(raw ? (JSON.parse(raw) as Array<{ id: string; subject: string; status: string; category: string }>) : []);
      } catch {
        setTickets([]);
      }
      return;
    }
    const loadTickets = async () => {
      try {
        const q = query(
          collection(db, 'support_tickets'),
          where('ownerUid', '==', user.uid),
          orderBy('createdAt', 'desc'),
          limit(10),
        );
        const snap = await getDocs(q);
        setTickets(
          snap.docs.map((d) => d.data() as { id: string; subject: string; status: string; category: string }),
        );
      } catch {
        // ignore
      }
    };
    void loadTickets();
  }, [user, firebaseUser]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    setSavingProfile(true);
    try {
      await updateProfilePreferences({
        displayName: displayName.trim() || profile.displayName,
        language,
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const referralUrl = profile
    ? `${window.location.origin}/?ref=${encodeURIComponent(profile.referralCode)}`
    : '';

  const copyReferral = async () => {
    if (!referralUrl) return;
    await navigator.clipboard.writeText(referralUrl);
    setCopiedRef(true);
    window.setTimeout(() => setCopiedRef(false), 2000);
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openLoginMenu('new_user');
      return;
    }
    const id = `tkt-${Date.now().toString(36)}`;
    const nextTicket = { id, subject: ticketSubject.trim(), status: 'OPEN', category: ticketCategory };
    if (firebaseUser) {
      await setDoc(doc(db, 'support_tickets', id), {
        ...nextTicket,
        ownerUid: user.uid,
        message: ticketMessage.trim(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      try {
        const nextList = [nextTicket, ...tickets].slice(0, 20);
        localStorage.setItem(`bwd_local_tickets_${user.uid}`, JSON.stringify(nextList));
      } catch {
        // ignore
      }
    }
    setTickets((prev) => [nextTicket, ...prev]);
    setTicketSubject('');
    setTicketMessage('');
    setTicketSaved(true);
    window.setTimeout(() => setTicketSaved(false), 3000);
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openLoginMenu('new_user');
      return;
    }
    const id = `fb-${Date.now().toString(36)}`;
    if (firebaseUser) {
      await setDoc(doc(db, 'feedback', id), {
        id,
        ownerUid: user.uid,
        rating,
        category: 'ecosystem',
        comment: feedbackComment.trim(),
        createdAt: serverTimestamp(),
      });
    }
    setFeedbackComment('');
    setFeedbackSent(true);
    window.setTimeout(() => setFeedbackSent(false), 3000);
  };

  return (
    <div className="space-y-8 pb-12">
      {mode === 'dashboard' && (
        <>
          <section className="rounded-2xl neon-panel bg-gradient-to-br from-[#090F22] via-[#0B122B] to-[#130B29] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#00F0FF]/20 to-[#8B5CF6]/20 border border-[#00F0FF]/40 flex items-center justify-center text-[#00F0FF]">
                <User className="w-6 h-6" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-bold text-white">
                  {profile?.displayName || user?.displayName || 'Guest Operator'}
                </h1>
                <p className="text-xs text-slate-400">
                  {user?.email || 'Not signed in'} ·{' '}
                  <span className="text-[#00F0FF] font-medium">
                    {isAdmin ? 'Premium (Admin & Owner)' : isSubscriber ? 'Pro Subscriber' : 'Basic Tier'}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              {user ? (
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="px-4 py-2 rounded-xl bg-[#040711] border border-white/15 text-xs font-medium text-slate-200 hover:border-[#00F0FF]/45 cursor-pointer"
                >
                  Sign Out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openLoginMenu('new_user')}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-semibold text-xs hover:brightness-110 cursor-pointer"
                >
                  Open Login Menu
                </button>
              )}
              {!isSubscriber && (
                <button
                  type="button"
                  onClick={() => onNavigate('payments')}
                  className="px-4 py-2 rounded-xl bg-[#00F0FF]/15 border border-[#00F0FF]/40 text-xs font-semibold text-[#00F0FF] hover:bg-[#00F0FF]/25 cursor-pointer"
                >
                  Upgrade to Pro
                </button>
              )}
            </div>
          </section>

          <div className="grid md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-5 space-y-1">
              <p className="text-xs text-slate-400">Access Tier</p>
              <p className="font-display text-xl font-bold text-white">
                {isAdmin
                  ? 'Premium (Admin / Owner)'
                  : isSubscriber
                    ? `${accessTierLabel} Access`
                    : trialActive
                      ? 'Basic + 3-Day Trial'
                      : 'Basic'}
              </p>
              <p className="text-xs text-slate-400">
                {hasTvPremiumAccess
                  ? tvTrial && trialActive
                    ? `Trial expires ${new Date(tvTrial.expiresAtIso).toLocaleDateString()}`
                    : 'Full TV & Pro tools unlocked'
                  : 'Free Worldwide TV & Audio open'}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-5 space-y-1">
              <p className="text-xs text-slate-400">BUSH BRAIN Credits</p>
              <p className="font-mono text-xl font-bold text-cyan-300 tabular-nums">
                {isAdmin ? 'Unlimited' : profile?.credits ?? 20}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-5 space-y-1">
              <p className="text-xs text-slate-400">Referral Code</p>
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-base font-semibold text-white truncate">
                  {profile?.referralCode || 'Sign in to view'}
                </p>
                {profile && (
                  <button
                    type="button"
                    onClick={() => void copyReferral()}
                    className="p-1.5 rounded-lg bg-white/5 text-cyan-300 hover:bg-white/10 cursor-pointer"
                    aria-label="Copy referral link"
                  >
                    {copiedRef ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Account Settings & Accessibility */}
          <div className="grid lg:grid-cols-2 gap-6">
            <form
              onSubmit={(e) => void handleSaveProfile(e)}
              className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 space-y-4"
            >
              <h2 className="font-display text-lg font-semibold text-white">Account Settings</h2>
              <div>
                <label className="block text-xs text-slate-300 mb-1.5">Display Name</label>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  disabled={!user}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white disabled:opacity-50"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1.5">Platform Language</label>
                <select
                  value={language}
                  onChange={(e) => onLanguageChange(e.target.value as 'en' | 'sw' | 'fr')}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white"
                >
                  <option value="en">English</option>
                  <option value="sw">Kiswahili</option>
                  <option value="fr">Français</option>
                </select>
              </div>
              {user && (
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 cursor-pointer"
                >
                  {savingProfile ? 'Saving...' : 'Save Settings'}
                </button>
              )}
            </form>

            <div className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
                <Sliders className="w-4 h-4 text-cyan-400" />
                Accessibility Preferences
              </h2>
              <label className="flex items-center justify-between p-3.5 rounded-xl bg-[#060913] border border-white/10 cursor-pointer">
                <div>
                  <p className="text-sm font-medium text-white">Reduced Motion</p>
                  <p className="text-xs text-slate-400">Minimize animations and skyline motion</p>
                </div>
                <input
                  type="checkbox"
                  checked={reducedMotion}
                  onChange={onToggleReducedMotion}
                  className="w-4 h-4 accent-cyan-400"
                />
              </label>
              <label className="flex items-center justify-between p-3.5 rounded-xl bg-[#060913] border border-white/10 cursor-pointer">
                <div>
                  <p className="text-sm font-medium text-white">High Contrast Mode</p>
                  <p className="text-xs text-slate-400">Increase foreground and border contrast</p>
                </div>
                <input
                  type="checkbox"
                  checked={highContrast}
                  onChange={onToggleHighContrast}
                  className="w-4 h-4 accent-cyan-400"
                />
              </label>
            </div>
          </div>
        </>
      )}

      {/* Support, Status & Feedback */}
      <div className="grid lg:grid-cols-12 gap-6">
        <form
          onSubmit={(e) => void handleSubmitTicket(e)}
          className="lg:col-span-6 rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
            <LifeBuoy className="w-4 h-4 text-cyan-400" />
            Customer Support Centre
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              minLength={3}
              value={ticketSubject}
              onChange={(e) => setTicketSubject(e.target.value)}
              placeholder="Subject"
              className="px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white"
            />
            <select
              value={ticketCategory}
              onChange={(e) => setTicketCategory(e.target.value as typeof ticketCategory)}
              className="px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white"
            >
              <option value="account">Account</option>
              <option value="billing">M-Pesa Billing</option>
              <option value="bots">WhatsApp Bots & V2.0</option>
              <option value="ai">BUSH BRAIN AI</option>
              <option value="streaming">Universal TV Centre</option>
              <option value="other">Other</option>
            </select>
          </div>
          <textarea
            required
            minLength={5}
            rows={3}
            value={ticketMessage}
            onChange={(e) => setTicketMessage(e.target.value)}
            placeholder="Describe your question or issue..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-white/15 text-sm text-white"
          />
          {ticketSaved && <p className="text-xs text-emerald-400">Support ticket submitted.</p>}
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 cursor-pointer"
          >
            {user ? 'Submit Support Ticket' : 'Sign In to Open Ticket'}
          </button>

          {tickets.length > 0 && (
            <div className="pt-3 border-t border-white/10 space-y-2">
              <p className="text-xs font-medium text-slate-400">Your Recent Tickets</p>
              {tickets.map((t) => (
                <div key={t.id} className="flex items-center justify-between text-xs">
                  <span className="text-slate-200 truncate">{t.subject}</span>
                  <span className="text-cyan-300 font-mono">{t.status}</span>
                </div>
              ))}
            </div>
          )}
        </form>

        <div className="lg:col-span-6 space-y-6">
          <div className="rounded-2xl neon-panel bg-[#090F22]/90 p-6 space-y-3">
            <h2 className="font-display text-lg font-semibold text-white">
              Official Admin &amp; Developer Desk
            </h2>
            <div className="divide-y divide-white/10 text-xs">
              <div className="py-2 flex justify-between gap-3">
                <span className="text-slate-400">Developer</span>
                <span className="font-semibold text-white">GEORGE BUSH</span>
              </div>
              <div className="py-2 flex justify-between gap-3">
                <span className="text-slate-400">Phone / WhatsApp</span>
                <span className="font-mono text-[#00F0FF]">0768832979 (+254768832979)</span>
              </div>
              <div className="py-2 flex justify-between gap-3">
                <span className="text-slate-400">Official Gmail</span>
                <span className="font-mono text-white">bushgeorge477@gmail.com</span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#00F0FF]/15 bg-[#090F22]/90 p-6 space-y-3">
            <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#00F0FF]" />
              Live System Status
            </h2>
            {health ? (
              <div className="divide-y divide-white/10 text-xs">
                <div className="py-2 flex justify-between">
                  <span className="text-slate-400">Overall Status</span>
                  <span className="text-emerald-400 font-semibold capitalize">{health.status}</span>
                </div>
                {Object.entries(health.services).map(([k, v]) => (
                  <div key={k} className="py-2 flex justify-between">
                    <span className="text-slate-300 capitalize">{k.replace(/([A-Z])/g, ' $1')}</span>
                    <span className="font-mono text-[#00F0FF]">{v}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">Checking system status...</p>
            )}
          </div>

          <form
            onSubmit={(e) => void handleSubmitFeedback(e)}
            className="rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 space-y-3"
          >
            <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
              <MessageSquarePlus className="w-4 h-4 text-cyan-400" />
              Platform Feedback
            </h2>
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <span>Rating:</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  className={`w-7 h-7 rounded-lg font-mono cursor-pointer ${
                    rating >= n ? 'bg-cyan-500 text-slate-950 font-bold' : 'bg-white/5 text-slate-400'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
            <textarea
              required
              minLength={3}
              rows={2}
              value={feedbackComment}
              onChange={(e) => setFeedbackComment(e.target.value)}
              placeholder="Share suggestions for BWD-XMD..."
              className="w-full px-3.5 py-2 rounded-xl bg-[#060913] border border-white/15 text-sm text-white"
            />
            {feedbackSent && <p className="text-xs text-emerald-400">Thank you for your feedback.</p>}
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-white/10 border border-white/15 text-xs font-medium text-white hover:bg-white/15 cursor-pointer"
            >
              Send Feedback
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
