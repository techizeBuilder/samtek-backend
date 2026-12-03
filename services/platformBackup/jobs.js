// Feature 40 (2 Dec 2026): backups, checks and restores run in the background (a restore takes about a minute, longer
// than a request should wait); the page follows GET /api/super-admin/backup/status. One job at a time.
import crypto from 'crypto';

let current = null;

export const getJob = () => current;
export const jobRunning = () => !!(current && !current.finishedAt);

/** Starts `fn(setPhase)` in the background. Throws 409 while another job runs. */
export function startJob(type, fn, meta = {}) {
  if (jobRunning()) {
    throw Object.assign(new Error(`Please wait: a ${current.type} is still running.`), { status: 409 });
  }
  const job = { id: crypto.randomUUID(), type, phase: 'starting', startedAt: new Date(), finishedAt: null, result: null, error: null, ...meta };
  current = job;
  job.done = (async () => {
    try {
      job.result = await fn((phase) => { job.phase = phase; });
      job.phase = 'done';
    } catch (err) {
      job.error = err.message || String(err);
      job.errorStatus = err.status || 500;
      job.phase = 'failed';
      if (!err.status) console.error(`[platform backup] ${type} failed:`, err);
    } finally {
      job.finishedAt = new Date();
    }
  })();
  return job;
}

/** What the page sees (no promise). */
export function jobView(job = current) {
  if (!job) return null;
  const { done, ...rest } = job;
  return rest;
}
