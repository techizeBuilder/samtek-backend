// Feature 40 (2 Dec 2026): Super Admin → Settings → Platform Backup. docs/client-features-2026-12/40-platform-backup-*.md
// Mounted in routes/superAdminRoutes.js under its Super Admin guard; only the download (a one-time ticket) sits
// before the login check, so the browser can download with a plain link.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import User from '../models/User.js';
import {
  backupDir, incomingDir, resolveBackupFile, runBackup, listBackups, checkBackup, restoreBackup, history, pruneIncoming,
  deleteBackup, diskInfo,
} from '../services/platformBackup/backupService.js';
import { startJob, jobView, getJob, jobRunning } from '../services/platformBackup/jobs.js';
import { prepareUploadsZip, writeUploadsZip } from '../services/platformBackup/uploadsZip.js';
import { checkFiles } from '../services/platformBackup/fileCheck.js';
import { nightlySettings, saveNightlySettings, nightlyBackupSetupOnce, scheduleNightly } from '../services/platformBackup/nightly.js';
import { runStartupUpdates } from '../services/startupUpdates.js';

const db = () => mongoose.connection.db;
const uploadsDir = () => path.join(process.cwd(), 'uploads');
const who = (req) => ({ id: String(req.user._id || req.user.id), name: req.user.fullName || req.user.username || 'Super Admin' });
const send = (res, err) => {
  const status = err.status || 500;
  if (status >= 500) console.error('[platform backup]', err);
  res.status(status).json({ success: false, message: err.message || 'Something went wrong.' });
};

// ─── Read ────────────────────────────────────────────────────────────────────
export async function getOverview(req, res) {
  try {
    res.json({
      success: true,
      database: db().databaseName,
      backups: await listBackups(backupDir()),
      disk: diskInfo(backupDir()),
      nightly: await nightlySettings(),
      history: await history(db(), 20),
      job: jobView(),
    });
  } catch (err) { send(res, err); }
}

export function getStatus(req, res) {
  res.json({ success: true, job: jobView() });
}

// ─── Back up now ─────────────────────────────────────────────────────────────
export function postRun(req, res) {
  try {
    const by = who(req);
    const job = startJob('backup', (setPhase) => runBackup({ db: db(), dir: backupDir(), kind: 'manual', by, onPhase: setPhase }), { kind: 'manual' });
    res.status(202).json({ success: true, job: jobView(job) });
  } catch (err) { send(res, err); }
}

// ─── Check a file (changes nothing) ──────────────────────────────────────────
export function postCheck(req, res) {
  try {
    const name = req.body?.file;
    const file = resolveBackupFile(backupDir(), name);
    const job = startJob('check', async (setPhase) => { setPhase('reading the file'); return checkBackup({ db: db(), file }); }, { file: name });
    res.status(202).json({ success: true, job: jobView(job) });
  } catch (err) { send(res, err); }
}

const incomingStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = incomingDir(backupDir());
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  // Our own name, never the uploader's: the folder isn't public, and the name must pass resolveBackupFile.
  filename: (req, file, cb) => cb(null, `upload-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.json.gz`),
});
export const uploadBackupFile = multer({
  storage: incomingStorage,
  limits: { fileSize: 2 * 1024 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (/\.gz$/i.test(file.originalname || '')) cb(null, true);
    else cb(Object.assign(new Error('Choose a Samtek backup file (.json.gz).'), { status: 400 }));
  },
}).single('file');

export function postUpload(req, res) {
  uploadBackupFile(req, res, (upErr) => {
    if (upErr) return send(res, { status: upErr.status || (upErr.code === 'LIMIT_FILE_SIZE' ? 413 : 400), message: upErr.message });
    if (!req.file) return send(res, { status: 400, message: 'Choose a backup file first.' });
    try {
      pruneIncoming(backupDir());
      const name = `incoming/${req.file.filename}`;
      const file = resolveBackupFile(backupDir(), name);
      const job = startJob('check', async (setPhase) => { setPhase('reading the file'); return checkBackup({ db: db(), file }); }, { file: name, originalName: req.file.originalname });
      res.status(202).json({ success: true, file: name, job: jobView(job) });
    } catch (err) {
      fs.rm(req.file.path, { force: true }, () => {});
      send(res, err);
    }
  });
}

// ─── Restore ─────────────────────────────────────────────────────────────────
export async function ensureModelIndexes() {
  for (const name of mongoose.modelNames()) {
    try { await mongoose.model(name).createIndexes(); } catch (err) { console.warn(`[platform backup] indexes for ${name}:`, err.message); }
  }
}

async function afterRestore() {
  await ensureModelIndexes();       // indexes added to the code after the backup was made
  await runStartupUpdates();        // decision J: an older backup comes up to today's shape
  await nightlyBackupSetupOnce();   // the restored settings may predate the nightly backup
  await scheduleNightly();          // ... or carry a different time
}

export async function postRestore(req, res) {
  try {
    const { file: name, confirm, password, acceptOtherDatabase } = req.body || {};
    if (confirm !== 'RESTORE') return send(res, { status: 400, message: 'Type RESTORE (in capitals) to confirm.' });
    if (!password) return send(res, { status: 400, message: 'Enter your password.' });
    const file = resolveBackupFile(backupDir(), name);
    const me = await User.findById(req.user._id || req.user.id).select('password').lean();
    if (!me?.password || !(await bcrypt.compare(String(password), me.password))) {
      return send(res, { status: 401, message: 'That password is not right.' });
    }
    const by = who(req);
    const job = startJob('restore', (setPhase) => restoreBackup({
      db: db(), dir: backupDir(), file, by, acceptOtherDatabase: acceptOtherDatabase === true, afterRestore, onPhase: setPhase,
    }), { file: name });
    res.status(202).json({ success: true, job: jobView(job) });
  } catch (err) { send(res, err); }
}

// ─── Delete a backup (added 2 Dec, the user) ─────────────────────────────────
export async function postDelete(req, res) {
  try {
    const name = req.body?.file;
    // Not the file a running check / restore is reading.
    if (jobRunning() && getJob()?.file === name) return send(res, { status: 409, message: 'That backup is being used right now. Wait until it finishes.' });
    const r = await deleteBackup({ db: db(), dir: backupDir(), name, by: who(req) });
    res.json({ success: true, deleted: r });
  } catch (err) { send(res, err); }
}

// ─── Nightly setting ─────────────────────────────────────────────────────────
export async function putSettings(req, res) {
  try {
    res.json({ success: true, nightly: await saveNightlySettings({ enabled: req.body?.enabled, time: req.body?.time }) });
  } catch (err) { send(res, err); }
}

// ─── Uploaded files ──────────────────────────────────────────────────────────
export function postCheckFiles(req, res) {
  try {
    const job = startJob('check-files', (setPhase) => checkFiles({ db: db(), uploadsDir: uploadsDir(), onPhase: setPhase }));
    res.status(202).json({ success: true, job: jobView(job) });
  } catch (err) { send(res, err); }
}

// ─── Downloads: a one-time ticket, so a plain browser link can download (no login header) ───
const TICKET_MS = 60 * 1000;
const tickets = new Map();

export function postTicket(req, res) {
  try {
    const now = Date.now();
    for (const [k, t] of tickets) if (t.expires < now) tickets.delete(k);
    let what;
    if (req.body?.uploads === true) what = { uploads: true };
    else { resolveBackupFile(backupDir(), req.body?.file); what = { file: req.body.file }; }
    const ticket = crypto.randomBytes(24).toString('hex');
    tickets.set(ticket, { ...what, by: who(req), expires: now + TICKET_MS });
    res.json({ success: true, url: `/api/super-admin/backup/download/${ticket}` });
  } catch (err) { send(res, err); }
}

export async function getDownload(req, res) {
  const t = tickets.get(req.params.ticket);
  tickets.delete(req.params.ticket); // single use
  if (!t || t.expires < Date.now()) {
    return res.status(410).type('text/plain').send('This download link has expired. Go back to Platform Backup and press Download again.');
  }
  try {
    if (t.file) {
      const file = resolveBackupFile(backupDir(), t.file);
      res.set({
        'Content-Type': 'application/gzip',
        'Content-Length': String(fs.statSync(file).size),
        'Content-Disposition': `attachment; filename="${path.basename(file)}"`,
      });
      fs.createReadStream(file).pipe(res);
      return undefined;
    }
    const startedAt = new Date();
    const prepared = await prepareUploadsZip(uploadsDir());
    const name = `samtek-uploads-${new Date().toISOString().slice(0, 10)}.zip`;
    res.set({ 'Content-Type': 'application/zip', 'Content-Length': String(prepared.total), 'Content-Disposition': `attachment; filename="${name}"` });
    const r = await writeUploadsZip(prepared, res);
    res.end();
    await db().collection('platformbackuplogs').insertOne({ action: 'files', file: name, size: r.bytes, records: r.files, by: t.by, startedAt, finishedAt: new Date(), ok: true });
    return undefined;
  } catch (err) {
    if (res.headersSent) { res.destroy(err); return undefined; }
    return send(res, err);
  }
}
