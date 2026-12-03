*Feature 40, approved 2 Dec 2026 (plan mode). Logic: [40-platform-backup-logic.md](40-platform-backup-logic.md).*

# Plan: Feature 40, Platform Backup that works

## Context
Super Admin → Settings → Platform Backup has never worked: Download calls `/api/super-admin/backup`, which doesn't exist, and Restore is a placeholder toast. The logic doc `docs/client-features-2026-12/40-platform-backup-logic.md` was **decided 2 Dec: A–K as recommended**, with B = a `.zip` of uploads laid out as `uploads/…`, a file list inside, and a "Check files" button.

**Facts that shape the build:**
- dev db: 178 collections, ~61 MB; a gzip backup is ~33 MB and took ~34 s from the PC
- no `mongodump`; Mongo 7 single server (no transactions)
- uploads 223 MB / 408 files, served as public static (so backups must live **outside** `uploads`)
- `Settings.backup {enabled, frequency, time}` + `updateBackupSettings` exist but were never routed
- `authenticateToken` re-reads the user per request (`middleware/auth.js:26`), so tokens keep working after a restore as long as the user exists in the restored data

## Approach

### Server: `services/platformBackup/` (new)
Every function takes `db` (a native Db handle) and `dir` (the backup folder), so the suite can run on a throw-away database and folder.

1. **`backupFormat.js`: write and read the file**
   - **writeBackup(db, file, meta):** a gzip stream of lines.
     - **line 1, the header:** `{type:'samtek-backup', version:1, database, createdAt, createdBy, kind, collections:{name:{count, options, indexes}}}`
     - **then one line per record:** `{c, d}`, with `d` = `EJSON.serialize(doc, {relaxed:false})`
     - **last line:** `{type:'end', total, perCollection}`
     - written to `name.part`, renamed when finished
     - **counts come from the cursor**, so the end line is the truth; the header's counts are the estimate at the start
     - collections named `__restore__*` are skipped
   - **readBackup(file, onRecord):** gunzip + readline.
     - **checks:** the header type/version, every line parses, the end line exists, its totals equal the counted records
     - **returns** `{header, counts, complete}`
     - **refuses** cut-off or foreign files with a clear message
2. **`backupService.js`**
   - **runBackup({db, dir, kind:'manual'|'nightly'|'before-restore', by}):** writes `samtek-backup-<db>-YYYY-MM-DD-HHmm[-kind].json.gz`, then applies retention and logs the run.
     - **Retention:** nightly keeps the newest 7; manual and before-restore keep the newest 5 each.
   - **listBackups(dir):** reads each file's header line only (cheap). Returns name, kind, date, size and total records.
   - **checkBackup({db, file}), the dry run:**
     - the header, completeness, file vs now per collection
     - collections now that aren't in the file
     - `sameDatabase` (header.database === db.databaseName)
   - **restoreBackup({db, file, by, acceptOtherDatabase}):**
     1. `checkBackup` (refuse if incomplete, or another database without the tick)
     2. `runBackup(kind 'before-restore')`
     3. **load:** for each collection in the file, drop any old `__restore__<name>`, create it (with the saved options), insert in batches of 500 (`EJSON.deserialize`), then create the saved indexes (not `_id_`). **Any error → drop every `__restore__*` and stop; live data untouched.**
     4. **swap:** `rename(__restore__X → X, {dropTarget:true})` per collection
     5. **after:** `ensureModelIndexes()` (each registered mongoose model's `createIndexes()`, adding indexes newer than the backup), then `runStartupUpdates()` (J)
     6. log the result
   - **Skipped on restore:** `platformbackuplogs`, so the history survives (I).
   - **cleanupLeftovers(db, dir) at start-up:** drops stray `__restore__*` collections and deletes `.part` files left by a crash.
3. **`jobs.js`: one job at a time, in memory**
   - **jobs:** backup, check, restore, files-check
   - **state:** `{id, type, phase, startedAt, finishedAt, result|error}`
   - **`GET /status`** reads it; a second job while one runs → 409
4. **`pause.js`: the app paused during a restore (D)**
   - **`setRestoring(bool)` / `isRestoring()`**
   - **`pauseMiddleware`:** while restoring, any `/api` request except `GET /api/super-admin/backup/status` gets 503 "The system is being restored, please try again in a minute"
   - **`pauseCronJobs(cron)`:** wraps node-cron's `schedule` once at start-up, so every timed job (all 21 in `index.js` + `utils/serviceSlaMonitor.ts`) skips its run while restoring. node-cron's default export is a plain, writable exports object (checked).
   - **Limit:** another server sharing the same database isn't paused (dev only). Noted in the changes doc.
5. **`uploadsZip.js` + `fileCheck.js`: B**
   - **streamUploadsZip(res):** a zip writer in plain Node (no new package).
     - **method "store"** (uploads are mostly already compressed); the CRC is read in a first pass with a CRC-32 table, so headers carry the sizes
     - **entries** `uploads/<sub>/<file>`, plus `uploads/_backup-file-list.txt` (path + size each) and `HOW-TO-PUT-BACK.txt`
     - **refuses** over 65,535 files / 4 GB (no ZIP64); fine for today's 408 / 223 MB
   - **checkFiles(db, uploadsDir), a job:** walks every string containing `uploads/` (all three spellings) and reports links / on disk / missing, grouped by collection (missing list capped at 500). The same walk as the read-only `filerefs.mjs` used on 2 Dec.
6. **`models/PlatformBackupLog.js` (new):**
   - **fields:** `action` (backup / restore / files / check-files), `kind`, `file`, `size`, `records`, `by`, `byName`, `startedAt`, `finishedAt`, `ok`, `error`, `summary`
   - **index:** `{startedAt:-1}`; the page reads the newest 20 (bounded)
7. **`services/startupUpdates.js` (new):** `index.js` lines 74–126 (ensureUserIndexes, grants / copies / role trims, department seed) moved unchanged into `runStartupUpdates()`. `index.js` calls it at start; the restore calls it after the swap.
8. **Nightly (G):**
   - **The setting:** reuses `Settings.backup` (frequency enum unused; `time`, `enabled`). A once-only `nightlyBackupSetupOnce()` (flag `backup.setupAt`) sets `enabled:true, time:'02:00'` (decision G: on).
   - **The schedule:** `scheduleNightly()` makes a node-cron task at `time`, Asia/Kolkata, run through `withCronLock('platformBackupNightly', 30 min)` (`services/cronLockService.js`). Saving the settings stops and re-makes the task.
9. **Where the files live:**
   - `process.env.BACKUP_DIR || path.join(process.cwd(), 'backups')` → `server/backups/`, never under `uploads`
   - restore uploads go to `backups/incoming/` via multer: `.gz` only, `safeExt` from `utils/safeUpload.js`, 2 GB limit
   - **path safety:** a `file` name from the client must match `^[\w.-]+\.json\.gz$` and resolve inside the folder

### Routes: `routes/superAdminRoutes.js`
All under the existing Super Admin guard (`router.use` at line 75).

| Method | Path | What |
|---|---|---|
| GET | `/backup` | list + nightly setting + last 20 history + current job |
| GET | `/backup/status` | the current job (allowed during the pause) |
| POST | `/backup/run` | a backup now → job |
| POST | `/backup/upload` | an uploaded file → `incoming/`, then the check job |
| POST | `/backup/check` `{file}` | the check job on a listed file |
| POST | `/backup/restore` | `{file, confirm:'RESTORE', password, acceptOtherDatabase}`. Password via `bcrypt.compare` with the Super Admin's hash (as `auth-routes.js:191`): wrong → 401; confirm ≠ RESTORE → 400; then the restore job |
| PUT | `/backup/settings` | `{enabled, time HH:MM}`; reuses / replaces `updateBackupSettings` |
| POST | `/backup/ticket` | `{file}` or `{uploads:true}` → a one-time ticket, 60 s, bound to the user |
| GET | `/backup/download/:ticket` | **mounted before `authenticateToken`**, so a plain browser link works. The ticket is the login: single use, 60 s. Streams the file (or the uploads zip) with Content-Disposition |
| POST | `/backup/check-files` | the files-check job |

- **`index.js`:**
  - `app.use(pauseMiddleware)` right after `express.json`
  - `pauseCronJobs` before the first `cron.schedule`
  - `cleanupLeftovers`, `nightlyBackupSetupOnce`, `scheduleNightly` after `connectDB`

### Client
- **New `components/settings/PlatformBackup.jsx`,** replacing the backup block in `pages/admin/AdminSettings.jsx` (lines 326–362):
  - **A warning box (H):** the file holds every company's data, including password codes and mailbox passwords
  - **Back up now:** the job's progress (polls `/status` every 2 s while a job runs), then the list refreshes
  - **Nightly backup:** switch + time + Save
  - **Backups on the server:** date, kind (Nightly / Manual / Before restore), size, records, **Download** (ticket → `window.location`) and **Restore from this**
  - **Restore from a file:** `.json.gz` upload → the check
  - **The check / confirm dialog:**
    - source database + date + by
    - a table of collection, in the file, now
    - collections not in the file ("left as they are")
    - another database → red box + a required tick (F)
    - type RESTORE + password → Restore
    - progress (load → swap → updates), then the result
  - **Uploaded files:** Download uploaded files (.zip) + Check files (links / on disk / missing, missing list folded)
  - **History:** the last 20
- **Calls:** `apiRequest` from `@/lib/queryClient`; queries with `refetchOnMount: 'always'`

## Files
- **New:** `server/services/platformBackup/{backupFormat,backupService,jobs,pause,uploadsZip,fileCheck}.js`, `server/models/PlatformBackupLog.js`, `server/services/startupUpdates.js`, `client/src/components/settings/PlatformBackup.jsx`
- **Changed:** `server/index.js` (start-up block moved, pause, cron wrap, nightly), `server/routes/superAdminRoutes.js`, `server/models/Settings.js` (`backup.setupAt`), `server/controllers/settingsController.js` (`updateBackupSettings` time check + reschedule), `client/src/pages/admin/AdminSettings.jsx`
- **Docs:**
  - `40-platform-backup-plan.md` (a copy of this), `-changes.md`, `-test-roadmap.md`
  - the README row
  - logic doc marked built
  - daily report + memory

## Verification
1. **Syntax:** `node --input-type=module --check < file` on every new / changed server file before the dev server reloads (memory: ESM check).
2. **New kit suite `platformbackup`** (scratchpad, via `run-hook.mjs`).
   - **Service tests** on a **throw-away database** (`samtek-f40-test-<rand>` on the same Mongo) and a temp folder; dropped after:
     - seed ObjectIds, Dates, Decimal128, nested arrays, a unique + a TTL index, an empty collection
     - backup → change / delete / add records → restore → every record equal by EJSON (hand-checked values), indexes back, the added collection left alone
     - a cut-off file and an altered end line refused
     - another database refused without the tick, accepted with it
     - a forced insert failure mid-load leaves the live collections untouched + no `__restore__*` left
     - a before-restore file is made; retention (8 nightly → 7)
     - the history survives a restore
     - pause: 503 for `/api/x`, `status` passes, a wrapped cron callback skipped
     - the zip: unzip with `tar -xf` into an empty folder, each file byte-equal + the file list correct
     - checkFiles counts on a made-up folder
   - **HTTP tests against the dev server, refusals only, nothing restored:**
     - Company Admin / Sales → 403
     - restore with a wrong password → 401, with no RESTORE → 400
     - bad file names (`../x`) → 400
     - a ticket used twice → second refused; an expired ticket refused
     - `POST /backup/run` on dev → a real file appears in the list, with counts matching `db.stats` (dev's backup is read-only), then the test deletes that file
3. **Regression:** `superadmin` (Super Admin guard) + `settingssplit` / `loginlogo` (the same settings page), plus a quick dev-server restart check that the start-up updates still run (the log lines).
4. **The user's browser test (roadmap):**
   - back up now
   - download it
   - Check files (expect today's 179 missing)
   - make a marked change
   - restore the same backup from the list
   - the change is gone, the history shows both
   - the before-restore file listed
