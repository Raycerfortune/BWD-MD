import crypto from 'node:crypto';

const SESSION_SECRET =
  process.env.AUTH_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const DEFAULT_OWNER_NAME = (process.env.ADMIN_LOGIN_NAME || 'GEORGE BUSH').trim();
const DEFAULT_OWNER_EMAIL = (process.env.ADMIN_LOGIN_EMAIL || 'bushgeorge477@gmail.com')
  .trim()
  .toLowerCase();
const DEFAULT_OWNER_PHONE = (process.env.ADMIN_LOGIN_PHONE || '0768832979').trim();

export type LoginRoleType = 'owner' | 'admin' | 'user';

export interface SessionTokenPayload {
  uid: string;
  email: string;
  displayName: string;
  phoneNumber?: string;
  role: 'USER' | 'ADMIN';
  loginRole: LoginRoleType;
  email_verified: boolean;
  iat: number;
  exp: number;
}

interface StoredEmailUser {
  uid: string;
  email: string;
  displayName: string;
  phoneNumber?: string;
  language: 'en' | 'sw' | 'fr';
  referralCode: string;
  referredBy?: string;
  role: 'USER';
  credits: number;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

interface ClaimedAdminCredential {
  salt: string;
  hash: string;
  claimedAt: string;
}

const emailUsers = new Map<string, StoredEmailUser>();
let claimedAdminCredential: ClaimedAdminCredential | null = null;
const failedAdminAttempts = new Map<string, { count: number; lockedUntil: number }>();

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function hashPasswordScrypt(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function timingSafeStringMatch(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function normalizeKenyanPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('254') && digits.length >= 12) return digits;
  if (digits.startsWith('0') && digits.length === 10) return `254${digits.slice(1)}`;
  if (digits.length === 9 && (digits.startsWith('7') || digits.startsWith('1'))) {
    return `254${digits}`;
  }
  return digits;
}

function normalizeName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toUpperCase();
}

export function issueSessionToken(payload: Omit<SessionTokenPayload, 'iat' | 'exp'>): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const fullPayload: SessionTokenPayload = {
    ...payload,
    iat: nowSec,
    exp: nowSec + 60 * 60 * 24 * 7, // 7 days
  };
  const headerB64 = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'BWD_SESSION' }));
  const payloadB64 = base64UrlEncode(JSON.stringify(fullPayload));
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');
  return `${headerB64}.${payloadB64}.${signature}`;
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return null;

  try {
    const header = JSON.parse(base64UrlDecode(headerB64)) as { typ?: string };
    if (header.typ !== 'BWD_SESSION') return null;

    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(`${headerB64}.${payloadB64}`)
      .digest('base64url');

    const sigBuf = Buffer.from(sigB64);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }

    const payload = JSON.parse(base64UrlDecode(payloadB64)) as SessionTokenPayload;
    if (!payload.uid || !payload.email || typeof payload.exp !== 'number') {
      return null;
    }
    if (payload.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function getAdminAuthStatus() {
  const envPasswordSet = Boolean(process.env.ADMIN_LOGIN_PASSWORD?.trim());
  const claimed = Boolean(claimedAdminCredential);
  return {
    adminPasswordConfigured: envPasswordSet || claimed,
    envConfigured: envPasswordSet,
    claimed,
    canBootstrap: !envPasswordSet && !claimed,
    ownerHints: {
      name: DEFAULT_OWNER_NAME,
      email: DEFAULT_OWNER_EMAIL,
      phone: DEFAULT_OWNER_PHONE,
    },
  };
}

function assertNotRateLimited(key: string): void {
  const entry = failedAdminAttempts.get(key);
  if (entry && entry.lockedUntil > Date.now()) {
    const waitSec = Math.ceil((entry.lockedUntil - Date.now()) / 1000);
    throw new Error(`Too many failed attempts. Try again in ${waitSec}s.`);
  }
}

function recordAdminFailure(key: string): void {
  const now = Date.now();
  const prev = failedAdminAttempts.get(key);
  const nextCount = prev && prev.lockedUntil > now - 300_000 ? prev.count + 1 : 1;
  failedAdminAttempts.set(key, {
    count: nextCount,
    lockedUntil: nextCount >= 5 ? now + 60_000 : 0,
  });
}

function clearAdminFailure(key: string): void {
  failedAdminAttempts.delete(key);
}

function validateOwnerIdentity(input: {
  name?: string;
  email: string;
  phone?: string;
  requirePhoneAndName: boolean;
}): void {
  const normalizedEmail = input.email.trim().toLowerCase();
  if (normalizedEmail !== DEFAULT_OWNER_EMAIL) {
    throw new Error('Owner/Admin email does not match authorized platform administrator records.');
  }
  if (input.requirePhoneAndName) {
    if (!input.name || normalizeName(input.name) !== normalizeName(DEFAULT_OWNER_NAME)) {
      throw new Error('Owner/Admin full name does not match authorized records.');
    }
    if (
      !input.phone ||
      normalizeKenyanPhone(input.phone) !== normalizeKenyanPhone(DEFAULT_OWNER_PHONE)
    ) {
      throw new Error('Owner/Admin phone number does not match authorized records.');
    }
  } else {
    if (input.name?.trim() && normalizeName(input.name) !== normalizeName(DEFAULT_OWNER_NAME)) {
      throw new Error('Owner/Admin full name does not match authorized records.');
    }
    if (
      input.phone?.trim() &&
      normalizeKenyanPhone(input.phone) !== normalizeKenyanPhone(DEFAULT_OWNER_PHONE)
    ) {
      throw new Error('Owner/Admin phone number does not match authorized records.');
    }
  }
}

export function bootstrapAdminCredential(input: {
  name: string;
  email: string;
  phone: string;
  password: string;
  loginRole?: 'owner' | 'admin';
}) {
  if (process.env.ADMIN_LOGIN_PASSWORD?.trim()) {
    throw new Error('Admin password is already configured in server Secrets.');
  }
  if (claimedAdminCredential) {
    throw new Error('Owner/Admin password has already been set. Please sign in with your password.');
  }
  validateOwnerIdentity({
    name: input.name,
    email: input.email,
    phone: input.phone,
    requirePhoneAndName: true,
  });
  if (input.password.length < 6 || input.password.length > 128) {
    throw new Error('Password must be between 6 and 128 characters.');
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPasswordScrypt(input.password, salt);
  claimedAdminCredential = {
    salt,
    hash,
    claimedAt: new Date().toISOString(),
  };

  const loginRole: LoginRoleType = input.loginRole === 'admin' ? 'admin' : 'owner';
  const uid = `owner-${crypto.createHash('sha256').update(DEFAULT_OWNER_EMAIL).digest('hex').slice(0, 16)}`;
  const token = issueSessionToken({
    uid,
    email: DEFAULT_OWNER_EMAIL,
    displayName: DEFAULT_OWNER_NAME,
    phoneNumber: DEFAULT_OWNER_PHONE,
    role: 'ADMIN',
    loginRole,
    email_verified: true,
  });

  return {
    token,
    user: {
      uid,
      email: DEFAULT_OWNER_EMAIL,
      displayName: DEFAULT_OWNER_NAME,
      phoneNumber: DEFAULT_OWNER_PHONE,
      role: 'ADMIN' as const,
      loginRole,
      emailVerified: true,
      language: 'en' as const,
      credits: 999999,
      referralCode: 'BWD-OWNER',
    },
  };
}

export function loginAdminWithCredentials(input: {
  name?: string;
  email: string;
  phone?: string;
  password: string;
  loginRole?: 'owner' | 'admin';
  clientKey: string;
}) {
  assertNotRateLimited(input.clientKey);

  const envPass = process.env.ADMIN_LOGIN_PASSWORD?.trim();
  if (!envPass && !claimedAdminCredential) {
    return bootstrapAdminCredential({
      name: input.name || DEFAULT_OWNER_NAME,
      email: input.email,
      phone: input.phone || DEFAULT_OWNER_PHONE,
      password: input.password,
      loginRole: input.loginRole,
    });
  }

  try {
    validateOwnerIdentity({
      name: input.name,
      email: input.email,
      phone: input.phone,
      requirePhoneAndName: true,
    });
  } catch (err) {
    recordAdminFailure(input.clientKey);
    throw err;
  }

  let passwordValid = false;
  if (envPass) {
    passwordValid = timingSafeStringMatch(input.password, envPass);
  } else if (claimedAdminCredential) {
    const computed = hashPasswordScrypt(input.password, claimedAdminCredential.salt);
    passwordValid = timingSafeStringMatch(computed, claimedAdminCredential.hash);
  }

  if (!passwordValid) {
    recordAdminFailure(input.clientKey);
    throw new Error('Invalid Owner/Admin password.');
  }

  clearAdminFailure(input.clientKey);
  const loginRole: LoginRoleType = input.loginRole === 'admin' ? 'admin' : 'owner';
  const uid = `owner-${crypto.createHash('sha256').update(DEFAULT_OWNER_EMAIL).digest('hex').slice(0, 16)}`;
  const token = issueSessionToken({
    uid,
    email: DEFAULT_OWNER_EMAIL,
    displayName: DEFAULT_OWNER_NAME,
    phoneNumber: DEFAULT_OWNER_PHONE,
    role: 'ADMIN',
    loginRole,
    email_verified: true,
  });

  return {
    token,
    user: {
      uid,
      email: DEFAULT_OWNER_EMAIL,
      displayName: DEFAULT_OWNER_NAME,
      phoneNumber: DEFAULT_OWNER_PHONE,
      role: 'ADMIN' as const,
      loginRole,
      emailVerified: true,
      language: 'en' as const,
      credits: 999999,
      referralCode: 'BWD-OWNER',
    },
  };
}

export function registerEmailUser(input: {
  email: string;
  password: string;
  displayName?: string;
  phoneNumber?: string;
  language?: 'en' | 'sw' | 'fr';
  referralCode?: string;
}) {
  const email = input.email.trim().toLowerCase();
  if (email === DEFAULT_OWNER_EMAIL) {
    throw new Error(
      'This email belongs to the platform Owner. Use the Owner / Admin option or Google Sign-In.',
    );
  }
  if (emailUsers.has(email)) {
    throw new Error('An account with this email already exists. Switch to Returning Member to sign in.');
  }

  const uid = `usr-${crypto.randomBytes(10).toString('hex')}`;
  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPasswordScrypt(input.password, salt);
  const displayName = (input.displayName?.trim() || email.split('@')[0] || 'Operator').slice(0, 80);
  const language: 'en' | 'sw' | 'fr' =
    input.language === 'sw' || input.language === 'fr' ? input.language : 'en';
  const refCode = `BWD-${uid.slice(4, 10).toUpperCase()}`;

  const stored: StoredEmailUser = {
    uid,
    email,
    displayName,
    phoneNumber: input.phoneNumber?.trim().slice(0, 24) || undefined,
    language,
    referralCode: refCode,
    referredBy:
      input.referralCode && /^[a-zA-Z0-9_-]{4,24}$/.test(input.referralCode.trim())
        ? input.referralCode.trim()
        : undefined,
    role: 'USER',
    credits: 20,
    salt,
    passwordHash,
    createdAt: new Date().toISOString(),
  };

  emailUsers.set(email, stored);

  const token = issueSessionToken({
    uid,
    email,
    displayName,
    phoneNumber: stored.phoneNumber,
    role: 'USER',
    loginRole: 'user',
    email_verified: true,
  });

  return {
    token,
    user: {
      uid: stored.uid,
      email: stored.email,
      displayName: stored.displayName,
      phoneNumber: stored.phoneNumber,
      role: 'USER' as const,
      loginRole: 'user' as const,
      emailVerified: true,
      language: stored.language,
      credits: stored.credits,
      referralCode: stored.referralCode,
    },
  };
}

export function loginEmailUser(input: {
  email: string;
  password: string;
  displayName?: string;
  language?: 'en' | 'sw' | 'fr';
}) {
  const email = input.email.trim().toLowerCase();
  if (email === DEFAULT_OWNER_EMAIL) {
    throw new Error(
      'This email belongs to the platform Owner. Please select Owner or Admin to sign in.',
    );
  }
  const stored = emailUsers.get(email);
  if (!stored) {
    if (input.password.length < 6) {
      throw new Error('Password must be at least 6 characters to create your new account.');
    }
    return registerEmailUser({
      email,
      password: input.password,
      displayName: input.displayName,
      language: input.language,
    });
  }

  const computed = hashPasswordScrypt(input.password, stored.salt);
  if (!timingSafeStringMatch(computed, stored.passwordHash)) {
    throw new Error('Incorrect password for this email address.');
  }

  const token = issueSessionToken({
    uid: stored.uid,
    email: stored.email,
    displayName: stored.displayName,
    phoneNumber: stored.phoneNumber,
    role: 'USER',
    loginRole: 'user',
    email_verified: true,
  });

  return {
    token,
    user: {
      uid: stored.uid,
      email: stored.email,
      displayName: stored.displayName,
      phoneNumber: stored.phoneNumber,
      role: 'USER' as const,
      loginRole: 'user' as const,
      emailVerified: true,
      language: stored.language,
      credits: stored.credits,
      referralCode: stored.referralCode,
    },
  };
}
