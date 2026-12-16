/**
 * Offline queue sync service.
 *
 * Drains pending_events one-by-one, submitting to the API.
 * On success: removes from queue.
 * On failure: increments retry count + stores error.
 * Max retries: 5 (after that, event stays in queue for manual review).
 */
import { listPending, markSent, markFailed, markDeferred, markRejected, MAX_RETRIES } from '../db/queue';
import { ingest } from './client';
import { checkPhoto, photoProblemKey } from './photo';

const PHOTO_PROBLEMS: Record<string, string> = {
  photoNotPlant:  'Rejected: the photo is not a plant. Log this harvest again with a herb photo.',
  photoUnclear:   'Rejected: the photo is not clear enough. Log this harvest again with a clearer photo.',
  photoDuplicate: 'Rejected: this photo was already used for another batch.',
  photoInvalid:   'Rejected: the photo file could not be read.',
};

export interface SyncResult {
  sent:   number;
  failed: number;
  skipped: number;
}

export async function syncQueue(token: string): Promise<SyncResult> {
  const pending = listPending();
  let sent = 0, failed = 0, skipped = 0;

  for (const event of pending) {
    if (event.retries >= MAX_RETRIES) {
      skipped++;
      continue;
    }

    let envelope: unknown;
    try {
      envelope = JSON.parse(event.payload) as unknown;
    } catch {
      markFailed(event.id, 'JSON parse error');
      failed++;
      continue;
    }

    if (event.photo) {
      const check = await checkPhoto(event.photo, token, event.batch_id);
      const problem = photoProblemKey(check);
      if (problem) {
        markRejected(event.id, PHOTO_PROBLEMS[problem] ?? problem);
        failed++;
        continue;
      }
      if (check.kind === 'pending') {
        markDeferred(event.id, 'Waiting for the photo check — will try again');
        failed++;
        continue;
      }
    }

    const result = await ingest(envelope, token);
    if (result.ok) {
      markSent(event.id);
      sent++;
    } else {
      // 409 replay = already ingested — remove from queue silently
      if (result.status === 409) {
        markSent(event.id);
        sent++;
      } else {
        markFailed(event.id, result.error);
        failed++;
      }
    }
  }

  return { sent, failed, skipped };
}
