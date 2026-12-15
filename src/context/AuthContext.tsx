import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
  onSnapshot,
} from 'firebase/firestore';
import {
  auth,
  db,
  PRIMARY_ADMIN_EMAIL,
  signInWithGoogle,
  signInWithEmail,
  signUpWithEmail,
  resetEmailPassword,
  setMemoryAuthToken,
  logOut,
} from '../lib/firebase.ts';
import { OperationType, handleFirestoreError } from '../lib/firestoreError.ts';

export type UserRole = 'USER' | 'SUBSCRIBER' | 'ADMIN';
export type LoginMenuTab = 'new_user' | 'returning' | 'admin' | 'owner';

export interface SessionUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
  phoneNumber?: string | null;
  isServerSession: true;
  loginRole: 'owner' | 'admin' | 'user';
  role: 'USER' | 'ADMIN';
}

export type ActiveAuthUser = User | SessionUser;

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

export interface EmailPasswordAuthOptions {
  mode: 'register' | 'login';
  email: string;
  password: string;
  displayName?: string;
  phoneNumber?: string;
  language?: 'en' | 'sw' | 'fr';
  referralCode?: string;
}

export interface OwnerAdminAuthOptions {
  loginRole: 'owner' | 'admin';
  name: string;
  email: string;
  phone: string;
  password: string;
  isBootstrap?: boolean;
}

interface AuthContextValue {
  user: ActiveAuthUser | null;
  firebaseUser: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  isOwnerSession: boolean;
  isSubscriber: boolean;
  authReady: boolean;
  platformConfig: PlatformConfig;
  tvTrial: TvTrialRecord | null;
  trialActive: boolean;
  hasTvPremiumAccess: boolean;
  accessTierLabel: 'Basic' | 'Pro' | 'Premium';
  hasPremiumAccess: boolean;
  loginMenuOpen: boolean;
  loginMenuTab: LoginMenuTab;
  isNewUserProfile: boolean;
  openLoginMenu: (tab?: LoginMenuTab) => void;
  closeLoginMenu: () => void;
  clearNewUserWelcome: () => void;
  activateFreeTrial: () => Promise<void>;
  signIn: () => Promise<void>;
  signInWithOptions: (options?: SignInOnboardingOptions) => Promise<void>;
  signInWithEmailPassword: (options: EmailPasswordAuthOptions) => Promise<void>;
  signInAsOwnerOrAdmin: (options: OwnerAdminAuthOptions) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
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
  defaultAiModel: 'gemini-3.5-flash-lite',
  maintenanceMode: false,
  maintenanceMessage: 'Scheduled maintenance is underway. Administrators retain full access.',
};

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [serverUser, setServerUser] = useState<SessionUser | null>(() => {
    try {
      const token = localStorage.getItem('bwd_xmd_token');
      if (!token) return null;
      const parts = token.split('.');
      if (parts.length !== 3) return null;
      const base64Payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const payloadJson = JSON.parse(atob(base64Payload)) as {
        uid: string;
        email: string;
        displayName: string;
        phoneNumber?: string;
        role: 'USER' | 'ADMIN';
        loginRole: 'owner' | 'admin' | 'user';
        email_verified: boolean;
        exp: number;
      };
      if (payloadJson.exp && payloadJson.exp <= Math.floor(Date.now() / 1000)) {
        localStorage.removeItem('bwd_xmd_token');
        return null;
      }
      return {
        uid: payloadJson.uid,
        email: payloadJson.email,
        displayName: payloadJson.displayName,
        phoneNumber: payloadJson.phoneNumber || null,
        emailVerified: payloadJson.email_verified,
        isServerSession: true,
        loginRole: payloadJson.loginRole,
        role: payloadJson.role,
      };
    } catch {
      return null;
    }
  });

  const [profile, setProfile] = useState<UserProfile | null>(() => {
    try {
      const token = localStorage.getItem('bwd_xmd_token');
      if (!token) return null;
      const parts = token.split('.');
      if (parts.length !== 3) return null;
      const base64Payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const payloadJson = JSON.parse(atob(base64Payload)) as {
        uid: string;
        email: string;
        displayName: string;
        role: 'USER' | 'ADMIN';
      };
      return {
        uid: payloadJson.uid,
        email: payloadJson.email || 'user@bwdoficialsite.com',
        displayName: payloadJson.displayName || 'Operator',
        role: payloadJson.role === 'ADMIN' ? 'ADMIN' : 'USER',
        subscriptionStatus: payloadJson.role === 'ADMIN' ? 'ACTIVE' : 'FREE',
        credits: payloadJson.role === 'ADMIN' ? 999999 : 20,
        referralCode: `BWD-${payloadJson.uid.slice(0, 6).toUpperCase()}`,
        language: 'en',
      };
    } catch {
      return null;
    }
  });
  const [tvTrial, setTvTrial] = useState<TvTrialRecord | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig>(DEFAULT_CONFIG);
  const [serverVerifiedPass, setServerVerifiedPass] = useState(false);
  const [loginMenuOpen, setLoginMenuOpen] = useState(false);
  const [loginMenuTab, setLoginMenuTab] = useState<LoginMenuTab>('new_user');
  const [isNewUserProfile, setIsNewUserProfile] = useState(false);

  const user: ActiveAuthUser | null = firebaseUser || serverUser;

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
            defaultAiModel: data.defaultAiModel || 'gemini-3.5-flash-lite',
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

      setFirebaseUser(fbUser);
      if (!fbUser) {
        // Preserve active server-verified session if one exists
        setServerUser((currentServer) => {
          if (!currentServer) {
            setProfile(null);
            setTvTrial(null);
            setServerVerifiedPass(false);
            setIsNewUserProfile(false);
          }
          return currentServer;
        });
        setAuthReady(true);
        return;
      }

      // Firebase sign-in supersedes server session token
      setMemoryAuthToken(null);
      setServerUser(null);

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
            email: fbUser.email || 'user@bwdoficialsite.com',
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
            if (auth.currentUser) {
              handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
            }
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
    (firebaseUser &&
      ((firebaseUser.emailVerified && firebaseUser.email === PRIMARY_ADMIN_EMAIL) ||
        profile?.role === 'ADMIN')) ||
      (serverUser && serverUser.role === 'ADMIN' && serverUser.email === PRIMARY_ADMIN_EMAIL),
  );

  const isOwnerSession = Boolean(
    isAdmin &&
      (serverUser?.loginRole === 'owner' ||
        firebaseUser?.email === PRIMARY_ADMIN_EMAIL ||
        serverUser?.email === PRIMARY_ADMIN_EMAIL),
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

  const openLoginMenu = (tab: LoginMenuTab = 'new_user') => {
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
      openLoginMenu('new_user');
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
    if (!firebaseUser) {
      const localTrial: TvTrialRecord = {
        uid: user.uid,
        email: user.email || 'user@bwdoficialsite.com',
        status: 'ACTIVE',
        durationDays: days,
        expiresAtIso,
      };
      setTvTrial(localTrial);
      try {
        localStorage.setItem(`bwd_local_trial_${user.uid}`, JSON.stringify(localTrial));
      } catch {
        // ignore storage errors
      }
      return;
    }
    await setDoc(doc(db, 'tv_trials', firebaseUser.uid), {
      uid: firebaseUser.uid,
      email: firebaseUser.email || 'user@bwdoficialsite.com',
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

  const signInWithEmailPassword = async (options: EmailPasswordAuthOptions) => {
    const email = options.email.trim().toLowerCase();
    if (!email || !options.password) {
      throw new Error('Please enter both your email address and password.');
    }

    if (options.displayName?.trim()) {
      localStorage.setItem(PENDING_NAME_KEY, options.displayName.trim().slice(0, 80));
    }
    if (options.language) {
      localStorage.setItem(PENDING_LANG_KEY, options.language);
    }
    if (options.referralCode?.trim() && /^[a-zA-Z0-9_-]{4,24}$/.test(options.referralCode.trim())) {
      localStorage.setItem('bwd_xmd_ref', options.referralCode.trim());
    }

    // Attempt native Firebase Email/Password authentication first when available
    try {
      if (options.mode === 'register') {
        await signUpWithEmail(email, options.password, options.displayName);
      } else {
        await signInWithEmail(email, options.password);
      }
      return;
    } catch (fbErr: unknown) {
      const code =
        typeof fbErr === 'object' && fbErr !== null && 'code' in fbErr
          ? String((fbErr as { code?: unknown }).code || '')
          : '';
      const fallbackCodes = new Set([
        'auth/operation-not-allowed',
        'auth/admin-restricted-operation',
        'auth/configuration-not-found',
        'auth/user-not-found',
        'auth/invalid-credential',
        'auth/invalid-login-credentials',
      ]);
      if (!fallbackCodes.has(code)) {
        throw fbErr;
      }
    }

    const bodyPayload = JSON.stringify({
      email,
      password: options.password,
      displayName: options.displayName?.trim() || undefined,
      phoneNumber: options.phoneNumber?.trim() || undefined,
      language: options.language || 'en',
      referralCode: options.referralCode?.trim() || undefined,
    });

    const primaryEndpoint = options.mode === 'register' ? '/api/auth/register' : '/api/auth/login';
    let res = await fetch(primaryEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: bodyPayload,
    });
    let payload = (await res.json()) as {
      error?: string;
      token?: string;
      user?: {
        uid: string;
        email: string;
        displayName: string;
        phoneNumber?: string;
        role: 'USER' | 'ADMIN';
        loginRole: 'owner' | 'admin' | 'user';
        emailVerified: boolean;
        language: 'en' | 'sw' | 'fr';
        credits: number;
        referralCode: string;
      };
    };

    // If New User enters an existing email with matching credentials, seamlessly sign them in
    if (!res.ok && options.mode === 'register' && res.status === 400 && payload.error?.includes('already exists')) {
      res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: bodyPayload,
      });
      payload = (await res.json()) as typeof payload;
    }

    if (!res.ok || !payload.token || !payload.user) {
      throw new Error(payload.error || 'Could not complete email sign-in.');
    }

    setMemoryAuthToken(payload.token);
    const nextUser: SessionUser = {
      uid: payload.user.uid,
      email: payload.user.email,
      displayName: payload.user.displayName,
      phoneNumber: payload.user.phoneNumber || null,
      emailVerified: payload.user.emailVerified,
      isServerSession: true,
      loginRole: payload.user.loginRole,
      role: payload.user.role,
    };
    setServerUser(nextUser);
    setProfile({
      uid: payload.user.uid,
      email: payload.user.email,
      displayName: payload.user.displayName,
      role: payload.user.role,
      subscriptionStatus: 'FREE',
      credits: payload.user.credits,
      referralCode: payload.user.referralCode,
      language: payload.user.language,
    });
    localStorage.setItem('bwd_xmd_lang', payload.user.language);
    setIsNewUserProfile(options.mode === 'register');
    setAuthReady(true);
  };

  const signInAsOwnerOrAdmin = async (options: OwnerAdminAuthOptions) => {
    const endpoint = options.isBootstrap ? '/api/auth/admin-bootstrap' : '/api/auth/admin-login';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        loginRole: options.loginRole,
        name: options.name.trim(),
        email: options.email.trim(),
        phone: options.phone.trim(),
        password: options.password,
      }),
    });
    const payload = (await res.json()) as {
      error?: string;
      token?: string;
      user?: {
        uid: string;
        email: string;
        displayName: string;
        phoneNumber?: string;
        role: 'ADMIN';
        loginRole: 'owner' | 'admin';
        emailVerified: boolean;
        language: 'en' | 'sw' | 'fr';
        credits: number;
        referralCode: string;
      };
    };

    if (!res.ok || !payload.token || !payload.user) {
      throw new Error(payload.error || 'Owner/Admin sign-in failed.');
    }

    if (firebaseUser) {
      await logOut();
    }

    setMemoryAuthToken(payload.token);
    const nextAdmin: SessionUser = {
      uid: payload.user.uid,
      email: payload.user.email,
      displayName: payload.user.displayName,
      phoneNumber: payload.user.phoneNumber || null,
      emailVerified: true,
      isServerSession: true,
      loginRole: payload.user.loginRole,
      role: 'ADMIN',
    };
    setServerUser(nextAdmin);
    setProfile({
      uid: payload.user.uid,
      email: payload.user.email,
      displayName: payload.user.displayName,
      role: 'ADMIN',
      subscriptionStatus: 'ACTIVE',
      credits: payload.user.credits,
      referralCode: payload.user.referralCode,
      language: payload.user.language,
    });
    setServerVerifiedPass(true);
    setIsNewUserProfile(false);
    setAuthReady(true);
  };

  const sendPasswordReset = async (email: string) => {
    await resetEmailPassword(email.trim());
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
    if (firebaseUser) {
      await setDoc(
        doc(db, 'users', firebaseUser.uid),
        {
          ...profile,
          displayName: nextName,
          language: nextLang,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } else {
      setProfile({
        ...profile,
        displayName: nextName,
        language: nextLang,
      });
    }
    localStorage.setItem('bwd_xmd_lang', nextLang);
  };

  const signOutUser = async () => {
    setMemoryAuthToken(null);
    setServerUser(null);
    setProfile(null);
    if (firebaseUser) {
      await logOut();
    }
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
        firebaseUser,
        profile,
        isAdmin,
        isOwnerSession,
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
        signInWithEmailPassword,
        signInAsOwnerOrAdmin,
        sendPasswordReset,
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
