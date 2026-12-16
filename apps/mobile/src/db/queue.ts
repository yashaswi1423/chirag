/**
 * Offline event queue — In-Memory stub for Expo Go mode.
 *
 * In a full native build (APK), this would use expo-sqlite.
 * Since expo-sqlite is incompatible with Node 24 + Expo Go, this version
 * stores events in memory. Events are lost on app restart.
 *
 * Full expo-sqlite implementation is preserved in comments below for
 * native APK builds.
 */

export interface PendingEvent {
  id:         string;
  payload:    string;   // JSON-stringified SignedEnvelope
  stage:      string;
  batch_id:   string;
  created_at: string;
  retries:    number;
  last_error: string | null;
  /** Harvest photo not yet checked by the server; sync checks it before ingest */
  photo?:     Blob;
}

export const MAX_RETRIES = 5;

// In-memory store (Expo Go mode)
let _store: PendingEvent[] = [];

export function enqueue(event: Omit<PendingEvent, 'retries' | 'last_error'>): void {
  _store.push({ ...event, retries: 0, last_error: null });
}

export function listPending(): PendingEvent[] {
  return [..._store];
}

export function markSent(id: string): void {
  _store = _store.filter(e => e.id !== id);
}

export function markFailed(id: string, error: string): void {
  const ev = _store.find(e => e.id === id);
  if (ev) {
    ev.retries++;
    ev.last_error = error;
  }
}

/** Temporary problem (no connection, service down): keep it without using up a retry. */
export function markDeferred(id: string, error: string): void {
  const ev = _store.find(e => e.id === id);
  if (ev) ev.last_error = error;
}

/** Will never succeed as it is: stop retrying but keep it visible in the queue. */
export function markRejected(id: string, error: string): void {
  const ev = _store.find(e => e.id === id);
  if (ev) {
    ev.retries = MAX_RETRIES;
    ev.last_error = error;
  }
}

export function clearAll(): void {
  _store = [];
}

export function pendingCount(): number {
  return _store.length;
}
