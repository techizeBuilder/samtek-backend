// Feature 40 (2 Dec 2026): Platform Backup: make, list, check and restore whole-database backups.
// docs/client-features-2026-12/40-platform-backup-logic.md (decisions A–K) and 40-platform-backup-plan.md.
//
// Every function takes the database (`db`, a native Db) and the backup folder (`dir`), so the suite runs them on a
// throw-away database and folder. The server uses mongoose.connection.db and backupDir().
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { writeBackup, readBackup, readHeader, backupCollections, SIDE_PREFIX } from './backupFormat.js';
import { setRestoring } from './pause.js';

export const LOG_COLLECTION = 'platformbackuplogs'; // never replaced by a restore, so the history survives (I)
export const KEEP = { nightly: 7, manual: 5, 'before-restore': 5 };
export const KINDS = Object.keys(KEEP);
const INCOMING = 'incoming';
const KEEP_INCOMING = 3;
const BATCH_DOCS = 500;
const BATCH_BYTES = 16 * 1024 * 1024;

const fail = (status, message) => Object.assign(new Error(message), { status });

/** Backups live outside /uploads (which is public): server/backups, or BACKUP_DIR. */
export const backupDir = () => process.env.BACKUP_DIR || path.join(process.cwd(), 'backups');
export const incomingDir = (dir) => path.join(dir, INCOMING);

/** A file name from the page → a path inside the backup folder, or 400. "incoming/<name>" for an uploaded file. */
export function resolveBackupFile(dir, name) {
  if (typeof name !== 'string' || !/^(incoming\/)?[\w.-]+\.json\.gz$/.test(name) || name.includes('..')) {
    throw fail(400, 'Not a backup file name.');
  }
  const root = path.resolve(dir);
  const full = path.resolve(root, name);
  if (!full.startsWith(root + path.sep)) throw fail(400, 'Not a backup file name.');
  if (!fs.existsSync(full)) throw fail(404, 'That backup file is no longer on the server.');
  return full;
}

/** India time, for file names: 2026-12-02-153012 */
function stamp(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}-${p.hour}${p.minute}${p.second}`;
}

export async function logRun(db, entry) {
  try {
    await db.collection(LOG_COLLECTION).insertOne({ ...entry, finishedAt: new Date() });
  } catch (err) {
    console.error('[platform backup] history not saved:', err.message);
  }
}

export async function history(db, limit = 20) {
  return db.collection(LOG_COLLECTION).find({}).sort({ startedAt: -1 }).limit(limit).toArray();
}

export async function ensureLogIndex(db) {
  await db.collection(LOG_COLLECTION).createIndex({ startedAt: -1 });
}

/** Keeps the newest KEEP[kind] files of each kind. */
export function applyRetention(dir) {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json.gz'));
  const removed = [];
  for (const kind of KINDS) {
    const mine = files
      .filter((f) => f.endsWith(`-${kind}.json.gz`))
      .map((f) => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs }))
      .sort((a, b) => b.t - a.t || b.f.localeCompare(a.f));
    for (const { f } of mine.slice(KEEP[kind])) { fs.rmSync(path.join(dir, f), { force: true }); removed.push(f); }
  }
  return removed;
}

/** A backup of the whole database into the folder. kind = manual | nightly | before-restore. */
export async function runBackup({ db, dir, kind = 'manual', by = null, onPhase = () => {} }) {
  if (!KINDS.includes(kind)) throw fail(400, 'Unknown backup kind.');
  fs.mkdirSync(dir, { recursive: true });
  const startedAt = new Date();
  let name = `samtek-backup-${db.databaseName}-${stamp(startedAt)}-${kind}.json.gz`;
  for (let i = 2; fs.existsSync(path.join(dir, name)); i++) name = `samtek-backup-${db.databaseName}-${stamp(startedAt)}-${i}-${kind}.json.gz`;
  onPhase('writing');
  try {
    const r = await writeBackup(db, path.join(dir, name), { kind, createdBy: by });
    const removed = applyRetention(dir);
    const result = { file: name, size: r.size, records: r.total, collections: Object.keys(r.perCollection).length, removed };
    await logRun(db, { action: 'backup', kind, file: name, size: r.size, records: r.total, by, startedAt, ok: true });
    return result;
  } catch (err) {
    await logRun(db, { action: 'backup', kind, file: name, by, startedAt, ok: false, error: err.message });
    throw err;
  }
}

/** The backups in the folder (top level only), newest first, from each file's first line. */
export async function listBackups(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json.gz')) continue;
    const full = path.join(dir, f);
    const st = fs.statSync(full);
    if (!st.isFile()) continue;
    const h = await readHeader(full);
    out.push({
      file: f,
      size: st.size,
      kind: h?.kind || null,
      database: h?.database || null,
      createdAt: h?.createdAt || st.mtime.toISOString(),
      createdBy: h?.createdBy?.name || null,
      records: h ? Object.values(h.collections).reduce((s, c) => s + (c.count || 0), 0) : null,
      readable: !!h,
    });
  }
  return out.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

/**
 * Added 2 Dec (the user): the Super Admin deletes a backup from the server (live backups are much bigger than dev's).
 * Only listed backups (top level, not incoming uploads). Logged in the history.
 */
export async function deleteBackup({ db, dir, name, by = null }) {
  if (typeof name !== 'string' || name.startsWith('incoming/')) throw fail(400, 'Not a backup file name.');
  const file = resolveBackupFile(dir, name);
  const h = await readHeader(file);
  const size = fs.statSync(file).size;
  fs.rmSync(file, { force: true });
  await logRun(db, { action: 'delete', kind: h?.kind || null, file: name, size, by, startedAt: new Date(), ok: true });
  return { file: name, size, kind: h?.kind || null };
}

/** How much the backups take, and what's free on that disk (shown above the list). */
export function diskInfo(dir) {
  let used = 0, count = 0;
  if (fs.existsSync(dir)) {
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.json.gz')) continue;
      const st = fs.statSync(path.join(dir, f));
      if (st.isFile()) { used += st.size; count++; }
    }
  }
  let free = null, total = null;
  try {
    const s = fs.statfsSync(fs.existsSync(dir) ? dir : process.cwd());
    free = s.bavail * s.bsize;
    total = s.blocks * s.bsize;
  } catch { /* not available here */ }
  return { used, count, free, total };
}

/** Keeps only the newest few uploaded files. */
export function pruneIncoming(dir) {
  const inc = incomingDir(dir);
  if (!fs.existsSync(inc)) return;
  fs.readdirSync(inc)
    .map((f) => ({ f, t: fs.statSync(path.join(inc, f)).mtimeMs }))
    .sort((a, b) => b.t - a.t)
    .slice(KEEP_INCOMING)
    .forEach(({ f }) => fs.rmSync(path.join(inc, f), { force: true }));
}

/** The dry run: reads the whole file and compares it with the database now. Changes nothing. */
export async function checkBackup({ db, file }) {
  const { header, ...check } = await inspectBackup({ db, file });
  return check;
}

/** checkBackup plus the file's first line (the restore needs its options and indexes). */
async function inspectBackup({ db, file }) {
  const { header, counts, total } = await readBackup(file);
  const now = {};
  for (const c of await backupCollections(db)) now[c.name] = await db.collection(c.name).estimatedDocumentCount();
  const inFile = Object.keys(header.collections);
  return {
    header,
    file: path.basename(file),
    database: header.database,
    currentDatabase: db.databaseName,
    sameDatabase: header.database === db.databaseName,
    createdAt: header.createdAt,
    createdBy: header.createdBy?.name || null,
    kind: header.kind,
    total,
    collections: inFile.sort().map((name) => ({ name, inFile: counts[name] || 0, now: now[name] ?? null, skipped: name === LOG_COLLECTION })),
    notInFile: Object.keys(now).filter((n) => !header.collections[n] && n !== LOG_COLLECTION).sort().map((name) => ({ name, now: now[name] })),
  };
}

async function dropSideCopies(db) {
  for (const c of await db.listCollections({ name: { $regex: `^${SIDE_PREFIX}` } }, { nameOnly: true }).toArray()) {
    await db.collection(c.name).drop().catch(() => {});
  }
}

/** Start-up: side copies and half-written files left by a crash. */
export async function cleanupLeftovers(db, dir) {
  await dropSideCopies(db);
  for (const d of [dir, incomingDir(dir)]) {
    if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d)) if (f.endsWith('.part')) fs.rmSync(path.join(d, f), { force: true });
  }
}

/**
 * The restore (decision D): check → a "before restore" backup → load into side copies (live data untouched) →
 * swap each collection for its copy → afterRestore (indexes + start-up updates). The app is paused from the load
 * to the end. Collections not in the file are left as they are (E); the history collection is never replaced.
 */
export async function restoreBackup({ db, dir, file, by = null, acceptOtherDatabase = false, afterRestore = null, onPhase = () => {} }) {
  const startedAt = new Date();
  const fileName = path.basename(file);
  onPhase('checking');
  const { header, ...check } = await inspectBackup({ db, file });
  if (!check.sameDatabase && !acceptOtherDatabase) {
    throw fail(400, `This backup is from the database "${check.database}", not "${check.currentDatabase}". Tick the box to confirm you want it to replace this database.`);
  }

  onPhase('before-restore backup');
  const before = await runBackup({ db, dir, kind: 'before-restore', by });

  const names = check.collections.filter((c) => !c.skipped).map((c) => c.name);
  let swapped = 0;
  setRestoring(true);
  try {
    // Load: everything goes into side copies first. Any failure here leaves the live data exactly as it was.
    onPhase('loading');
    await dropSideCopies(db);
    try {
      for (const name of names) await db.createCollection(SIDE_PREFIX + name, header.collections[name].options || {});
      let batch = [], batchOf = null, bytes = 0;
      const flush = async () => {
        if (batch.length) await db.collection(SIDE_PREFIX + batchOf).insertMany(batch, { ordered: true });
        batch = []; bytes = 0;
      };
      await readBackup(file, async (c, d, size) => {
        if (c === LOG_COLLECTION) return;
        if (c !== batchOf) { await flush(); batchOf = c; }
        batch.push(d); bytes += size;
        if (batch.length >= BATCH_DOCS || bytes >= BATCH_BYTES) await flush();
      });
      await flush();
      for (const name of names) {
        const ix = header.collections[name].indexes || [];
        if (ix.length) await db.collection(SIDE_PREFIX + name).createIndexes(ix);
        const n = await db.collection(SIDE_PREFIX + name).countDocuments();
        const want = check.collections.find((c) => c.name === name).inFile;
        if (n !== want) throw new Error(`"${name}" loaded ${n} records, the file has ${want}`);
      }
    } catch (err) {
      await dropSideCopies(db);
      // Our own "damaged file" refusals keep their 400; a database error is a 500.
      const status = err instanceof mongoose.mongo.MongoError ? 500 : (err.status || 500);
      throw fail(status, `The restore stopped while loading the file, so nothing was changed. (${err.message})`);
    }

    // Swap: a few seconds. Each collection is replaced by its loaded copy.
    onPhase('swapping');
    try {
      for (const name of names) {
        await db.renameCollection(SIDE_PREFIX + name, name, { dropTarget: true });
        swapped++;
      }
    } catch (err) {
      await dropSideCopies(db);
      throw fail(500, `The restore stopped while swapping (${swapped} of ${names.length} collections replaced). Restore the "before restore" backup ${before.file} to undo it. (${err.message})`);
    }

    onPhase('updating');
    if (afterRestore) {
      try { await afterRestore(); } catch (err) { console.error('[platform backup] after-restore updates failed:', err); }
    }
  } catch (err) {
    await logRun(db, { action: 'restore', file: fileName, by, startedAt, ok: false, error: err.message, beforeRestore: before.file, swapped });
    throw err;
  } finally {
    setRestoring(false);
  }

  const result = { file: fileName, collections: names.length, records: check.total, beforeRestore: before.file, leftAlone: check.notInFile.map((c) => c.name) };
  await logRun(db, { action: 'restore', file: fileName, records: check.total, by, startedAt, ok: true, beforeRestore: before.file, collections: names.length });
  return result;
}
