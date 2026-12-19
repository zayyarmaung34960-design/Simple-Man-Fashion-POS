import { initializeApp, deleteApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { INTERNAL_EMAIL_DOMAIN } from '../config/constants.js';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Offline-first Firestore with IndexedDB persistent cache
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager(),
  }),
});

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

/**
 * Converts a user login ID + shopCode into a guaranteed-valid Firebase Auth email.
 * Prevents Firebase auth/invalid-email errors for Myanmar/symbol inputs.
 */
export function buildInternalEmail(rawLoginId, rawShopCode) {
  const cleanId = String(rawLoginId || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const cleanShop = String(rawShopCode || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

  if (!cleanId) {
    throw new Error('Login ID တွင် အင်္ဂလိပ်အက္ခရာ သို့မဟုတ် ဂဏန်း အနည်းဆုံး ၁ လုံး ပါရမည်။');
  }
  if (!cleanShop) {
    throw new Error('Shop Code မှန်ကန်စွာ ထည့်ပါ။');
  }
  return `${cleanId}.${cleanShop}@${INTERNAL_EMAIL_DOMAIN}`;
}

/**
 * Creates a Firebase Auth user using a Secondary App instance so the
 * currently logged-in Founder or Owner is NEVER signed out.
 */
export async function createAccountWithSecondaryAuth(email, password) {
  if (!password || String(password).length < 6) {
    throw new Error('Password သည် အနည်းဆုံး ၆ လုံး ရှိရပါမည်။');
  }

  const secondaryName = `SecondaryAuth_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const existing = getApps().find((a) => a.name === secondaryName);
  const secondaryApp = existing || initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);

  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
    const uid = cred.user.uid;
    await firebaseSignOut(secondaryAuth);
    return { uid, email };
  } finally {
    try {
      await deleteApp(secondaryApp);
    } catch {
      // Ignore cleanup errors
    }
  }
}
