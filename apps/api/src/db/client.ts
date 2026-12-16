/**
 * SQLite client using Node 24's built-in node:sqlite module.
 * No native build required — pure JS.
 *
 * API surface intentionally mirrors better-sqlite3 so the rest of the
 * codebase uses .prepare().run() / .get() / .all() unchanged.
 */

// node:sqlite is experimental in Node 22/24 — suppress the warning in tests
process.env['NODE_NO_WARNINGS'] = '1';

import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';

const DB_PATH = process.env['DB_PATH'] ?? path.join(__dirname, '../../ayuverify.db');

export const sqlite = new DatabaseSync(DB_PATH);

// Performance pragmas
sqlite.exec("PRAGMA journal_mode = WAL");
sqlite.exec("PRAGMA synchronous = NORMAL");
sqlite.exec("PRAGMA foreign_keys = ON");
