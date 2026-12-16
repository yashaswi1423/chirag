/**
 * Harvest photo checks: is it a plant, and has it been used before?
 *
 * The verdict is stored against the photo's SHA-256 and the farmer who uploaded it.
 * The signed COLLECTION payload carries the same hash (image_sha256), so ingest can
 * look the verdict up itself instead of trusting what the app claims.
 */
import { createHash } from 'node:crypto';
import { v4 as uuid } from 'uuid';
import { sqlite } from '../db/client';
import type { ImageCheck } from '../db/schema';
import { callVerifyImage } from './mlClient';

/** Max differing bits (of 64) for two photos to count as the same picture. */
const DUPLICATE_MAX_DISTANCE = 4;

export type PhotoStatus = 'PLANT' | 'NOT_PLANT' | 'UNCLEAR';

export interface PhotoVerdict {
  image_sha256: string;
  status:       PhotoStatus;
  plant_score:  number;
  /** What the photo looks like, e.g. "leaves" or "a dog" */
  label:        string;
  duplicate:    boolean;
  model:        string;
}

export type PhotoCheckOutcome =
  | { ok: true; verdict: PhotoVerdict }
  | { ok: false; reason: 'UNREADABLE' | 'UNAVAILABLE'; error: string };

function hammingDistance(a: string, b: string): number {
  let bits = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let n = 0;
  while (bits) { n += Number(bits & 1n); bits >>= 1n; }
  return n;
}

/** True if this picture (or a resized / re-saved copy) already belongs to another batch. */
export function isPhotoUsedElsewhere(phash: string, batchId?: string): boolean {
  const used = sqlite
    .prepare('SELECT DISTINCT phash, batch_id FROM image_checks WHERE batch_id IS NOT NULL')
    .all() as Pick<ImageCheck, 'phash' | 'batch_id'>[];
  return used.some((u) => u.batch_id !== batchId && hammingDistance(u.phash, phash) <= DUPLICATE_MAX_DISTANCE);
}

export async function checkPhoto(image: Buffer, actorId: string, batchId?: string): Promise<PhotoCheckOutcome> {
  const ml = await callVerifyImage(image);
  if (!ml.ok) return ml;

  const sha256 = createHash('sha256').update(image).digest('hex');
  const { status, plant_score, label, phash, model } = ml.result;
  sqlite.prepare(`
    INSERT INTO image_checks (id, actor_id, sha256, phash, status, plant_score, label, model, created_at)
    VALUES (?,?,?,?,?,?,?,?,?)
  `).run(uuid(), actorId, sha256, phash, status, plant_score, label, model, new Date().toISOString());

  return {
    ok: true,
    verdict: {
      image_sha256: sha256, status, plant_score, label, model,
      duplicate: isPhotoUsedElsewhere(phash, batchId),
    },
  };
}

/** Latest stored verdict for a photo uploaded by this user. */
export function findPhotoCheck(sha256: string, actorId: string): ImageCheck | undefined {
  return sqlite
    .prepare('SELECT * FROM image_checks WHERE sha256 = ? AND actor_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1')
    .get(sha256, actorId) as ImageCheck | undefined;
}

export function linkPhotoToBatch(checkId: string, batchId: string): void {
  sqlite.prepare('UPDATE image_checks SET batch_id = ? WHERE id = ?').run(batchId, checkId);
}
