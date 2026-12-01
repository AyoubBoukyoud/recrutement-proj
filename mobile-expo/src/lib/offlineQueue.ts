import * as SQLite from 'expo-sqlite';
import { Directory, File, Paths } from 'expo-file-system';
import NetInfo from '@react-native-community/netinfo';
import { api } from './api';
import { getToken } from './tokenStore';
import type { Method, PendingItem, QueuedFile, QueueOptions, SendResult } from './offlineQueue.types';

const db = SQLite.openDatabaseSync('offline_queue.db');

db.execSync(`
  CREATE TABLE IF NOT EXISTS mutation_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    method TEXT NOT NULL,
    url TEXT NOT NULL,
    body TEXT,
    created_at TEXT NOT NULL
  );
`);

/**
 * Columns added after the first release. An install that predates them still
 * has the original five, and ALTER TABLE is the only way to reach it — the
 * CREATE above is a no-op once the table exists.
 */
const ADDED_COLUMNS: Record<string, string> = {
  kind: "TEXT NOT NULL DEFAULT 'json'",
  label: 'TEXT',
  file_uri: 'TEXT',
  file_name: 'TEXT',
  file_type: 'TEXT',
  file_field: 'TEXT',
  fields: 'TEXT',
  conflict: 'INTEGER NOT NULL DEFAULT 0',
  error: 'TEXT',
};

const existingColumns = db
  .getAllSync<{ name: string }>('PRAGMA table_info(mutation_queue)')
  .map((column) => column.name);

for (const [column, definition] of Object.entries(ADDED_COLUMNS)) {
  if (!existingColumns.includes(column)) {
    db.execSync(`ALTER TABLE mutation_queue ADD COLUMN ${column} ${definition}`);
  }
}

/** Where queued media lives until it is uploaded. */
const UPLOAD_DIRECTORY = 'offline-uploads';

type Row = {
  id: number;
  method: Method;
  url: string;
  body: string | null;
  created_at: string;
  kind: 'json' | 'file';
  label: string | null;
  file_uri: string | null;
  file_name: string | null;
  file_type: string | null;
  file_field: string | null;
  fields: string | null;
  conflict: number;
  error: string | null;
};

/**
 * Tries the request immediately; if it fails because the device has no
 * network (not a server-side rejection), the mutation is persisted to a
 * local SQLite queue and replayed automatically once connectivity returns.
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
  db.runSync(
    `INSERT INTO mutation_queue (method, url, body, created_at, kind, label)
     VALUES (?, ?, ?, ?, 'json', ?)`,
    [method, url, JSON.stringify(body ?? null), new Date().toISOString(), options.label ?? null],
  );

  return { queued: true };
}

/**
 * The same contract for uploads.
 *
 * A file needs more than the JSON queue gives it. The picker and the camera
 * both hand back a URI in the cache directory, which the OS may reclaim at
 * any point, and a video recorded in a village with no signal has to still be
 * there when the bus reaches town. So the file is copied into the app's
 * document directory first and the queue row points at that copy, which is
 * deleted once the upload lands or when the candidate discards it.
 */
export async function queueOrSendFile(
  method: Method,
  url: string,
  file: QueuedFile,
  fields: Record<string, string> = {},
  options: QueueOptions = {},
): Promise<SendResult> {
  const generation = queueGeneration;
  if (await isOnline()) {
    try {
      await api.request({
        method,
        url,
        data: buildForm(file, fields),
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return { queued: false };
    } catch (error) {
      if (!isNetworkError(error)) throw error;
    }
  }

  if (generation !== queueGeneration) throw new Error('The session changed before this change could be saved.');
  const storedUri = persist(file);
  db.runSync(
    `INSERT INTO mutation_queue
       (method, url, body, created_at, kind, label, file_uri, file_name, file_type, file_field, fields)
     VALUES (?, ?, NULL, ?, 'file', ?, ?, ?, ?, ?, ?)`,
    [
      method,
      url,
      new Date().toISOString(),
      options.label ?? null,
      storedUri,
      file.name,
      file.type,
      file.field,
      JSON.stringify(fields),
    ],
  );

  return { queued: true };
}

/**
 * Online-only upload that hands back the response body, for the one caller
 * that needs the created record's id right away (the CV step polls the
 * document it just created). Queueing on failure would leave nothing to
 * poll, so unlike `queueOrSendFile` this does not fall back to the queue —
 * a network error is thrown straight to the caller.
 */
export async function uploadFile(
  method: Method,
  url: string,
  file: QueuedFile,
  fields: Record<string, string> = {},
): Promise<unknown> {
  const response = await api.request({
    method,
    url,
    data: buildForm(file, fields),
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
}

let queueGeneration = 0;
export function clearPendingChanges(): void {
  queueGeneration += 1;
  for (const row of db.getAllSync<Row>('SELECT * FROM mutation_queue')) discard(row);
}

export async function flushQueue(): Promise<void> {
  const generation = queueGeneration;
  const token = await getToken();
  if (!token) return;
  const rows = db.getAllSync<Row>('SELECT * FROM mutation_queue WHERE conflict = 0 ORDER BY id ASC');

  for (const row of rows) {
    if (generation !== queueGeneration || token !== await getToken()) return;
    if (row.kind === 'file' && !fileStillThere(row)) {
      // The copy is gone, so there is nothing left to send. Flagged rather
      // than silently dropped: the candidate believes this was saved.
      flag(row.id, 'The file was removed from this device before it could be uploaded.');
      continue;
    }

    try {
      const request = requestFor(row);
      await api.request({ ...request, headers: { ...request.headers, Authorization: `Bearer ${token}` } });
      discard(row);
    } catch (error) {
      if (isNetworkError(error)) return; // still offline — stop, retry later

      if (isConflict(error)) {
        // The same dossier was edited on another device. Not ours to resolve:
        // the candidate is asked which version they meant.
        flag(row.id, conflictMessage(error));
        continue;
      }

      discard(row); // server rejected it on its merits — drop it
    }
  }
}

/** Changes waiting to sync. Flagged rows are excluded: they will not go on their own. */
export function pendingCount(): number {
  const row = db.getFirstSync<{ count: number }>(
    'SELECT COUNT(*) as count FROM mutation_queue WHERE conflict = 0',
  );
  return row?.count ?? 0;
}

export function pendingItems(): PendingItem[] {
  return db.getAllSync<Row>('SELECT * FROM mutation_queue ORDER BY id ASC').map(toPendingItem);
}

export function conflictCount(): number {
  const row = db.getFirstSync<{ count: number }>(
    'SELECT COUNT(*) as count FROM mutation_queue WHERE conflict = 1',
  );
  return row?.count ?? 0;
}

/**
 * `keep` re-sends the candidate's version with `force`, overwriting whatever
 * the other device wrote. `discard` throws their version away. There is no
 * third option worth offering: merging two half-filled dossiers field by field
 * is not something to ask of someone on a phone.
 */
export async function resolveConflict(id: number, resolution: 'keep' | 'discard'): Promise<void> {
  const row = db.getFirstSync<Row>('SELECT * FROM mutation_queue WHERE id = ?', [id]);
  if (!row) return;

  if (resolution === 'discard') {
    discard(row);
    return;
  }

  const body = { ...(row.body ? JSON.parse(row.body) : {}), force: true };
  db.runSync('UPDATE mutation_queue SET body = ?, conflict = 0, error = NULL WHERE id = ?', [
    JSON.stringify(body),
    id,
  ]);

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

function buildForm(file: QueuedFile, fields: Record<string, string>): FormData {
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => form.append(key, value));
  form.append(file.field, { uri: file.uri, name: file.name, type: file.type } as unknown as Blob);
  return form;
}

function requestFor(row: Row) {
  if (row.kind === 'file') {
    const file: QueuedFile = {
      uri: row.file_uri!,
      name: row.file_name ?? 'upload',
      type: row.file_type ?? 'application/octet-stream',
      field: row.file_field ?? 'file',
    };

    return {
      method: row.method,
      url: row.url,
      data: buildForm(file, row.fields ? JSON.parse(row.fields) : {}),
      headers: { 'Content-Type': 'multipart/form-data' },
    };
  }

  return {
    method: row.method,
    url: row.url,
    data: row.body ? JSON.parse(row.body) : undefined,
  };
}

/** Copies a picked or recorded file somewhere the OS will not reclaim it. */
function persist(file: QueuedFile): string {
  try {
    const directory = new Directory(Paths.document, UPLOAD_DIRECTORY);
    if (!directory.exists) directory.create({ intermediates: true });

    const target = new File(directory, `${Date.now()}-${file.name}`);
    new File(file.uri).copy(target);

    return target.uri;
  } catch {
    // Copying failed (no space, or an unreadable source). The original URI is
    // still worth queueing — it usually survives the wait, and the flush says
    // so honestly if it does not.
    return file.uri;
  }
}

function fileStillThere(row: Row): boolean {
  try {
    return Boolean(row.file_uri) && new File(row.file_uri!).exists;
  } catch {
    return false;
  }
}

function discard(row: Pick<Row, 'id' | 'kind' | 'file_uri'>): void {
  if (row.kind === 'file' && row.file_uri?.includes(UPLOAD_DIRECTORY)) {
    try {
      const file = new File(row.file_uri);
      if (file.exists) file.delete();
    } catch {
      // A leftover copy costs a few megabytes; failing the flush over it
      // would cost the upload.
    }
  }

  db.runSync('DELETE FROM mutation_queue WHERE id = ?', [row.id]);
}

/** Takes a row out of the automatic flush and puts it in front of the candidate. */
function flag(id: number, message: string): void {
  db.runSync('UPDATE mutation_queue SET conflict = 1, error = ? WHERE id = ?', [message, id]);
}

function toPendingItem(row: Row): PendingItem {
  return {
    id: row.id,
    label: row.label ?? `${row.method.toUpperCase()} ${row.url}`,
    kind: row.kind,
    createdAt: row.created_at,
    conflicted: row.conflict === 1,
    error: row.error,
  };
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
