import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const PRIMARY_ADMIN_EMAIL = 'bushgeorge477@gmail.com';
export const PRIMARY_OWNER_NAME = 'GEORGE BUSH';
export const PRIMARY_OWNER_PHONE = '0768832979';

// Session token persistence in localStorage and memory for robust cross-device & reload support
let memorySessionToken: string | null = (() => {
  try {
    return localStorage.getItem('bwd_xmd_token');
  } catch {
    return null;
  }
})();

export function setMemoryAuthToken(token: string | null): void {
  memorySessionToken = token;
  try {
    if (token) {
      localStorage.setItem('bwd_xmd_token', token);
    } else {
      localStorage.removeItem('bwd_xmd_token');
    }
  } catch {
    // ignore
  }
}

export function hasMemoryAuthToken(): boolean {
  return Boolean(memorySessionToken);
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signUpWithEmail(email: string, password: string, displayName?: string) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  if (displayName?.trim()) {
    await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 80) });
  }
  return cred;
}

export async function signInWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email, password);
}

export async function resetEmailPassword(email: string) {
  return sendPasswordResetEmail(auth, email);
}

export async function logOut() {
  setMemoryAuthToken(null);
  return signOut(auth);
}

export async function getAuthHeaders(): Promise<Record<string, string>> {
  if (memorySessionToken) {
    return { Authorization: `Bearer ${memorySessionToken}` };
  }
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return {};
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

export async function testFirestoreConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore client is offline. Verify firebase-applet-config.json.');
    }
  }
}

void testFirestoreConnection();
