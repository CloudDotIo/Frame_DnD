/**
 * Offline-First IndexedDB Persistence + LocalStorage Fallback + Cross-Tab BroadcastChannel Live Sync.
 * Blueprint Section 3 (Stolperstein 7) & 4.1.4 (Debounced 500ms Auto-Save + JSON Backup).
 */

const DB_NAME = 'codex_arcanum_db';
const STORE_NAME = 'campaign_state';
const RECORD_KEY = 'primary_snapshot_v1';
const FALLBACK_LS_KEY = 'codex_arcanum_snapshot_v1';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveSnapshotOffline(payload: unknown): Promise<void> {
  const serialized = JSON.stringify(payload);
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(serialized, RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback to localStorage if IndexedDB is restricted
    try {
      localStorage.setItem(FALLBACK_LS_KEY, serialized);
    } catch {
      // Storage quota full — silently keep in-memory state
    }
  }
}

export async function loadSnapshotOffline<T>(): Promise<T | null> {
  try {
    const db = await openDatabase();
    const result = await new Promise<string | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(RECORD_KEY);
      req.onsuccess = () => resolve(req.result as string | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (result) {
      return JSON.parse(result) as T;
    }
  } catch {
    // Fallback to localStorage
  }

  try {
    const ls = localStorage.getItem(FALLBACK_LS_KEY);
    if (ls) return JSON.parse(ls) as T;
  } catch {
    // ignore parse error
  }
  return null;
}

export async function clearOfflineSnapshot(): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
  try {
    localStorage.removeItem(FALLBACK_LS_KEY);
  } catch {
    // ignore
  }
}

export function createDebouncedSaver(delayMs = 500) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return (payload: unknown, onSaved?: () => void) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      void saveSnapshotOffline(payload).then(() => onSaved?.());
    }, delayMs);
  };
}

/**
 * Real-time Cross-Tab Live Sync via BroadcastChannel (enables Dual-Screen DM + Player tabs!).
 */
const SYNC_CHANNEL_NAME = 'codex_arcanum_live_sync_v1';
const TAB_ID = `tab_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

export interface SyncBroadcastMessage {
  senderTabId: string;
  timestamp: number;
  kind: 'STATE_SYNC';
  snapshot: unknown;
}

let channel: BroadcastChannel | null = null;

export function broadcastStateSync(snapshot: unknown): void {
  if (typeof BroadcastChannel === 'undefined') return;
  if (!channel) {
    channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
  }
  const msg: SyncBroadcastMessage = {
    senderTabId: TAB_ID,
    timestamp: Date.now(),
    kind: 'STATE_SYNC',
    snapshot,
  };
  channel.postMessage(msg);
}

export function subscribeStateSync(handler: (snapshot: unknown) => void): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  const sub = new BroadcastChannel(SYNC_CHANNEL_NAME);
  sub.onmessage = (ev: MessageEvent<SyncBroadcastMessage>) => {
    if (ev.data && ev.data.senderTabId !== TAB_ID && ev.data.kind === 'STATE_SYNC') {
      handler(ev.data.snapshot);
    }
  };
  return () => sub.close();
}

export function downloadJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
