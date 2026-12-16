/**
 * Harvest photo check — asks the server whether a photo shows a plant.
 * The model runs on the server (services/ml), so this needs a connection; offline
 * photos are queued with the event and checked during sync.
 */
import { sha256HexBytes } from '../crypto';
import { verifyPhoto, type PhotoVerdict } from './client';

export interface Photo {
  blob:   Blob;
  sha256: string;  // of the exact bytes uploaded; goes into the signed payload
}

export type PhotoCheck =
  | { kind: 'verdict'; verdict: PhotoVerdict }
  /** Could not be checked now (offline or service down) — must pass before sync */
  | { kind: 'pending' }
  /** The server refused the file itself, e.g. not an image or over 10 MB */
  | { kind: 'invalid'; error: string };

export async function loadPhoto(uri: string): Promise<Photo> {
  const blob = await (await fetch(uri)).blob();
  return { blob, sha256: await sha256HexBytes(await blob.arrayBuffer()) };
}

export async function checkPhoto(blob: Blob, token: string | null, batchId: string): Promise<PhotoCheck> {
  if (!token) return { kind: 'pending' };
  const res = await verifyPhoto(blob, token, batchId);
  if (res.ok) return { kind: 'verdict', verdict: res.data };
  if ([400, 413, 422].includes(res.status)) return { kind: 'invalid', error: res.error };
  return { kind: 'pending' };
}

/** Translation key explaining why a photo is refused, or null if it may be used. */
export function photoProblemKey(check: PhotoCheck): string | null {
  if (check.kind === 'pending') return null;
  if (check.kind === 'invalid') return 'photoInvalid';
  if (check.verdict.status === 'NOT_PLANT') return 'photoNotPlant';
  if (check.verdict.status === 'UNCLEAR')   return 'photoUnclear';
  return check.verdict.duplicate ? 'photoDuplicate' : null;
}
