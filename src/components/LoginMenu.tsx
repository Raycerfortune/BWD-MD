import React, { useEffect, useState } from 'react';
import {
  UserPlus,
  LogIn,
  ShieldCheck,
  Sparkles,
  Tv,
  QrCode,
  User,
  CreditCard,
  LogOut,
  RefreshCw,
  Check,
  Copy,
  AlertCircle,
  X,
  Smartphone,
  Globe,
  Shield,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import type { NavSection } from './HomeView.tsx';

interface LoginMenuProps {
  variant?: 'modal' | 'page';
  onNavigate: (section: NavSection, extra?: { agentId?: string }) => void;
  onLanguageSync?: (lang: 'en' | 'sw' | 'fr') => void;
}

function formatAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in popup was closed before finishing. Click the button again to complete login.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the sign-in popup. Allow popups for this site and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while connecting to Google Sign-In. Check your connection and retry.';
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'Could not complete sign-in. Please try again.';
}

export const LoginMenu: React.FC<LoginMenuProps> = ({
  variant = 'page',
  onNavigate,
  onLanguageSync,
}) => {
  const {
    user,
    profile,
    isAdmin,
    isSubscriber,
    accessTierLabel,
    loginMenuOpen,
    loginMenuTab,
    isNewUserProfile,
    openLoginMenu,
    closeLoginMenu,
    clearNewUserWelcome,
    signInWithOptions,
    switchAccount,
    updateProfilePreferences,
    signOutUser,
  } = useAuth();
  const { isInstalled } = usePWAInstall();

  const [tab, setTab] = useState<'new_user' | 'returning'>(loginMenuTab);
  const [displayName, setDisplayName] = useState('');
  const [language, setLanguage] = useState<'en' | 'sw' | 'fr'>(() => {
    try {
      const saved = localStorage.getItem('bwd_xmd_lang');
      return saved === 'sw' || saved === 'fr' ? saved : 'en';
    } catch {
      return 'en';
    }
  });
  const [referralCode, setReferralCode] = useState(() => {
    try {
      return localStorage.getItem('bwd_xmd_ref') || '';
    } catch {
      return '';
    }
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copiedRef, setCopiedRef] = useState(false);
  const [savingLang, setSavingLang] = useState(false);

  useEffect(() => {
    setTab(loginMenuTab);
  }, [loginMenuTab]);

  useEffect(() => {
    if (profile?.language) {
      setLanguage(profile.language);
    }
  }, [profile?.language]);

  useEffect(() => {
    if (variant !== 'modal' || !loginMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLoginMenu();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [variant, loginMenuOpen, closeLoginMenu]);

  if (variant === 'modal' && !loginMenuOpen) {
    return null;
  }

  const handleNewUserSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await signInWithOptions({
        displayName: displayName.trim() || undefined,
        language,
        referralCode: referralCode.trim() || undefined,
      });
      onLanguageSync?.(language);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReturningSignIn = async () => {
    setError('');
    setBusy(true);
    try {
      await signInWithOptions();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGuestContinue = () => {
    setError('');
    if (variant === 'modal') {
      closeLoginMenu();
    } else {
      onNavigate('home');
    }
  };

  const handleCopyReferral = async () => {
    if (!profile?.referralCode) return;
    const shareUrl = `${window.location.origin}/?ref=${encodeURIComponent(profile.referralCode)}`;
    await navigator.clipboard.writeText(shareUrl);
    setCopiedRef(true);
    window.setTimeout(() => setCopiedRef(false), 2000);
  };

  const handleQuickLangChange = async (nextLang: 'en' | 'sw' | 'fr') => {
    setLanguage(nextLang);
    onLanguageSync?.(nextLang);
    if (user && profile) {
      setSavingLang(true);
      try {
        await updateProfilePreferences({ language: nextLang });
      } finally {
        setSavingLang(false);
      }
    }
  };

  const handleNavigateFromMenu = (section: NavSection) => {
    if (variant === 'modal') closeLoginMenu();
    onNavigate(section);
  };

  const cardBody = (
    <div className="w-full rounded-2xl neon-panel bg-[#090F22]/95 border border-[#00F0FF]/30 shadow-[0_0_50px_rgba(0,240,255,0.14)] overflow-hidden">
      {/* Top Header */}
      <div className="px-6 py-5 border-b border-[#00F0FF]/15 bg-gradient-to-r from-[#090F22] via-[#0B142E] to-[#120B2B] flex items-start justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#00F0FF]">
            BWD-XMD Powered by Bush
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-white text-balance">
            {user ? 'Account & Login Menu' : 'New User & Member Login Menu'}
          </h2>
          <p className="text-xs text-slate-300">
            {isInstalled
              ? 'Downloaded App Active · Sign in to sync credits, WhatsApp bots, and Live TV access.'
              : 'Set up your new profile or sign in to unlock AI credits and sync across devices.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton compact />
          {variant === 'modal' && (
            <button
              type="button"
              onClick={closeLoginMenu}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#040711] border border-white/15 text-slate-300 hover:text-white hover:border-[#00F0FF]/45 cursor-pointer"
              aria-label="Close login menu"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      <div className="p-6 space-y-6">
        {/* App Download / Install Status Strip */}
        <div className="rounded-xl bg-[#040711]/90 border border-[#00F0FF]/20 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Smartphone className="w-4 h-4 text-[#00F0FF] shrink-0" />
            <p className="text-xs text-slate-200">
              {isInstalled
                ? 'Installed BWD-XMD App detected on this device.'
                : 'New download? Sign in once to keep your account synced on mobile and web.'}
            </p>
          </div>
          <span className="text-[11px] font-mono text-[#00F0FF] shrink-0">
            {user ? `${accessTierLabel} Tier` : 'Basic Guest Mode'}
          </span>
        </div>

        {!user ? (
          <>
            {/* Mode Switcher: New User vs Returning Member */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#040711] border border-white/10">
              <button
                type="button"
                onClick={() => {
                  setTab('new_user');
                  openLoginMenu('new_user');
                  setError('');
                }}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  tab === 'new_user'
                    ? 'bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>New User Setup</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('returning');
                  openLoginMenu('returning');
                  setError('');
                }}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  tab === 'returning'
                    ? 'bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>Returning Member</span>
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-200"
              >
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {tab === 'new_user' ? (
              <form onSubmit={(e) => void handleNewUserSignIn(e)} className="space-y-5">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="login-menu-display-name"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Operator Display Name
                    </label>
                    <input
                      id="login-menu-display-name"
                      type="text"
                      maxLength={80}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Alex Cyber (optional)"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="login-menu-language"
                      className="block text-xs font-medium text-slate-300 mb-1.5"
                    >
                      Preferred Language
                    </label>
                    <select
                      id="login-menu-language"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as 'en' | 'sw' | 'fr')}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-sm text-white focus:outline-none focus:border-[#00F0FF]"
                    >
                      <option value="en">English (EN)</option>
                      <option value="sw">Kiswahili (SW)</option>
                      <option value="fr">Français (FR)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-menu-referral"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Referral / Invite Code (Optional)
                  </label>
                  <input
                    id="login-menu-referral"
                    type="text"
                    maxLength={24}
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value)}
                    placeholder="e.g. BWD-XXXXXX"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
                  />
                </div>

                {/* New Account Starter Benefits */}
                <div className="rounded-xl border border-[#8B5CF6]/30 bg-[#040711]/75 p-4 space-y-2.5">
                  <p className="text-xs font-semibold text-[#00F0FF]">
                    Included Instantly on Your New Basic Account
                  </p>
                  <ul className="space-y-1.5 text-xs text-slate-300">
                    <li className="flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-[#00F0FF] shrink-0" />
                      <span>
                        <strong className="text-white tabular-nums">20</strong> free BUSH BRAIN AI starter credits
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Tv className="w-3.5 h-3.5 text-[#EC4899] shrink-0" />
                      <span>Free Worldwide Live TV, Cinejoy cinema &amp; in-app Audio/Music streams</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <QrCode className="w-3.5 h-3.5 text-[#8B5CF6] shrink-0" />
                      <span>WhatsApp Bot Pairing (0768832979), V2.0 tools &amp; personal referral link</span>
                    </li>
                  </ul>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-bold text-sm hover:brightness-110 transition-all disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4 shrink-0" />
                    <span>{busy ? 'Opening Google Sign-In...' : 'Create Account & Sign In with Google'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleGuestContinue}
                    className="min-h-[48px] px-4 py-3 rounded-xl bg-[#040711] border border-white/15 text-xs font-medium text-slate-300 hover:text-white hover:border-[#00F0FF]/40 transition-colors cursor-pointer"
                  >
                    Continue as Guest
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-5">
                <div className="rounded-xl border border-[#00F0FF]/25 bg-[#040711]/80 p-5 space-y-2.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <ShieldCheck className="w-4 h-4 text-[#00F0FF]" />
                    <span>Restore Your BWD-XMD Profile</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Sign in with your verified Google account to restore your Basic, Pro, or Admin/Owner Premium tier, remaining AI credits, TV trials, and linked WhatsApp bot sessions.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleReturningSignIn()}
                    className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-bold text-sm hover:brightness-110 transition-all disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogIn className="w-4 h-4 shrink-0" />
                    <span>{busy ? 'Signing In...' : 'Sign In with Google'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleGuestContinue}
                    className="min-h-[48px] px-4 py-3 rounded-xl bg-[#040711] border border-white/15 text-xs font-medium text-slate-300 hover:text-white hover:border-[#00F0FF]/40 transition-colors cursor-pointer"
                  >
                    Browse Free Mode
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="space-y-5">
            {isNewUserProfile && (
              <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 p-4 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-emerald-300">
                    Welcome to BWD-XMD! New Account Created
                  </p>
                  <p className="text-xs text-slate-200">
                    Your Basic account is active with{' '}
                    <span className="font-mono font-bold text-white tabular-nums">
                      {profile?.credits ?? 20}
                    </span>{' '}
                    starter AI credits.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={clearNewUserWelcome}
                  className="text-xs text-emerald-200 hover:underline shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Signed-In Profile Summary */}
            <div className="rounded-xl border border-[#00F0FF]/25 bg-[#040711]/90 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#00F0FF]/25 to-[#8B5CF6]/25 border border-[#00F0FF]/45 flex items-center justify-center text-[#00F0FF] shrink-0">
                  <User className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-lg font-bold text-white truncate">
                    {profile?.displayName || user.displayName || 'Operator'}
                  </p>
                  <p className="text-xs text-slate-400 truncate">{user.email}</p>
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <div className="text-right">
                  <p className="text-[11px] text-slate-400">Access Tier</p>
                  <p className="text-sm font-bold text-[#00F0FF]">
                    {isAdmin ? 'Premium (Admin)' : isSubscriber ? 'Pro Access' : 'Basic'}
                  </p>
                </div>
                <div className="h-8 w-px bg-white/10" />
                <div className="text-right">
                  <p className="text-[11px] text-slate-400">AI Credits</p>
                  <p className="text-sm font-mono font-bold text-white tabular-nums">
                    {isAdmin ? 'Unlimited' : (profile?.credits ?? 20)}
                  </p>
                </div>
              </div>
            </div>

            {/* Referral + Language Row */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-white/10 bg-[#040711]/75 p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-400">Your Referral Code</p>
                  <p className="font-mono text-sm font-bold text-white truncate">
                    {profile?.referralCode || 'Generating...'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyReferral()}
                  disabled={!profile?.referralCode}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#00F0FF]/15 border border-[#00F0FF]/35 text-xs font-medium text-[#00F0FF] hover:bg-[#00F0FF]/25 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {copiedRef ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedRef ? 'Copied' : 'Copy Link'}
                </button>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#040711]/75 p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <Globe className="w-4 h-4 text-[#00F0FF]" />
                  <span>Language</span>
                </div>
                <select
                  aria-label="Account language"
                  value={language}
                  disabled={savingLang}
                  onChange={(e) => void handleQuickLangChange(e.target.value as 'en' | 'sw' | 'fr')}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#090F22] border border-white/15 text-xs text-white focus:outline-none focus:border-[#00F0FF]"
                >
                  <option value="en">English</option>
                  <option value="sw">Kiswahili</option>
                  <option value="fr">Français</option>
                </select>
              </div>
            </div>

            {/* Quick Navigation Menu */}
            <div className="grid sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleNavigateFromMenu('dashboard')}
                className="min-h-[48px] px-4 py-3 rounded-xl bg-[#040711] border border-[#00F0FF]/25 hover:border-[#00F0FF]/60 text-left flex items-center gap-3 cursor-pointer"
              >
                <User className="w-4 h-4 text-[#00F0FF] shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-white">User Dashboard</p>
                  <p className="text-[11px] text-slate-400">Profile, tickets &amp; stats</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleNavigateFromMenu('pairing')}
                className="min-h-[48px] px-4 py-3 rounded-xl bg-[#040711] border border-[#8B5CF6]/25 hover:border-[#8B5CF6]/60 text-left flex items-center gap-3 cursor-pointer"
              >
                <QrCode className="w-4 h-4 text-[#8B5CF6] shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-white">WhatsApp Pairing</p>
                  <p className="text-[11px] text-slate-400">Link bot number 0768832979</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleNavigateFromMenu('entertainment')}
                className="min-h-[48px] px-4 py-3 rounded-xl bg-[#040711] border border-[#EC4899]/25 hover:border-[#EC4899]/60 text-left flex items-center gap-3 cursor-pointer"
              >
                <Tv className="w-4 h-4 text-[#EC4899] shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-white">Live TV &amp; Audio Hub</p>
                  <p className="text-[11px] text-slate-400">Free worldwide channels &amp; music</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleNavigateFromMenu(isAdmin ? 'admin' : 'payments')}
                className="min-h-[48px] px-4 py-3 rounded-xl bg-[#040711] border border-white/15 hover:border-[#00F0FF]/60 text-left flex items-center gap-3 cursor-pointer"
              >
                {isAdmin ? (
                  <Shield className="w-4 h-4 text-[#00F0FF] shrink-0" />
                ) : (
                  <CreditCard className="w-4 h-4 text-[#00F0FF] shrink-0" />
                )}
                <div>
                  <p className="text-xs font-semibold text-white">
                    {isAdmin ? 'Admin Control Panel' : 'Basic · Pro · Premium'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {isAdmin ? 'Owner controls active' : 'Manage ecosystem access'}
                  </p>
                </div>
              </button>
            </div>

            {/* Switch Account / Sign Out */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => void switchAccount()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#040711] border border-white/15 text-xs font-medium text-slate-200 hover:border-[#00F0FF]/45 inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#00F0FF]" />
                Switch Google Account
              </button>

              <button
                type="button"
                onClick={() => void signOutUser()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs font-semibold text-rose-200 hover:bg-rose-500/25 inline-flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        )}

        {/* Official Developer Footer */}
        <div className="pt-3 border-t border-[#00F0FF]/15 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>Developer: GEORGE BUSH</span>
          <span className="font-mono text-[#00F0FF]">WhatsApp: 0768832979</span>
          <span>bushgeorge477@gmail.com</span>
        </div>
      </div>
    </div>
  );

  if (variant === 'modal') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="BWD-XMD Login Menu"
        className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
        onClick={(e) => {
          if (e.target === e.currentTarget) closeLoginMenu();
        }}
      >
        <div className="w-full max-w-2xl my-auto">{cardBody}</div>
      </div>
    );
  }

  return <div className="max-w-3xl mx-auto pb-12">{cardBody}</div>;
};
