/* Database backup (deploy/README.md): a consistent copy of the live SQLite database (safe while the server runs,
   WAL included) into BACKUP_DIR, named by date; copies older than BACKUP_KEEP_DAYS are deleted.
   Run by yuling-backup.timer every night, or by hand: sudo -u yuling node /opt/yuling/current/deploy/backup.mjs
   Restore: stop the server, copy a backup over SERVER_DB (and delete the -wal / -shm files next to it), start it. */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, statSync, unlinkSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';

const db = process.env.SERVER_DB ?? '/var/lib/yuling/server.sqlite';
const dir = process.env.BACKUP_DIR ?? join(dirname(db), 'backups');
const keepDays = Number(process.env.BACKUP_KEEP_DAYS ?? 14);

if (!existsSync(db)) { console.error(`[backup] no database at ${db}`); process.exit(1); }
mkdirSync(dir, { recursive: true });
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');
const out = join(dir, `server-${stamp}.sqlite`);
const src = new DatabaseSync(db);
src.exec(`VACUUM INTO '${out.replace(/'/g, "''")}'`);
src.close();
console.log(`[backup] ${out} (${Math.round(statSync(out).size / 1024)} KB)`);

const cutoff = Date.now() - keepDays * 86_400_000;
for (const f of readdirSync(dir)) {
  if (!/^server-\d{8}-\d{6}\.sqlite$/.test(f)) continue;
  const p = join(dir, f);
  if (statSync(p).mtimeMs < cutoff) { unlinkSync(p); console.log(`[backup] removed old ${f}`); }
}
