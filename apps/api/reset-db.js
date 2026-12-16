/**
 * Empties every table in the AyuVerify database (batches, events, users, serials, scans…).
 * Safe to run while the API is running. Follow with `pnpm db:seed` to restore the
 * demo accounts, species and zones — `pnpm db:reset` does both.
 *
 * A timestamped backup copy is written next to the database first.
 */
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');

const dbPath = process.env.DB_PATH ?? path.join(__dirname, 'ayuverify.db');
const db = new DatabaseSync(dbPath);

const backup = path.join(path.dirname(dbPath), `ayuverify-backup-${Date.now()}.db`);
db.exec(`VACUUM INTO '${backup.replace(/'/g, "''")}'`);
console.log(`Backup saved: ${backup}`);

db.exec('PRAGMA foreign_keys = OFF');
const tables = db
  .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
  .all()
  .map((r) => r.name);

db.exec('BEGIN');
for (const t of tables) db.exec(`DELETE FROM "${t}"`);
db.exec('COMMIT');
db.close();

console.log(`Cleared ${tables.length} tables.`);
