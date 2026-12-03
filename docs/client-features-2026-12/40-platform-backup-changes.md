# Feature 40: Platform Backup that works (what was built)

*Built 2 December 2026. Logic and your decisions (A–K as recommended): [40-platform-backup-logic.md](40-platform-backup-logic.md). Plan: [40-platform-backup-plan.md](40-platform-backup-plan.md). Browser test: [40-platform-backup-test-roadmap.md](40-platform-backup-test-roadmap.md).*

## Before
- **Download Backup** called an address that didn't exist, so it always failed.
- **Restore Backup** only showed "Restore initiated".
- **A saved schedule** (weekly, 02:00) was never used.

## Now: Super Admin → Settings → Platform Backup
| Box | What it does |
|---|---|
| **Warning** | The file holds every company's data, including login password codes and mailbox passwords (H) |
| **Back up now** | Makes a backup of the whole database **on the server** (about 30 seconds on dev). A blue bar shows what it's doing; then it appears in the list |
| **Nightly backup** | On / off + the time (India time). **Off by default** (your change, 2 Dec; G first said on); the Super Admin switches it on if wanted. When on, the newest 7 are kept |
| **Backups on the server** | Each backup: when, who, kind (Nightly / Manual / Before restore), records, size, **Download**, **Restore from this** and **Delete**. Above the list: how many backups, the space they use, and what's free on the server's disk (red when under 10% free) |
| **Restore from a file** | Upload a `.json.gz` you downloaded earlier → it's checked → the same confirm window |
| **Uploaded files** | **Download uploaded files (.zip)** and **Check files** (B) |
| **History** | The last 20 backups, restores and file downloads, with who and when. A restore never wipes it |

### The backup file (A, C)
- **One compressed file,** e.g. `samtek-backup-samtek-erp-2026-12-02-120914-manual.json.gz`.
- **What's inside:** every collection of every company, with its indexes, in MongoDB's exact format. Ids, dates, money amounts and number types come back exactly.
- **How it's checked:** the first line says what it is (database, when, who); the last line says "complete" with the totals. A file cut off halfway is refused.
- **On dev:** 4,752 records in 179 collections, 33 MB.

### A restore, step by step (D, E, F, I, J)
1. **The check (changes nothing):** the file is read to the end, then a window shows:
   - the database it came from, when, who
   - a table per collection: **in the file / now** (rows that differ are shaded)
   - collections that aren't in the file: **left as they are**
2. **From another database:** a red box. You must tick "I understand this backup is from … and will replace this database" (F).
3. **To confirm:** type **RESTORE** and your **password**.
4. **A "before restore" backup** of the data as it is now is made first. It appears in the list, so the restore can be undone.
5. **Load:** everything is loaded into side copies. **If anything fails here, nothing has changed.**
6. **Swap:** each collection is swapped for its loaded copy (seconds).
7. **Then:**
   - the indexes the code needs today are made
   - the start-up one-time updates run again (J), so an older backup comes up to today's shape
   - the nightly schedule is re-read
8. **During steps 5–7 the app is paused:**
   - everyone else gets "The system is being restored, please try again in a minute"
   - the timed jobs (sweeps, reminders, emails) skip their run
   - your page keeps showing the progress
9. **The result box** says what was restored, and names the before-restore file to use if you want to undo it.

### Uploaded files (B)
- **The zip:**
  - **one folder, `uploads/`,** with the same sub-folders, so unzipping it **in the server folder** puts every file back where its record points
  - **inside:** `uploads/_backup-file-list.txt` (each file and its size) and `HOW-TO-PUT-BACK.txt`
  - **on dev:** 408 files, 232 MB
- **Check files:** reads every file link in the database and shows **links / on disk / missing**, with a folded list of the missing ones.
  - **On dev today:** 596 / 417 / **179 missing**, most likely lost in the November PC reset. This change didn't cause them.

### Delete a backup (added 2 Dec, your point: live backups will be much bigger than dev's)
- **Delete** on each row asks in the row first: "Delete this backup from the server? It can't be undone." A before-restore backup adds "It is the undo of a restore."
- **What can be deleted:**
  - only listed backups (not an upload waiting in `incoming/`)
  - not the file a running check or restore is reading (409)
- **The History** shows "Backup deleted (kind)" with the space freed and who.
- **Address:** `POST /api/super-admin/backup/delete {file}`. The space line comes with `GET /backup` (`disk: used, count, free, total`).

## Who and safety
- **Super Admin only:** the whole `/api/super-admin` area already needs that role. A restore also needs the password.
- **Where backups are kept:** `server/backups/`, **outside `/uploads`** (which is public), and out of git (`.gitignore`). `BACKUP_DIR` can point elsewhere.
- **Downloads:** a one-time link, valid 60 seconds, made only for the Super Admin. A plain browser download then works and shows its own progress.
- **File names from the page** must be a backup name inside that folder (`../…` is refused).
- **Uploads:**
  - only `.gz` is accepted, saved under our own name in `backups/incoming/`
  - the newest 3 are kept
  - a refused upload leaves no file
- **One job at a time:** a second backup / check / restore while one runs gets "Please wait".
- **After a crash:** at start-up the server removes leftover side copies and half-written files.

## Not obvious
- **The pause covers this server only.** Another server pointed at the same database (only happens on dev) isn't paused.
- **A failed restore attempt** that stops at the very first check (e.g. not a Samtek file) isn't written into the history. The page shows the error.
- **Passwords go back** to what they were when the backup was made, yours too.
- **The live server, if it sits behind a web proxy:** "Restore from a file" uploads the whole file (about 33 MB today). The proxy's upload limit must allow it. Restoring from the list on the server needs no upload.
- **Nightly is off on dev too.** The first version switched it on this morning; it was switched off by script when you asked (2 Dec). Switched on, each night's backup is about 33 MB (7 kept, about 230 MB of disk).

## Code
- **New, server:**
  - `services/platformBackup/`:
    - `backupFormat.js`: write and read the file
    - `backupService.js`: backup, list, check, restore, retention, history
    - `jobs.js`: one background job at a time
    - `pause.js`: the 503 pause and the timed-job wrap
    - `uploadsZip.js`: the zip, plain Node
    - `fileCheck.js`
    - `nightly.js`
  - `controllers/platformBackupController.js`
  - `services/startupUpdates.js`: the start-up one-time updates, moved **unchanged** out of `index.js` (checked line by line)
- **Changed, server:**
  - `index.js`: the pause, the timed-job wrap, `runStartupUpdates()`, the start-up clean-up, the nightly schedule
  - `routes/superAdminRoutes.js`: 10 routes under `/backup`
  - `models/Settings.js`: `backup.setupAt`
  - `controllers/settingsController.js`: the never-used `updateBackupSettings` removed
  - `.gitignore`: `backups/`
- **Client:**
  - new: `components/settings/PlatformBackup.jsx`
  - changed: `pages/admin/AdminSettings.jsx` (the old placeholder replaced)
- **Different from the plan:** the history is a plain collection (`platformbackuplogs`, written with the database handle the backup uses), not a mongoose model. That lets the suite run it on a throw-away database too.

## Tests
- **`platformbackup` (58):** throw-away databases and folders only, dropped after.
  - **The round trip,** every field identical:
    - ₹12345.67 exact
    - double / int / long / decimal / date types kept
    - a long beyond JavaScript's safe numbers exact
    - nested dates, binary
  - **What else comes back:** unique + TTL indexes, an empty collection, 1,200 rows in batches.
  - **What's left alone:** a newer collection.
  - **The before-restore file** holds the pre-restore data; the history survives.
  - **Refused:** cut-off, forged-total and foreign files.
  - **Another database:** refused without the tick, accepted with it.
  - **A failure while loading** leaves the data untouched (500, "nothing was changed").
  - **Retention:** 8 nightly → 7.
  - **File names:** `../` refused.
  - **The pause:** 503, the progress check passes, timed jobs skip.
  - **The zip,** unzipped by Windows' own `tar`: byte-equal at `uploads/<same path>`, the file list and the note there.
  - **Check files** counts.
- **`platformbackup-http` (40):** through the dev server, **no restore can reach dev's data**.
  - **Refused:** other roles (403); missing RESTORE / password (400); wrong password (401); `../` (400).
  - **A real backup of dev:** 4,752 records, 33 MB.
  - **One job at a time:** a second job gets 409.
  - **The check.**
  - **The one-time link:** used twice → 410; expired after 60 s → 410.
  - **Upload + check;** a `.txt` upload → 400.
  - **The nightly setting:** checked, saved and put back.
  - **The uploads zip:** 410 entries = 408 files + 2.
  - **Check files:** 596 / 417 / 179, the same as the read-only scan.
  - **Clean-up:** its files and history rows deleted.
- **Regression:** `superadmin` 31, `settingssplit` 32, `loginlogo` 8, `settingsmove` 47, all passed.
- **`platformbackup-delete` (16), added with Delete, dummy files only:**
  - **The space line:** matches the folder; free / total disk shown.
  - **Refused:** a Company Admin (403); `../index.js` and `../.env` (400); an `incoming/` upload (400); a missing file (404).
  - **Deletes:** a Manual and a Before-restore backup, which leave the list.
  - **The history row:** size and who.
  - **Your real backup** in the folder was untouched.
  - **Re-run after the change:** `platformbackup` 58 and `superadmin` 31 passed again.
