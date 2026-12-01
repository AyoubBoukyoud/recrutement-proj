import { API_BASE_URL } from './api';

const sent = new WeakSet<Error>();
export function reportClientError(error: Error, surface: 'web-boundary' | 'web-root') {
  if (sent.has(error) || typeof crypto.randomUUID !== 'function') return;
  sent.add(error);
  const errorName = ['Error', 'TypeError', 'RangeError', 'ReferenceError', 'SyntaxError', 'URIError'].includes(error.name) ? error.name : 'UnknownError';
  void fetch(`${API_BASE_URL}/client-incidents`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, keepalive: true,
    body: JSON.stringify({ event_id: crypto.randomUUID(), platform: 'web', surface, error_name: errorName, build: process.env.NEXT_PUBLIC_BUILD_ID || undefined }),
  }).catch(() => {});
}
