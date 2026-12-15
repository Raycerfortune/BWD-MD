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
  Crown,
  Mail,
  Lock,
  Phone,
  Eye,
  EyeOff,
  CheckCircle2,
} from 'lucide-react';
import { useAuth, type LoginMenuTab } from '../context/AuthContext.tsx';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { PRIMARY_ADMIN_EMAIL, PRIMARY_OWNER_NAME, PRIMARY_OWNER_PHONE } from '../lib/firebase.ts';
import type { NavSection } from './HomeView.tsx';

interface LoginMenuProps {
  variant?: 'modal' | 'page';
  onNavigate: (section: NavSection, extra?: { agentId?: string }) => void;
  onLanguageSync?: (lang: 'en' | 'sw' | 'fr') => void;
}

interface AdminAuthStatusPayload {
  adminPasswordConfigured: boolean;
  envConfigured: boolean;
  claimed: boolean;
  canBootstrap: boolean;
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
    return 'Network error while connecting to authentication. Check your connection and retry.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'This email is already registered. Switch to Returning Member to sign in.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Incorrect email or password. Double-check your credentials or reset your password.';
  }
  if (code === 'auth/weak-password') {
    return 'Please choose a password of at least 6 characters.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'Could not complete sign-in. Please try again.';
}

const ROLE_OPTIONS: Array<{
  id: LoginMenuTab;
  label: string;
  sublabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'new_user', label: 'New User', sublabel: 'Create account', icon: UserPlus },
  { id: 'returning', label: 'Member', sublabel: 'Email or Google', icon: LogIn },
  { id: 'admin', label: 'Admin', sublabel: 'Staff access', icon: Shield },
  { id: 'owner', label: 'Owner', sublabel: 'Platform root', icon: Crown },
];

export const LoginMenu: React.FC<LoginMenuProps> = ({
  variant = 'page',
  onNavigate,
  onLanguageSync,
}) => {
  const {
    user,
    profile,
    isAdmin,
    isOwnerSession,
    isSubscriber,
    accessTierLabel,
    loginMenuOpen,
    loginMenuTab,
    isNewUserProfile,
    openLoginMenu,
    closeLoginMenu,
    clearNewUserWelcome,
    signInWithOptions,
    signInWithEmailPassword,
    signInAsOwnerOrAdmin,
    sendPasswordReset,
    switchAccount,
    updateProfilePreferences,
    signOutUser,
  } = useAuth();
  const { isInstalled } = usePWAInstall();

  const [tab, setTab] = useState<LoginMenuTab>(loginMenuTab);
  const [authMethod, setAuthMethod] = useState<'email' | 'google'>('email');

  // New user / Member email fields
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Owner / Admin fields
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [adminStatus, setAdminStatus] = useState<AdminAuthStatusPayload | null>(null);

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
  const [notice, setNotice] = useState('');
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
    if (tab !== 'admin' && tab !== 'owner') return;
    let active = true;
    const loadAdminStatus = async () => {
      try {
        const res = await fetch('/api/auth/admin-status');
        if (res.ok && active) {
          setAdminStatus((await res.json()) as AdminAuthStatusPayload);
        }
      } catch {
        // ignore offline
      }
    };
    void loadAdminStatus();
    return () => {
      active = false;
    };
  }, [tab]);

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

  const handleSelectRole = (nextRole: LoginMenuTab) => {
    setTab(nextRole);
    openLoginMenu(nextRole);
    setError('');
    setNotice('');
  };

  const enterAppAfterLogin = (roleTarget?: 'owner' | 'admin' | 'user') => {
    if (variant === 'modal') {
      closeLoginMenu();
    } else if (roleTarget === 'owner' || roleTarget === 'admin') {
      onNavigate('admin');
    } else {
      onNavigate('home');
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await signInWithOptions({
        displayName: displayName.trim() || undefined,
        language,
        referralCode: referralCode.trim() || undefined,
      });
      onLanguageSync?.(language);
      enterAppAfterLogin(tab === 'owner' ? 'owner' : tab === 'admin' ? 'admin' : 'user');
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailAuthSubmit = async (e: React.FormEvent, mode: 'register' | 'login') => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await signInWithEmailPassword({
        mode,
        email,
        password,
        displayName: displayName.trim() || undefined,
        phoneNumber: phoneNumber.trim() || undefined,
        language,
        referralCode: referralCode.trim() || undefined,
      });
      onLanguageSync?.(language);
      enterAppAfterLogin('user');
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async () => {
    setError('');
    setNotice('');
    if (!email.trim()) {
      setError('Enter your email address first so we can send a password reset link.');
      return;
    }
    setBusy(true);
    try {
      await sendPasswordReset(email.trim());
      setNotice(`Password reset instructions sent to ${email.trim()}.`);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleOwnerAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const isBootstrap = Boolean(adminStatus?.canBootstrap);
      await signInAsOwnerOrAdmin({
        loginRole: tab === 'owner' ? 'owner' : 'admin',
        name: adminName,
        email: adminEmail,
        phone: adminPhone,
        password: adminPassword,
        isBootstrap,
      });
      setAdminPassword('');
      enterAppAfterLogin(tab === 'owner' ? 'owner' : 'admin');
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleFillOwnerIdentity = () => {
    setAdminName(PRIMARY_OWNER_NAME);
    setAdminEmail(PRIMARY_ADMIN_EMAIL);
    setAdminPhone(PRIMARY_OWNER_PHONE);
    setError('');
  };

  const handleGuestContinue = () => {
    setError('');
    setNotice('');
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

  const isPrivilegedTab = tab === 'admin' || tab === 'owner';

  const cardBody = (
    <div className="w-full rounded-2xl neon-panel bg-[#090F22]/95 border border-[#00F0FF]/30 shadow-[0_0_50px_rgba(0,240,255,0.14)] overflow-hidden">
      {/* Top Header */}
      <div className="px-6 py-5 border-b border-[#00F0FF]/15 bg-gradient-to-r from-[#090F22] via-[#0B142E] to-[#120B2B] flex items-start justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#00F0FF]">
            www.bwdoficialsite.com · Identity &amp; Access Portal
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-white text-balance">
            {user ? 'Account & Access Control' : 'Sign In or Create Your Account'}
          </h2>
          <p className="text-xs text-slate-300">
            {isInstalled
              ? 'Installed App Active · Google & Email sign-in supported for New Users, Members, Admins, and Owner.'
              : 'Open to everyone: register as a New User, sign in as a Member, or verify Owner / Admin access.'}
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

      <div className="p-6 space-y-5">
        {/* Status Strip */}
        <div className="rounded-xl bg-[#040711]/90 border border-[#00F0FF]/20 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Smartphone className="w-4 h-4 text-[#00F0FF] shrink-0" />
            <p className="text-xs text-slate-200">
              {user
                ? isOwnerSession
                  ? 'Authenticated as Platform Owner · Full Root Controls Enabled'
                  : isAdmin
                    ? 'Authenticated as Platform Administrator'
                    : 'Signed in · Profile & AI Credits Synced'
                : 'Select your role below (New User, Member, Admin, or Owner) to sign in with Google or Email.'}
            </p>
          </div>
          <span className="text-[11px] font-mono text-[#00F0FF] shrink-0">
            {user ? `${accessTierLabel} Tier` : 'Open Access Portal'}
          </span>
        </div>

        {!user ? (
          <>
            {/* Role Selector: New User, Member, Admin, Owner */}
            <div className="space-y-2">
              <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                1. Are you a New User, Member, Admin, or Owner?
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1.5 rounded-xl bg-[#040711] border border-white/10">
                {ROLE_OPTIONS.map((role) => {
                  const Icon = role.icon;
                  const active = tab === role.id;
                  return (
                    <button
                      key={role.id}
                      type="button"
                      onClick={() => handleSelectRole(role.id)}
                      className={`min-h-[52px] px-3 py-2 rounded-lg text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                        active
                          ? 'bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711]'
                          : 'text-slate-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold leading-tight truncate">{role.label}</p>
                        <p
                          className={`text-[10px] leading-tight truncate ${
                            active ? 'text-[#040711]/80 font-medium' : 'text-slate-400'
                          }`}
                        >
                          {role.sublabel}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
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

            {notice && (
              <div
                role="status"
                className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-4 py-3 flex items-start gap-2.5 text-xs text-emerald-200"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{notice}</span>
              </div>
            )}

            {/* Auth Method Toggle for New User / Member */}
            {!isPrivilegedTab && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                  2. Choose Sign-In Method
                </p>
                <div className="inline-flex rounded-lg bg-[#040711] border border-white/15 p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMethod('email');
                      setError('');
                    }}
                    className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      authMethod === 'email'
                        ? 'bg-[#00F0FF]/20 text-[#00F0FF] border border-[#00F0FF]/40'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5" />
                    Email &amp; Password
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMethod('google');
                      setError('');
                    }}
                    className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      authMethod === 'google'
                        ? 'bg-[#00F0FF]/20 text-[#00F0FF] border border-[#00F0FF]/40'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Google Account
                  </button>
                </div>
              </div>
            )}

            {/* TAB 1: NEW USER */}
            {tab === 'new_user' && (
              <div className="space-y-4">
                {authMethod === 'email' ? (
                  <form onSubmit={(e) => void handleEmailAuthSubmit(e, 'register')} className="space-y-4">
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="new-user-name"
                          className="block text-xs font-medium text-slate-300 mb-1.5"
                        >
                          Full Name / Operator Name
                        </label>
                        <input
                          id="new-user-name"
                          type="text"
                          required
                          maxLength={80}
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Enter your name"
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="new-user-email"
                          className="block text-xs font-medium text-slate-300 mb-1.5"
                        >
                          Email Address
                        </label>
                        <input
                          id="new-user-email"
                          type="email"
                          required
                          maxLength={254}
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
                        />
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="new-user-password"
                          className="block text-xs font-medium text-slate-300 mb-1.5"
                        >
                          Create Password (min. 6 characters)
                        </label>
                        <div className="relative">
                          <input
                            id="new-user-password"
                            type={showPassword ? 'text' : 'password'}
                            required
                            minLength={6}
                            maxLength={128}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Choose a strong password"
                            className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-white cursor-pointer"
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="new-user-phone"
                          className="block text-xs font-medium text-slate-300 mb-1.5"
                        >
                          Phone Number (Optional)
                        </label>
                        <input
                          id="new-user-phone"
                          type="tel"
                          maxLength={24}
                          value={phoneNumber}
                          onChange={(e) => setPhoneNumber(e.target.value)}
                          placeholder="e.g. 0712345678"
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
                        />
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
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

                      <div>
                        <label
                          htmlFor="login-menu-referral"
                          className="block text-xs font-medium text-slate-300 mb-1.5"
                        >
                          Referral Code (Optional)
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
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3">
                      <button
                        type="submit"
                        disabled={busy}
                        className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-bold text-sm hover:brightness-110 transition-all disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <UserPlus className="w-4 h-4 shrink-0" />
                        <span>{busy ? 'Creating Account...' : 'Create Account with Email'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleGoogleSignIn()}
                        className="min-h-[48px] px-4 py-3 rounded-xl bg-[#040711] border border-[#00F0FF]/40 text-xs font-semibold text-[#00F0FF] hover:bg-[#00F0FF]/10 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Continue with Google
                      </button>

                      <button
                        type="button"
                        onClick={handleGuestContinue}
                        className="min-h-[48px] px-4 py-3 rounded-xl bg-[#040711] border border-white/15 text-xs font-medium text-slate-300 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
                      >
                        Guest
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-4">
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="google-display-name"
                          className="block text-xs font-medium text-slate-300 mb-1.5"
                        >
                          Display Name (Optional)
                        </label>
                        <input
                          id="google-display-name"
                          type="text"
                          maxLength={80}
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Your operator name"
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="google-language"
                          className="block text-xs font-medium text-slate-300 mb-1.5"
                        >
                          Preferred Language
                        </label>
                        <select
                          id="google-language"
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

                    <div className="flex flex-col sm:flex-row gap-3">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleGoogleSignIn()}
                        className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-bold text-sm hover:brightness-110 transition-all disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <UserPlus className="w-4 h-4 shrink-0" />
                        <span>{busy ? 'Opening Google...' : 'Create Account & Sign In with Google'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleGuestContinue}
                        className="min-h-[48px] px-4 py-3 rounded-xl bg-[#040711] border border-white/15 text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
                      >
                        Guest
                      </button>
                    </div>
                  </div>
                )}

                <div className="rounded-xl border border-[#8B5CF6]/30 bg-[#040711]/75 p-4 space-y-2">
                  <p className="text-xs font-semibold text-[#00F0FF]">
                    Included Instantly for Every New Account
                  </p>
                  <div className="grid sm:grid-cols-3 gap-2 text-xs text-slate-300">
                    <span className="flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#00F0FF] shrink-0" />
                      <strong className="text-white tabular-nums">20</strong> free AI credits
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Tv className="w-3.5 h-3.5 text-[#EC4899] shrink-0" />
                      All Live TV &amp; Decoders
                    </span>
                    <span className="flex items-center gap-1.5">
                      <QrCode className="w-3.5 h-3.5 text-[#8B5CF6] shrink-0" />
                      WhatsApp Bot Pairing
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: RETURNING MEMBER */}
            {tab === 'returning' && (
              <div className="space-y-4">
                {authMethod === 'email' ? (
                  <form onSubmit={(e) => void handleEmailAuthSubmit(e, 'login')} className="space-y-4">
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="member-email"
                          className="block text-xs font-medium text-slate-300 mb-1.5"
                        >
                          Email Address
                        </label>
                        <input
                          id="member-email"
                          type="email"
                          required
                          maxLength={254}
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label
                            htmlFor="member-password"
                            className="block text-xs font-medium text-slate-300"
                          >
                            Password
                          </label>
                          <button
                            type="button"
                            onClick={() => void handleResetPassword()}
                            className="text-[11px] text-[#00F0FF] hover:underline cursor-pointer"
                          >
                            Forgot password?
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            id="member-password"
                            type={showPassword ? 'text' : 'password'}
                            required
                            maxLength={128}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter your password"
                            className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-white cursor-pointer"
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3">
                      <button
                        type="submit"
                        disabled={busy}
                        className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-bold text-sm hover:brightness-110 transition-all disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <LogIn className="w-4 h-4 shrink-0" />
                        <span>{busy ? 'Signing In...' : 'Sign In with Email'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleGoogleSignIn()}
                        className="min-h-[48px] px-4 py-3 rounded-xl bg-[#040711] border border-[#00F0FF]/40 text-xs font-semibold text-[#00F0FF] hover:bg-[#00F0FF]/10 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Sign In with Google
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-[#00F0FF]/25 bg-[#040711]/80 p-5 space-y-2">
                      <div className="flex items-center gap-2 text-sm font-semibold text-white">
                        <ShieldCheck className="w-4 h-4 text-[#00F0FF]" />
                        <span>Google Account Sign-In</span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Sign in instantly with your Google account to restore your Basic or Pro profile, saved AI threads, TV preferences, and WhatsApp bot pairing status.
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleGoogleSignIn()}
                        className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-bold text-sm hover:brightness-110 transition-all disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <LogIn className="w-4 h-4 shrink-0" />
                        <span>{busy ? 'Opening Google...' : 'Sign In with Google'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleGuestContinue}
                        className="min-h-[48px] px-4 py-3 rounded-xl bg-[#040711] border border-white/15 text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
                      >
                        Browse Free Mode
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3 & 4: ADMIN / OWNER VERIFICATION */}
            {isPrivilegedTab && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#00F0FF]/30 bg-[#040711]/90 p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#00F0FF]">
                      {tab === 'owner' ? <Crown className="w-4 h-4" /> : <Shield className="w-4 h-4" />}
                      <span>
                        {tab === 'owner'
                          ? 'Platform Owner Access Verification'
                          : 'Administrator Access Verification'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleFillOwnerIdentity}
                      className="text-[11px] font-medium text-[#00F0FF] hover:underline cursor-pointer"
                    >
                      Prefill Owner Contact Details
                    </button>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {adminStatus?.canBootstrap
                      ? 'First-run setup: verify the Owner identity (GEORGE BUSH · bushgeorge477@gmail.com · 0768832979) and choose your Owner/Admin password below to lock it securely on the server.'
                      : 'Sign in with your verified Owner/Admin Google account (bushgeorge477@gmail.com) or enter your verified Owner/Admin Name, Email, Phone Number, and Password.'}
                  </p>
                </div>

                <form onSubmit={(e) => void handleOwnerAdminSubmit(e)} className="space-y-4">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="admin-name-input"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        {tab === 'owner' ? 'Owner Full Name' : 'Admin Full Name'}
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="admin-name-input"
                          type="text"
                          required
                          maxLength={80}
                          value={adminName}
                          onChange={(e) => setAdminName(e.target.value)}
                          placeholder="GEORGE BUSH"
                          className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="admin-email-input"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        {tab === 'owner' ? 'Owner Email' : 'Admin Email'}
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="admin-email-input"
                          type="email"
                          required
                          maxLength={254}
                          value={adminEmail}
                          onChange={(e) => setAdminEmail(e.target.value)}
                          placeholder={PRIMARY_ADMIN_EMAIL}
                          className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="admin-phone-input"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        Phone Number
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="admin-phone-input"
                          type="tel"
                          required
                          maxLength={24}
                          value={adminPhone}
                          onChange={(e) => setAdminPhone(e.target.value)}
                          placeholder="0768832979"
                          className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="admin-password-input"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        {adminStatus?.canBootstrap ? 'Set & Claim Password' : 'Owner / Admin Password'}
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="admin-password-input"
                          type={showAdminPassword ? 'text' : 'password'}
                          required
                          minLength={adminStatus?.canBootstrap ? 6 : 1}
                          maxLength={128}
                          value={adminPassword}
                          onChange={(e) => setAdminPassword(e.target.value)}
                          placeholder={
                            adminStatus?.canBootstrap
                              ? 'Choose your Owner/Admin password'
                              : 'Enter Owner/Admin password'
                          }
                          className="w-full min-h-[44px] pl-10 pr-11 py-2.5 rounded-xl bg-[#040711] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#00F0FF]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowAdminPassword((v) => !v)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-white cursor-pointer"
                          aria-label={showAdminPassword ? 'Hide password' : 'Show password'}
                        >
                          {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      type="submit"
                      disabled={busy}
                      className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-gradient-to-r from-[#00F0FF] to-[#8B5CF6] text-[#040711] font-bold text-sm hover:brightness-110 transition-all disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {tab === 'owner' ? (
                        <Crown className="w-4 h-4 shrink-0" />
                      ) : (
                        <Shield className="w-4 h-4 shrink-0" />
                      )}
                      <span>
                        {busy
                          ? 'Verifying...'
                          : adminStatus?.canBootstrap
                            ? `Claim & Sign In as ${tab === 'owner' ? 'Owner' : 'Admin'}`
                            : `Sign In as ${tab === 'owner' ? 'Owner' : 'Admin'}`}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleGoogleSignIn()}
                      className="min-h-[48px] px-4 py-3 rounded-xl bg-[#040711] border border-[#00F0FF]/40 text-xs font-semibold text-[#00F0FF] hover:bg-[#00F0FF]/10 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Google Owner Sign-In
                    </button>
                  </div>
                </form>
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
                  {isOwnerSession ? (
                    <Crown className="w-6 h-6" />
                  ) : isAdmin ? (
                    <Shield className="w-6 h-6" />
                  ) : (
                    <User className="w-6 h-6" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-display text-lg font-bold text-white truncate">
                    {profile?.displayName || user.displayName || 'Operator'}
                  </p>
                  <p className="text-xs text-slate-400 truncate">
                    {user.email}
                    {'phoneNumber' in user && user.phoneNumber ? ` · ${user.phoneNumber}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <div className="text-right">
                  <p className="text-[11px] text-slate-400">Access Role</p>
                  <p className="text-sm font-bold text-[#00F0FF]">
                    {isOwnerSession
                      ? 'Owner · Premium'
                      : isAdmin
                        ? 'Admin · Premium'
                        : isSubscriber
                          ? 'Pro Member'
                          : 'Basic Member'}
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
                  <p className="text-[11px] text-slate-400">Free worldwide channels &amp; decoders</p>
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
                    {isAdmin ? 'Owner & Admin controls active' : 'Manage ecosystem access'}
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
                Switch Account or Role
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
          <span>Developer &amp; Owner: GEORGE BUSH</span>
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
