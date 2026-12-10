import type { CustomTrackMeta } from './musicLogic';

export interface StoredCustomTrack extends CustomTrackMeta {
  blob: Blob;
}

const DB_NAME = 'hollowflame_music_db';
const DB_VERSION = 1;
const STORE_NAME = 'custom_tracks';

// Graceful fallback if IndexedDB is blocked in a restricted browser context
const memoryFallback = new Map<string, StoredCustomTrack>();

function openMusicDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function listCustomTracks(): Promise<CustomTrackMeta[]> {
  const db = await openMusicDb();
  if (!db) {
    return Array.from(memoryFallback.values())
      .map(({ blob: _blob, ...meta }) => meta)
      .sort((a, b) => a.addedAt - b.addedAt);
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as StoredCustomTrack[]) || [];
        const metas = rows
          .map(({ blob: _blob, ...meta }) => meta)
          .sort((a, b) => a.addedAt - b.addedAt);
        resolve(metas);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function saveCustomTrack(track: StoredCustomTrack): Promise<void> {
  memoryFallback.set(track.id, track);
  const db = await openMusicDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(track);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getCustomTrackBlob(id: string): Promise<Blob | null> {
  const mem = memoryFallback.get(id);
  if (mem) return mem.blob;
  const db = await openMusicDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        const row = req.result as StoredCustomTrack | undefined;
        if (row?.blob) {
          memoryFallback.set(row.id, row);
          resolve(row.blob);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function updateCustomTrackDuration(id: string, durationSec: number): Promise<void> {
  const mem = memoryFallback.get(id);
  if (mem) {
    mem.durationSec = durationSec;
  }
  const db = await openMusicDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const row = getReq.result as StoredCustomTrack | undefined;
        if (row) {
          row.durationSec = durationSec;
          store.put(row);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteCustomTrack(id: string): Promise<void> {
  memoryFallback.delete(id);
  const db = await openMusicDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
