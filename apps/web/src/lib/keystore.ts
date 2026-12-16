/**
 * Browser keypair management via IndexedDB (using the `idb` library).
 *
 * SECURITY NOTE (documented as demo-grade):
 *   Private keys stored in IndexedDB are accessible to JavaScript on the
 *   same origin. In production use the Web Crypto API with non-extractable
 *   keys or a hardware security key. This prototype stores base64 strings
 *   for simplicity.
 *
 * Keys are generated using libsodium-wrappers Ed25519.
 * Only the PUBLIC key is sent to the server.
 */
import { openDB, type IDBPDatabase } from 'idb';

const DB_NAME    = 'ayuverify-keystore';
const DB_VERSION = 1;
const STORE_NAME = 'keys';

interface KeyRecord {
  id: string;        // 'current'
  publicKey: string; // base64
  privateKey: string;// base64 — NEVER sent to server
  createdAt: string;
}

async function getDb(): Promise<IDBPDatabase> {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      db.createObjectStore(STORE_NAME, { keyPath: 'id' });
    },
  });
}

export async function getStoredKeyPair(): Promise<KeyRecord | null> {
  const db = await getDb();
  return (await db.get(STORE_NAME, 'current')) ?? null;
}

export async function storeKeyPair(publicKey: string, privateKey: string): Promise<void> {
  const db = await getDb();
  await db.put(STORE_NAME, {
    id: 'current', publicKey, privateKey,
    createdAt: new Date().toISOString(),
  });
}

export async function clearKeyPair(): Promise<void> {
  const db = await getDb();
  await db.delete(STORE_NAME, 'current');
}
