import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
  onSnapshot,
} from 'firebase/firestore';
import { auth, db, PRIMARY_ADMIN_EMAIL, signInWithGoogle, logOut } from '../lib/firebase.ts';
import { OperationType, handleFirestoreError } from '../lib/firestoreError.ts';

export type UserRole = 'USER' | 'SUBSCRIBER' | 'ADMIN';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  subscriptionStatus: 'FREE' | 'ACTIVE' | 'EXPIRED';
  credits: number;
  referralCode: string;
  referredBy?: string;
  language: 'en' | 'sw' | 'fr';
}

export interface PlatformConfig {
  accessFeeKes: number;
  tvPremiumFeeKes: number;
  allAccessFeeKes: number;
  trialEnabled: boolean;
  trialDays: number;
  billingMode: 'one_time_pass' | 'monthly_subscription';
  defaultAiName: string;
  defaultAiProvider: string;
  defaultAiModel: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

export interface TvTrialRecord {
  uid: string;
  email: string;
  status: 'ACTIVE' | 'EXPIRED' | 'REVOKED';
  durationDays: number;
  expiresAtIso: string;
}

export interface SignInOnboardingOptions {
  displayName?: string;
  language?: 'en' | 'sw' | 'fr';
  referralCode?: string;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  isSubscriber: boolean;
  authReady: boolean;
  platformConfig: PlatformConfig;
  tvTrial: TvTrialRecord | null;
  trialActive: boolean;
  hasTvPremiumAccess: boolean;
  accessTierLabel: 'Basic' | 'Pro' | 'Premium';
  hasPremiumAccess: boolean;
  loginMenuOpen: boolean;
  loginMenuTab: 'new_user' | 'returning';
  isNewUserProfile: boolean;
  openLoginMenu: (tab?: 'new_user' | 'returning') => void;
  closeLoginMenu: () => void;
  clearNewUserWelcome: () => void;
  activateFreeTrial: () => Promise<void>;
  signIn: () => Promise<void>;
  signInWithOptions: (options?: SignInOnboardingOptions) => Promise<void>;
  switchAccount: () => Promise<void>;
  updateProfilePreferences: (prefs: { displayName?: string; language?: 'en' | 'sw' | 'fr' }) => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshSessionPass: (passActive: boolean) => void;
  serverVerifiedPass: boolean;
}

const PENDING_NAME_KEY = 'bwd_xmd_pending_name';
const PENDING_LANG_KEY = 'bwd_xmd_pending_lang';

const DEFAULT_CONFIG: PlatformConfig = {
  accessFeeKes: 150,
  tvPremiumFeeKes: 350,
  allAccessFeeKes: 500,
  trialEnabled: true,
  trialDays: 3,
  billingMode: 'one_time_pass',
  defaultAiName: 'BUSH BRAIN',
  defaultAiProvider: 'gemini',
  defaultAiModel: 'gemini-4-hydrogen',
  maintenanceMode: false,
  maintenanceMessage: 'Scheduled maintenance is underway. Administrators retain full access.',
};

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [tvTrial, setTvTrial] = useState<TvTrialRecord | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig>(DEFAULT_CONFIG);
  const [serverVerifiedPass, setServerVerifiedPass] = useState(false);
  const [loginMenuOpen, setLoginMenuOpen] = useState(false);
  const [loginMenuTab, setLoginMenuTab] = useState<'new_user' | 'returning'>('new_user');
  const [isNewUserProfile, setIsNewUserProfile] = useState(false);

  // Load public non-secret platform config
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'platform_config', 'global'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<PlatformConfig>;
          setPlatformConfig({
            accessFeeKes: typeof data.accessFeeKes === 'number' ? data.accessFeeKes : 150,
            tvPremiumFeeKes: typeof data.tvPremiumFeeKes === 'number' ? data.tvPremiumFeeKes : 350,
            allAccessFeeKes: typeof data.allAccessFeeKes === 'number' ? data.allAccessFeeKes : 500,
            trialEnabled: typeof data.trialEnabled === 'boolean' ? data.trialEnabled : true,
            trialDays: typeof data.trialDays === 'number' ? data.trialDays : 3,
            billingMode: data.billingMode === 'monthly_subscription' ? 'monthly_subscription' : 'one_time_pass',
            defaultAiName: data.defaultAiName || 'BUSH BRAIN',
            defaultAiProvider: data.defaultAiProvider || 'gemini',
            defaultAiModel: data.defaultAiModel || 'gemini-4-hydrogen',
            maintenanceMode: Boolean(data.maintenanceMode),
            maintenanceMessage: data.maintenanceMessage || DEFAULT_CONFIG.maintenanceMessage,
          });
        }
      },
      () => {
        // Fallback to default config if global doc not yet created
      },
    );
    return unsub;
  }, []);

  useEffect(() => {
    let profileUnsub: (() => void) | null = null;
    let trialUnsub: (() => void) | null = null;

    const authUnsub = onAuthStateChanged(auth, async (fbUser) => {
      if (profileUnsub) {
        profileUnsub();
        profileUnsub = null;
      }
      if (trialUnsub) {
        trialUnsub();
        trialUnsub = null;
      }

      setUser(fbUser);
      if (!fbUser) {
        setProfile(null);
        setTvTrial(null);
        setServerVerifiedPass(false);
        setIsNewUserProfile(false);
        setAuthReady(true);
        return;
      }

      const userRef = doc(db, 'users', fbUser.uid);
      try {
        const existingSnap = await getDoc(userRef);
        const pendingName = (localStorage.getItem(PENDING_NAME_KEY) || '').trim().slice(0, 80);
        const pendingLangRaw = localStorage.getItem(PENDING_LANG_KEY);
        const pendingLang: 'en' | 'sw' | 'fr' | null =
          pendingLangRaw === 'sw' || pendingLangRaw === 'fr' || pendingLangRaw === 'en'
            ? pendingLangRaw
            : null;
        localStorage.removeItem(PENDING_NAME_KEY);
        localStorage.removeItem(PENDING_LANG_KEY);

        if (!existingSnap.exists()) {
          const refCode = `BWD-${fbUser.uid.slice(0, 6).toUpperCase()}`;
          const savedRef = (localStorage.getItem('bwd_xmd_ref') || '').trim();
          const chosenName =
            pendingName || fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'Operator');
          const chosenLang = pendingLang || 'en';
          const payload: Record<string, unknown> = {
            uid: fbUser.uid,
            email: fbUser.email || 'user@bwdxmd.co.ke',
            displayName: chosenName.slice(0, 80),
            role: 'USER',
            subscriptionStatus: 'FREE',
            credits: 20,
            referralCode: refCode,
            language: chosenLang,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (savedRef && /^[a-zA-Z0-9_-]{4,24}$/.test(savedRef) && savedRef !== refCode) {
            payload.referredBy = savedRef;
          }
          await setDoc(userRef, payload);
          localStorage.setItem('bwd_xmd_lang', chosenLang);
          setIsNewUserProfile(true);
        } else if (pendingName || pendingLang) {
          const current = existingSnap.data() as UserProfile;
          const nextName = pendingName || current.displayName;
          const nextLang = pendingLang || current.language || 'en';
          if (nextName !== current.displayName || nextLang !== current.language) {
            await setDoc(
              userRef,
              {
                ...current,
                displayName: nextName.slice(0, 80),
                language: nextLang,
                updatedAt: serverTimestamp(),
              },
              { merge: true },
            );
            localStorage.setItem('bwd_xmd_lang', nextLang);
          }
        }

        profileUnsub = onSnapshot(
          userRef,
          (snap) => {
            if (snap.exists()) {
              setProfile(snap.data() as UserProfile);
            }
            setAuthReady(true);
          },
          (err) => {
            handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
          },
        );

        trialUnsub = onSnapshot(
          doc(db, 'tv_trials', fbUser.uid),
          (snap) => {
            if (snap.exists()) {
              setTvTrial(snap.data() as TvTrialRecord);
            } else {
              setTvTrial(null);
            }
          },
          () => {
            setTvTrial(null);
          },
        );
      } catch (err) {
        console.error('Profile initialization error:', err);
        setAuthReady(true);
      }
    });

    return () => {
      authUnsub();
      if (profileUnsub) profileUnsub();
      if (trialUnsub) trialUnsub();
    };
  }, []);

  const isAdmin = Boolean(
    user &&
      ((user.emailVerified && user.email === PRIMARY_ADMIN_EMAIL) ||
        profile?.role === 'ADMIN'),
  );

  const isSubscriber = Boolean(
    isAdmin ||
      serverVerifiedPass ||
      profile?.role === 'SUBSCRIBER' ||
      profile?.subscriptionStatus === 'ACTIVE',
  );

  const trialActive = Boolean(
    tvTrial &&
      tvTrial.status === 'ACTIVE' &&
      new Date(tvTrial.expiresAtIso).getTime() > Date.now(),
  );

  const hasTvPremiumAccess = Boolean(isAdmin || isSubscriber || trialActive);
  // Premium tier is strictly restricted to verified Admins & Owner
  const hasPremiumAccess = Boolean(isAdmin);
  const accessTierLabel: 'Basic' | 'Pro' | 'Premium' = isAdmin
    ? 'Premium'
    : isSubscriber
      ? 'Pro'
      : 'Basic';

  const openLoginMenu = (tab: 'new_user' | 'returning' = 'new_user') => {
    setLoginMenuTab(tab);
    setLoginMenuOpen(true);
  };

  const closeLoginMenu = () => {
    setLoginMenuOpen(false);
  };

  const clearNewUserWelcome = () => {
    setIsNewUserProfile(false);
  };

  const activateFreeTrial = async () => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    if (!platformConfig.trialEnabled) {
      throw new Error('Free premium trials are currently paused by the administrator.');
    }
    if (tvTrial) {
      throw new Error('Only one free trial is allowed per verified account.');
    }
    const days = Math.min(7, Math.max(1, platformConfig.trialDays || 3));
    const expiresAtIso = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
    await setDoc(doc(db, 'tv_trials', user.uid), {
      uid: user.uid,
      email: user.email || 'user@bwdxmd.co.ke',
      status: 'ACTIVE',
      durationDays: days,
      startedAt: serverTimestamp(),
      expiresAtIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  };

  const signInWithOptions = async (options?: SignInOnboardingOptions) => {
    if (options?.displayName?.trim()) {
      localStorage.setItem(PENDING_NAME_KEY, options.displayName.trim().slice(0, 80));
    } else {
      localStorage.removeItem(PENDING_NAME_KEY);
    }

    if (options?.language) {
      localStorage.setItem(PENDING_LANG_KEY, options.language);
    } else {
      localStorage.removeItem(PENDING_LANG_KEY);
    }

    if (options?.referralCode?.trim()) {
      const cleanRef = options.referralCode.trim();
      if (/^[a-zA-Z0-9_-]{4,24}$/.test(cleanRef)) {
        localStorage.setItem('bwd_xmd_ref', cleanRef);
      }
    }

    await signInWithGoogle();
  };

  const signIn = async () => {
    await signInWithGoogle();
  };

  const updateProfilePreferences = async (prefs: {
    displayName?: string;
    language?: 'en' | 'sw' | 'fr';
  }) => {
    if (!user || !profile) return;
    const nextName = prefs.displayName?.trim() ? prefs.displayName.trim().slice(0, 80) : profile.displayName;
    const nextLang = prefs.language || profile.language || 'en';
    await setDoc(
      doc(db, 'users', user.uid),
      {
        ...profile,
        displayName: nextName,
        language: nextLang,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    localStorage.setItem('bwd_xmd_lang', nextLang);
  };

  const signOutUser = async () => {
    await logOut();
    setServerVerifiedPass(false);
    setIsNewUserProfile(false);
  };

  const switchAccount = async () => {
    await signOutUser();
    setLoginMenuTab('new_user');
    setLoginMenuOpen(true);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isAdmin,
        isSubscriber,
        authReady,
        platformConfig,
        tvTrial,
        trialActive,
        hasTvPremiumAccess,
        accessTierLabel,
        hasPremiumAccess,
        loginMenuOpen,
        loginMenuTab,
        isNewUserProfile,
        openLoginMenu,
        closeLoginMenu,
        clearNewUserWelcome,
        activateFreeTrial,
        signIn,
        signInWithOptions,
        switchAccount,
        updateProfilePreferences,
        signOutUser,
        refreshSessionPass: setServerVerifiedPass,
        serverVerifiedPass,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
