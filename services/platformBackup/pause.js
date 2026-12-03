// Feature 40 (2 Dec 2026): the app is paused while a restore replaces the data (decision D), so nobody's work lands
// in a collection that is about to be swapped. Only this server is paused: another server on the same database
// (dev only) isn't.
let restoring = false;

export const isRestoring = () => restoring;
export function setRestoring(on) { restoring = !!on; }

export const PAUSE_MESSAGE = 'The system is being restored, please try again in a minute.';

/** Every /api request gets 503 while a restore runs, except the Super Admin's progress check. */
export function pauseMiddleware(req, res, next) {
  if (!restoring || !req.path.startsWith('/api')) return next();
  if (req.method === 'GET' && req.path === '/api/super-admin/backup/status') return next();
  return res.status(503).json({ success: false, paused: true, message: PAUSE_MESSAGE });
}

/** Wraps node-cron's schedule once, so every timed job skips its run while a restore runs. */
export function pauseCronJobs(cron) {
  if (!cron || cron.__pausedForRestore) return;
  const original = cron.schedule;
  cron.schedule = function schedule(expression, fn, options) {
    const run = typeof fn === 'function'
      ? (...args) => {
        if (restoring) { console.log(`[CRON] ${expression}: skipped, a restore is running`); return undefined; }
        return fn(...args);
      }
      : fn;
    return original.call(this, expression, run, options);
  };
  cron.__pausedForRestore = true;
}
