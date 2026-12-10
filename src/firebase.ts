import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { OutfitId, WeaponId } from './game/types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export interface CloudProgressData {
  uid: string;
  displayName: string;
  coins: number;
  bestScore: number;
  totalKills: number;
  pvpWins: number;
  dailyStreak: number;
  lastDailyClaim: string;
  equippedWeapon: WeaponId;
  equippedOutfit: OutfitId;
  ownedWeapons: WeaponId[];
  ownedOutfits: OutfitId[];
}

function clampNonNegInt(val: unknown, maxVal: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.floor(val) : 0;
  return Math.max(0, Math.min(maxVal, n));
}

function sanitizeDisplayName(name: string | null | undefined): string {
  const clean = (name || 'Cavern Explorer').trim().slice(0, 48);
  return clean.length > 0 ? clean : 'Cavern Explorer';
}

function sanitizeDateString(val: string | undefined): string {
  if (!val) return '';
  return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(val) ? val : '';
}

function sanitizeIdToken(val: string, fallback: string): string {
  const cleaned = val.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 32);
  return cleaned.length > 0 ? cleaned : fallback;
}

export async function signInWithGoogle(): Promise<User | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return null;
    }
    throw err;
  }
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function loadCloudProgress(user: User): Promise<CloudProgressData | null> {
  const path = `users/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (!snap.exists()) return null;
    const raw = snap.data();
    return {
      uid: user.uid,
      displayName: sanitizeDisplayName(raw.displayName as string),
      coins: clampNonNegInt(raw.coins, 100000000),
      bestScore: clampNonNegInt(raw.bestScore, 100000000),
      totalKills: clampNonNegInt(raw.totalKills, 100000000),
      pvpWins: clampNonNegInt(raw.pvpWins, 10000000),
      dailyStreak: clampNonNegInt(raw.dailyStreak, 3650),
      lastDailyClaim: sanitizeDateString(raw.lastDailyClaim as string),
      equippedWeapon: sanitizeIdToken(String(raw.equippedWeapon || 'pick_sword'), 'pick_sword') as WeaponId,
      equippedOutfit: sanitizeIdToken(String(raw.equippedOutfit || 'miners_cloak'), 'miners_cloak') as OutfitId,
      ownedWeapons: Array.isArray(raw.ownedWeapons) && raw.ownedWeapons.length > 0
        ? (raw.ownedWeapons.slice(0, 16).map((w) => sanitizeIdToken(String(w), 'pick_sword')) as WeaponId[])
        : ['pick_sword'],
      ownedOutfits: Array.isArray(raw.ownedOutfits) && raw.ownedOutfits.length > 0
        ? (raw.ownedOutfits.slice(0, 16).map((o) => sanitizeIdToken(String(o), 'miners_cloak')) as OutfitId[])
        : ['miners_cloak'],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudProgress(
  user: User,
  data: Omit<CloudProgressData, 'uid' | 'displayName'>
): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const ownedWeapons = Array.from(new Set(data.ownedWeapons.length > 0 ? data.ownedWeapons : ['pick_sword']))
    .slice(0, 16)
    .map((w) => sanitizeIdToken(w, 'pick_sword'));
  const ownedOutfits = Array.from(new Set(data.ownedOutfits.length > 0 ? data.ownedOutfits : ['miners_cloak']))
    .slice(0, 16)
    .map((o) => sanitizeIdToken(o, 'miners_cloak'));

  const commonFields = {
    displayName: sanitizeDisplayName(user.displayName),
    coins: clampNonNegInt(data.coins, 100000000),
    bestScore: clampNonNegInt(data.bestScore, 100000000),
    totalKills: clampNonNegInt(data.totalKills, 100000000),
    pvpWins: clampNonNegInt(data.pvpWins, 10000000),
    dailyStreak: clampNonNegInt(data.dailyStreak, 3650),
    lastDailyClaim: sanitizeDateString(data.lastDailyClaim),
    equippedWeapon: sanitizeIdToken(data.equippedWeapon, 'pick_sword'),
    equippedOutfit: sanitizeIdToken(data.equippedOutfit, 'miners_cloak'),
    ownedWeapons,
    ownedOutfits,
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, commonFields);
    } else {
      await setDoc(ref, {
        uid: user.uid,
        ...commonFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
