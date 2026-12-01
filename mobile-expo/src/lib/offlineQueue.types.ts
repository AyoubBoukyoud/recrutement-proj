/**
 * Shared between the native queue (offlineQueue.ts) and the web one
 * (offlineQueue.web.ts) so the platform split cannot drift into two different
 * contracts — the screens import one name and get whichever build applies.
 */

export type Method = 'put' | 'post' | 'patch' | 'delete';

export type SendResult = { queued: boolean };

export type QueueOptions = {
  /** Shown to the candidate in the pending-changes list. */
  label?: string;
};

/** A picked or recorded file, plus the form field the API expects it under. */
export type QueuedFile = {
  uri: string;
  name: string;
  type: string;
  field: string;
  /** Web only: the picker hands back a real File, which FormData needs. */
  blob?: unknown;
};

export type PendingItem = {
  id: number;
  label: string;
  kind: 'json' | 'file';
  createdAt: string;
  /** Needs the candidate to choose: another device changed the same thing. */
  conflicted: boolean;
  error: string | null;
};
