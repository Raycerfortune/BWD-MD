import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import type { Request, Response, NextFunction } from 'express';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };
import { verifySessionToken } from './customAuthService.ts';

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
    });

export const adminAuth = getAuth(adminApp);

const PRIMARY_ADMIN_EMAIL = 'bushgeorge477@gmail.com';

export interface AuthRequest extends Request {
  user?: DecodedIdToken & { customRole?: 'USER' | 'ADMIN'; displayName?: string };
  isAdmin?: boolean;
}

export async function verifyBearerToken(
  authHeader?: string,
): Promise<(DecodedIdToken & { customRole?: 'USER' | 'ADMIN'; displayName?: string }) | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return null;
  }

  const sessionPayload = verifySessionToken(token);
  if (sessionPayload) {
    return {
      aud: firebaseConfig.projectId,
      auth_time: sessionPayload.iat,
      exp: sessionPayload.exp,
      firebase: {
        identities: {},
        sign_in_provider: 'password',
      },
      iat: sessionPayload.iat,
      iss: 'bwd-xmd-session',
      sub: sessionPayload.uid,
      uid: sessionPayload.uid,
      email: sessionPayload.email,
      email_verified: sessionPayload.email_verified,
      name: sessionPayload.displayName,
      displayName: sessionPayload.displayName,
      customRole: sessionPayload.role,
    } as DecodedIdToken & { customRole?: 'USER' | 'ADMIN'; displayName?: string };
  }

  try {
    return await adminAuth.verifyIdToken(token);
  } catch {
    return null;
  }
}

export function isVerifiedAdminToken(
  user?: DecodedIdToken & { customRole?: 'USER' | 'ADMIN' },
): boolean {
  if (!user) return false;
  if (user.customRole === 'ADMIN' && user.email_verified === true && user.email === PRIMARY_ADMIN_EMAIL) {
    return true;
  }
  return user.email_verified === true && user.email === PRIMARY_ADMIN_EMAIL;
}

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const decoded = await verifyBearerToken(req.headers.authorization);
  if (decoded) {
    req.user = decoded;
    req.isAdmin = isVerifiedAdminToken(decoded);
  }
  next();
};

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const decoded = await verifyBearerToken(req.headers.authorization);
  if (!decoded) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.user = decoded;
  req.isAdmin = isVerifiedAdminToken(decoded);
  next();
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const decoded = await verifyBearerToken(req.headers.authorization);
  if (!decoded) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!isVerifiedAdminToken(decoded)) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  req.user = decoded;
  req.isAdmin = true;
  next();
};
