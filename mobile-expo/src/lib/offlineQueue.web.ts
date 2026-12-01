import NetInfo from '@react-native-community/netinfo';
import { api } from './api';
import { getToken } from './tokenStore';
import type { Method, PendingItem, QueuedFile, QueueOptions, SendResult } from './offlineQueue.types';

/**
 * Web build of the offline queue.
 *
 * The native implementation (offlineQueue.ts) uses expo-sqlite's synchronous
 * API. That API can't be used on web: it spin-waits on the main thread for a
 * worker that has to compile wa-sqlite's wasm first, and gives up after a
 * hardcoded ~1e6 Atomics.pause iterations — far less time than the cold start
 * needs, so the very first call throws 'Sync operation timeout'.
 *
 * localStorage is a good enough backing store here: the queue holds a handful
 * of small pending mutations, and it's synchronous, which keeps this file's
 * signatures identical to the native one.
 *
 * Uploads are the one place the two builds genuinely differ, and deliberately
 * so — see queueOrSendFile.
 */

const STORAGE_KEY = 'offline_queue';

type QueuedMutation = {
  id: number;
  method: Method;
  url: string;
  body: string | null;
  created_at: string;
  label: string | null;
  conflict: boolean;
  error: string | null;
};

function readQueue(): QueuedMutation[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as QueuedMutation[]) : [];
  } catch {
    return []; // private browsing, quota, or corrupted JSON — start clean
  }
}

function writeQueue(rows: QueuedMutation[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
  } catch {
    // Nothing useful to do if storage is unavailable; the mutation is lost
    // rather than crashing the form the user is filling in.
  }
}

/**
 * Tries the request immediately; if it fails because the device has no
 * network (not a server-side rejection), the mutation is persisted to a
 * local queue and replayed automatically once connectivity returns.
 * This is what keeps the dossier fillable offline — the UI doesn't need to
 * know the request didn't reach the server yet.
 */
export async function queueOrSend(
  method: Method,
  url: string,
  body?: unknown,
  options: QueueOptions = {},
): Promise<SendResult> {
  const generation = queueGeneration;
  if (await isOnline()) {
    try {
      await api.request({ method, url, data: body });
      return { queued: false };
    } catch (error) {
      if (!isNetworkError(error)) throw error;
    }
  }

  if (generation !== queueGeneration) throw new Error('The session changed before this change could be saved.');
  const rows = readQueue();
  rows.push({
    id: (rows[rows.length - 1]?.id ?? 0) + 1,
    method,
    url,
    body: JSON.stringify(body ?? null),
    created_at: new Date().toISOString(),
    label: options.label ?? null,
    conflict: false,
    error: null,
  });
  writeQueue(rows);

  return { queued: true };
}

/**
 * Uploads are online-only on web, by decision rather than omission.
 *
 * The native queue survives a restart because it copies the file into the
 * app's document directory and replays from there. The browser has no
 * equivalent that is worth the complexity here: a File handle cannot be put
 * in localStorage, and persisting megabytes of video into IndexedDB to serve
 * a fallback target — the web build exists so the flow can be demoed and
 * tested in a browser, not as the shipping client — buys very little.
 *
 * So the upload is attempted, and a genuinely offline browser gets a clear
 * refusal that the calling screen shows, instead of a promise to sync that
 * this build cannot keep.
 */
export async function queueOrSendFile(
  method: Method,
  url: string,
  file: QueuedFile,
  fields: Record<string, string> = {},
): Promise<SendResult> {
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => form.append(key, value));
  // On web the picker hands back a real File; the {uri,name,type} shape is
  // React Native's own convention and means nothing to a browser.
  form.append(file.field, (file.blob ?? file) as Blob, file.name);

  await api.request({ method, url, data: form, headers: { 'Content-Type': 'multipart/form-data' } });

  return { queued: false };
}

/**
 * Online-only upload that hands back the response body, for the one caller
 * that needs the created record's id right away (the CV step polls the
 * document it just created). Uploads are already online-only on web (see
 * `queueOrSendFile` above), so this is the same request with the response
 * returned instead of discarded.
 */
export async function uploadFile(
  method: Method,
  url: string,
  file: QueuedFile,
  fields: Record<string, string> = {},
): Promise<unknown> {
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => form.append(key, value));
  form.append(file.field, (file.blob ?? file) as Blob, file.name);

  const response = await api.request({ method, url, data: form, headers: { 'Content-Type': 'multipart/form-data' } });
  return response.data;
}

let queueGeneration = 0;
export function clearPendingChanges(): void {
  queueGeneration += 1;
  writeQueue([]);
}

export async function flushQueue(): Promise<void> {
  const generation = queueGeneration;
  const token = await getToken();
  if (!token) return;
  const rows = readQueue().filter((row) => !row.conflict);

  for (const row of rows) {
    if (generation !== queueGeneration || token !== await getToken()) return;
    try {
      await api.request({
        headers: { Authorization: `Bearer ${token}` },
        method: row.method,
        url: row.url,
        data: row.body ? JSON.parse(row.body) : undefined,
      });
      writeQueue(readQueue().filter((r) => r.id !== row.id));
    } catch (error) {
      if (isNetworkError(error)) return; // still offline — stop, retry later

      if (isConflict(error)) {
        flag(row.id, conflictMessage(error));
        continue;
      }

      writeQueue(readQueue().filter((r) => r.id !== row.id)); // server rejected it — drop it
    }
  }
}

export function pendingCount(): number {
  return readQueue().filter((row) => !row.conflict).length;
}

export function pendingItems(): PendingItem[] {
  return readQueue().map((row) => ({
    id: row.id,
    label: row.label ?? `${row.method.toUpperCase()} ${row.url}`,
    kind: 'json' as const,
    createdAt: row.created_at,
    conflicted: row.conflict,
    error: row.error,
  }));
}

export function conflictCount(): number {
  return readQueue().filter((row) => row.conflict).length;
}

export async function resolveConflict(id: number, resolution: 'keep' | 'discard'): Promise<void> {
  const rows = readQueue();
  const row = rows.find((r) => r.id === id);
  if (!row) return;

  if (resolution === 'discard') {
    writeQueue(rows.filter((r) => r.id !== id));
    return;
  }

  row.body = JSON.stringify({ ...(row.body ? JSON.parse(row.body) : {}), force: true });
  row.conflict = false;
  row.error = null;
  writeQueue(rows);

  await flushQueue();
}

export function subscribeToConnectivityRestored(onRestored: () => void): () => void {
  let wasOffline = false;
  return NetInfo.addEventListener((state) => {
    const isOnline = Boolean(state.isConnected) && state.isInternetReachable !== false;
    if (isOnline && wasOffline) onRestored();
    wasOffline = !isOnline;
  });
}

// --- internals ------------------------------------------------------------

async function isOnline(): Promise<boolean> {
  const net = await NetInfo.fetch();
  return Boolean(net.isConnected) && net.isInternetReachable !== false;
}

function flag(id: number, message: string): void {
  const rows = readQueue();
  const row = rows.find((r) => r.id === id);
  if (!row) return;

  row.conflict = true;
  row.error = message;
  writeQueue(rows);
}

function isNetworkError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'request' in error &&
    !('response' in error && (error as { response?: unknown }).response)
  );
}

function isConflict(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { response?: { status?: number } }).response?.status === 409
  );
}

function conflictMessage(error: unknown): string {
  const data = (error as { response?: { data?: { message?: string } } }).response?.data;
  return data?.message ?? 'This was changed on another device.';
}
