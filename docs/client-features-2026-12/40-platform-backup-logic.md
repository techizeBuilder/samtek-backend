# Feature 40: Platform Backup that works (logic and decisions)

*2 December 2026. Found in feature 37's browser test (1 Dec): Platform Backup has never worked. Feature 37 decision F keeps it with the Super Admin: it's the whole database, every company.*

## Today
- **Where:** Super Admin → Settings → **Platform Backup**, two boxes.
- **Download Backup:** calls `/api/super-admin/backup`. **That address doesn't exist** on the server, so it always fails ("API endpoint not found").
- **Restore Backup:** a file picker (`.json` / `.sql`) and a button that only shows "Restore initiated". **Nothing is sent and nothing happens.**
- **An old, unused setting:** the platform settings have `backup.enabled / frequency / time` (weekly, 02:00) and a save function for it. No address calls it and no timer uses it, so it has never done anything.

## The facts that shape it
| | On dev today |
|---|---|
| **The database** | `samtek-erp`: **178 collections, 4,748 records, about 61 MB.** Every company's data is in the same collections |
| **The biggest** | `leads` 31 MB (131 leads) and `orders` 26 MB (70 orders): pictures saved inside the records |
| **A compressed backup** | **about 33 MB**, made in **about 34 seconds** from this PC (on the server, next to the database, it's faster) |
| **Uploaded files** (`server/uploads`) | **223 MB, 408 files**, of which 194 MB is LMS videos. They are **not** in the database |
| **How records point at files** (checked 2 Dec) | **596 file links.** Every one ends in `uploads/<folder>/<file>`, in three spellings: `/uploads/…` (219), `uploads/…` (157), `http://localhost:5000/uploads/…` (220, leads). So the place **inside** `uploads` is what matters |
| **Files already missing on dev** | **179 of the 596 links have no file on disk** (marketing flyers, expenses, job documents…), most likely lost in the November PC reset. Nothing to do with this change, but the "Check files" button (decision B) shows them |
| **Tools** | `mongodump` / `mongorestore` aren't installed (here, and we can't count on them on the live server). So it's built in Node, with what the server already has |
| **The database server** | MongoDB 7, a single server (no replica set), so a restore **can't be one all-or-nothing step**. The safety steps below make up for that |

**Why not plain JSON:** plain JSON turns record ids and dates into text. Restored like that, every link between records (order → customer, PO → vendor…) breaks. The backup uses **MongoDB's own exact format (Extended JSON)**, which keeps ids, dates and money amounts exactly as they are.

## What changes

### 1. Download Backup
- **The Super Admin clicks Download Backup;** the server streams the whole database into **one compressed file**, e.g. `samtek-backup-samtek-erp-2026-12-02-1530.json.gz`.
- **Inside** (one line per record, compressed):
  - **a first line** describing it: the app, the database name, when, by whom, and the number of records per collection
  - **every record of every collection,** plus each collection's indexes (so a restore rebuilds them)
  - **a last line saying "complete"** with the totals. A file cut off halfway (a broken download) is recognised and refused on restore.
- **The file is for restoring,** not for opening in Excel.

### 2. Restore Backup: check first, then replace
1. **The Super Admin chooses the file.** It's uploaded to a private folder on the server (never under `/uploads`, which is public).
2. **The server checks it, changing nothing:**
   - it is a Samtek backup and it's complete (the last line matches)
   - which database it came from and when
   - a table: each collection, **records in the file vs records now**
   - collections that exist now but aren't in the file (made by newer features); they're **left as they are**
3. **The Super Admin confirms:** types **RESTORE** and their own **password**.
4. **The server first makes an automatic backup of the database as it is now** ("before restore"), kept on the server. If the restore is the mistake, that file undoes it.
5. **It loads the file into side copies** of each collection. **The live data isn't touched yet.** If anything fails here, the side copies are thrown away and nothing has changed.
6. **Only when everything has loaded,** it swaps each collection for its copy (a few seconds).
7. **While steps 5–6 run** (about a minute on dev), the app is **paused**: other users get "The system is being restored, please try again in a minute", and the timed jobs (sweeps, reminders, emails) skip that minute. So nobody's work lands in a collection that's about to be replaced.
8. **After it:** the start-up one-time updates (grants, per-company copies) run again, so an older backup comes up to today's shape. The page shows the result: collections and records restored.

### 3. Automatic backups on the server (if you agree, decision G)
- **Every night at 02:00** a backup is made and kept in the server's private backup folder.
- **The last 7 are kept;** older ones are deleted.
- **The Platform Backup page lists them** (date, size, nightly / manual / before-restore) with **Download** and **Restore from this** on each.
- **On / off and the time** use the old unused setting.

### 4. A history
- **Every backup and restore is logged:** who, when, the file, the size, the result.
- **The page shows the last ones.** A restore doesn't wipe this history.

## Decisions for you (my recommendation first)
| # | Question | Recommendation |
|---|---|---|
| **A** | What a backup holds | **The whole database:** every collection, every company, with indexes. One company alone isn't offered (see K) |
| **B** | Uploaded files (photos, PDFs, videos: 223 MB) | **Not in the database backup.** A separate **"Download uploaded files"** button gives a `.zip` of the uploads folder. Putting them back is by hand, since only a lost server needs it. A database restore leaves the files as they are. **How the files land in the right place (your question, 2 Dec):** (1) the zip holds **one top folder `uploads/`** with the same subfolders inside, so unzipping it **in the server folder** (next to `index.js`) puts every file back at the exact path the records point to; (2) the zip carries a **file list** (path + size of each file) and a short **"how to put back"** note; (3) a **"Check files"** button on Platform Backup reads every file link in the database and says how many are on disk and which are missing, so after putting them back it should say "0 missing"; (4) the suite unzips into an empty folder and compares every file with the original |
| **C** | The format | **One compressed file in MongoDB's exact format** (`.json.gz`), with a first line describing it and a last "complete" line. Restore only accepts this format (the `.sql` choice goes) |
| **D** | Restore safety | **All of these:** a check that changes nothing, with the table; typing RESTORE + the Super Admin's password; an automatic "before restore" backup; load into side copies first, then swap; the app paused while it runs |
| **E** | Collections not in the file (newer than the backup) | **Left as they are,** and listed in the check so you see them |
| **F** | A backup from a **different database** (e.g. a dev file on the live server) | **Refused unless the Super Admin ticks** "I understand this backup is from *samtek-erp* and will replace this database". It's shown in red in the check |
| **G** | Automatic nightly backups | **Changed 2 Dec (you): OFF by default;** the Super Admin switches it on if wanted. *Was:* **Yes:** on, 02:00, the last 7 kept on the server, listed on the page with Download / Restore from this. The Super Admin can switch it off or change the time |
| **H** | A password on the backup file | **No, for now.** The page says plainly that the file holds every company's data, including login password codes and mailbox passwords, so keep it somewhere safe. A file password can be added later |
| **I** | Who | **The Super Admin only** (the whole `/api/super-admin` area already needs that role). The password again only for a restore. Every backup and restore goes into the history |
| **J** | After restoring an older backup | **The start-up one-time updates run again** straight away. Note: people's passwords go back to what they were at the backup's time, the Super Admin's too |
| **K** | Restoring **one company** only | **Not in this change.** Every company shares the same collections, so pulling one company out safely is a much bigger job. Can be a later feature if the client wants it |

## How it will be tested
- **A new suite** on a made-up database (never dev's real one): a backup → change and delete records → restore → every record back exactly (ids, dates, amounts), indexes back; a cut-off file refused; a file from another database refused without the tick; a load failure halfway leaves the data untouched; non-Super Admins refused; the pause.
- **The browser test on dev:** take a backup, check it lists the right counts, make a small marked change, restore the same backup, see the change gone. The "before restore" backup is the undo if anything goes wrong.

**Decided 2 Dec (you): A–K as recommended**, B with the zip layout, file list and "Check files" button above.

**Built 2 Dec** as decided: see [40-platform-backup-changes.md](40-platform-backup-changes.md). Additions to this doc:
- **Manual and before-restore backups:** the newest 5 of each are kept.
- **Uploaded restore files:** the newest 3.
- **A backup runs in the background:** the page shows its progress and the list.
- **Added 2 Dec (you):**
  - **Delete** on each backup (asks in the row first; logged in the History), because live backups will be much bigger than dev's
  - **the space the backups use and what's free on the disk,** shown above the list
  - **the nightly backup OFF by default**
