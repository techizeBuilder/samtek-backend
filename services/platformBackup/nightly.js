// Feature 40 (2 Dec 2026), decision G: a backup every night (02:00 India time unless the Super Admin changes it),
// the newest 7 kept. Uses the platform settings' old, never-used `backup` fields (enabled, time).
// Changed 2 Dec (the user): OFF by default; the Super Admin switches it on if they want it.
import mongoose from 'mongoose';
import cron from 'node-cron';
import Settings from '../../models/Settings.js';
import { withCronLock } from '../cronLockService.js';
import { runBackup, backupDir } from './backupService.js';
import { startJob, jobRunning } from './jobs.js';

export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
let task = null;

/** Once: the nightly backup starts OFF at 02:00 (the old weekly setting never did anything). */
export async function nightlyBackupSetupOnce() {
  const s = await Settings.getSettings();
  if (s.backup?.setupAt) return;
  await Settings.updateOne({ _id: s._id }, { $set: { 'backup.enabled': false, 'backup.frequency': 'daily', 'backup.time': '02:00', 'backup.setupAt': new Date() } });
  console.log('Platform Backup: nightly backup set up once (off, 02:00)');
}

export async function nightlySettings() {
  const s = await Settings.findOne({}, { backup: 1 }).lean();
  return { enabled: !!s?.backup?.enabled, time: TIME_RE.test(s?.backup?.time || '') ? s.backup.time : '02:00' };
}

/** (Re)makes the nightly task from the saved setting. Called at start-up, after a save and after a restore. */
export async function scheduleNightly() {
  if (task) { task.stop(); task = null; }
  const { enabled, time } = await nightlySettings();
  if (!enabled) { console.log('Platform Backup: nightly backup is off'); return null; }
  const [h, m] = time.split(':').map(Number);
  task = cron.schedule(`${m} ${h} * * *`, async () => {
    try {
      if (jobRunning()) { console.log('[CRON] Nightly backup skipped: another backup job is running'); return; }
      await withCronLock('platformBackupNightly', 30 * 60 * 1000, async () => {
        const job = startJob('backup', (setPhase) => runBackup({ db: mongoose.connection.db, dir: backupDir(), kind: 'nightly', by: null, onPhase: setPhase }), { kind: 'nightly' });
        await job.done;
        if (job.error) console.error('[CRON] Nightly backup failed:', job.error);
        else console.log(`✅ [CRON] Nightly backup ${job.result.file} (${job.result.records} records)`);
      });
    } catch (err) {
      console.error('[CRON] Nightly backup failed:', err.message);
    }
  }, { timezone: 'Asia/Kolkata' });
  console.log(`✅ Platform Backup: nightly backup scheduled (${time} India time)`);
  return time;
}

export async function saveNightlySettings({ enabled, time }) {
  if (typeof enabled !== 'boolean') throw Object.assign(new Error('Say whether the nightly backup is on.'), { status: 400 });
  if (!TIME_RE.test(time || '')) throw Object.assign(new Error('The time must be HH:MM (24-hour), e.g. 02:00.'), { status: 400 });
  const s = await Settings.getSettings();
  await Settings.updateOne({ _id: s._id }, { $set: { 'backup.enabled': enabled, 'backup.time': time, 'backup.frequency': 'daily', 'backup.setupAt': s.backup?.setupAt || new Date() } });
  await scheduleNightly();
  return nightlySettings();
}
