# Feature 40: Platform Backup (browser test)

*On dev, as the Super Admin. What changed: [40-platform-backup-changes.md](40-platform-backup-changes.md).*

**This test really restores dev's database** (step 5), using a backup made a minute earlier, so the data comes back the same.
- **Two ways back if anything goes wrong:** the "before restore" backup the restore makes itself, and the copy you download in step 2.
- **Do it when nobody else is using dev:** for about a minute everyone else sees "please try again in a minute".

## 1. The page
1. **Super Admin → Settings → Platform Backup:** the amber warning, Back up now, Nightly backup (**Off, 02:00**), an empty list, Restore from a file, Uploaded files, History.

## 2. Back up now
1. **Press Back up now:** a blue bar "Backing up… writing", about 30 seconds.
2. **Then:**
   - a toast with the file name, about 4,750 records and 33 MB
   - the list shows it: Manual, by you
   - the History has it
3. **Press Back up now twice quickly:** the second press is refused with "Please wait…" (or the button is already disabled).
4. **Download it:** the browser downloads `samtek-backup-samtek-erp-….json.gz` (33 MB) with its own progress. **Keep this file** until the test is finished.

## 3. The nightly setting
1. **Switch it on, set 03:30, Save:** the toast "Nightly backup on, at 03:30".
2. **Switch it off again, Save:** "Nightly backup off". (Leave it on only if you want dev backed up every night: 33 MB each, the newest 7 kept.)

## 4. Check files and the uploads zip
1. **Check files:** after a while, "596 file links · 417 on disk · **179 missing**".
   - **Open "Which are missing":** the list by collection (marketing flyers, expenses, job documents…).
   - **These were lost before this change** (most likely the November PC reset).
2. **Download uploaded files (.zip):** about 232 MB.
   - **Open it in Windows:** one folder, `uploads`, with the same sub-folders as on the server
   - **Also inside:** `HOW-TO-PUT-BACK.txt` and `uploads/_backup-file-list.txt`
   - **The History** shows "Uploaded files downloaded".

## 5. Restore (the real one)
1. **Make a marked change to restore away:** e.g. as test-1's HR, change a person's phone number to 9999999999. Note who.
2. **Back as the Super Admin:** on the backup from step 2, press **Restore from this**. The check runs ("Checking the file…"), then the window opens:
   - From the database **samtek-erp** (no red box)
   - the table: in the file vs now, almost all the same (a few rows shaded, e.g. notifications, the history)
   - "Not in the backup, left as they are" (probably none)
3. **The Restore button** stays disabled until you type **RESTORE** and your password.
   - **Try a wrong password first:** "That password is not right."
4. **With the right password, press Restore:**
   - **the blue bar's steps:** checking → before-restore backup → loading → swapping → updating, saying the app is paused for everyone else
   - **while it runs,** open dev in another browser as someone else: "The system is being restored, please try again in a minute".
5. **When it's finished:**
   - the green box "Restored … collections, … records", naming the before-restore file
   - the list now has a **Before restore** backup
   - the History has the Restore
6. **The marked phone number is back** to what it was.
7. **Log in again as the test-1 users you use:** everything is as it was.

## 6. Restore from a file
1. **Restore from a file:** choose the file you downloaded in step 2 → **Upload and check** → the same window opens. **Cancel** (no need to restore twice).
2. **Choose any other file** (e.g. a .txt renamed): it's refused.

## 7. Delete a backup
1. **Above the list:** "N backups using … MB · … free on the server's disk".
2. **On a Manual backup you don't need** (not the one from step 2 until the test is finished), press **Delete**.
   - **The row asks** "Delete this backup from the server? It can't be undone." **Cancel** leaves it.
   - **Delete → Yes, delete:** the toast "Backup deleted … MB freed"; the row goes; the space line drops; the History shows "Backup deleted (Manual)".
3. **On the Before restore backup** (from step 5): the question adds "It is the undo of a restore." Delete it only if you're happy with the restore.

## 8. Nobody else
1. **As test-1's Company Admin, open `/admin/settings`:** the page is refused (Super Admin only). The server refuses its backup addresses too (the suite checks that).

## Result
**2 Dec 2026 (your browser test, as Admin User; part done):**
- **Steps 1, 2 and 7: PASSED.**
  - **The page:** nightly backup Off.
  - **Back up now:** 12:47 pm, 4,748 records, 33.3 MB, kept running while you changed pages.
  - **Download:** your copy was read to the end by script and is complete.
  - **Delete:** "Backup deleted (Manual) · 33.3 MB freed" in the History.
- **Steps 5 + 6, a real restore from your downloaded file: PASSED.**
  - **Before it,** four marked changes on test-1 by script (`kit/f40-restore-marks.mjs`, saved copy `D:\cs\db-backups\f40-restore-test-2026-12-02\before.ejson`):
    - a customer added ("Zz Restore Test")
    - a customer renamed ("nov 17 test (CHANGED…)")
    - a customer deleted ("24oct test 2")
    - the Store Head renamed
  - **Upload and check:** customers 125 / 125.
  - **RESTORE + password:** the green box "178 collections, 4,748 records" (the 179th, the history, is never replaced), with the before-restore file `…-134834-before-restore.json.gz`.
  - **Checked by script after it:**
    - all four marks undone
    - every collection's count equal to the 12:47 file
    - no side copies left
    - the history kept (backup, delete, before-restore, restore)
    - nightly still off; the users' indexes there
- **Fixed from what you saw:**
  - "Check files" ran out of its box
  - "1 KB" / "265577.9 MB" → "0 MB" / "265.6 GB"
  - the window and result now show your uploaded file's own name (not `upload-…`)
  - the blue bar says "paused for everyone else" only from loading on (the pause starts there)
- **Added on your request:** nightly off by default; Delete; the space line.
- **Not done yet:** step 3 (nightly on → Save → off), step 4 (Check files, the uploads zip), step 8 (a Company Admin refused; the suite covers the server side).

**3 Dec 2026 (the user, as the Super Admin):**
- **Step 3: PASSED.** On at 03:30 and Save: saved as on, daily, 03:30 (11:54). Off and Save: saved as off (11:57), checked read-only both times. The time stays 03:30 for the next switch-on. **Nightly is OFF on dev.**
- **Step 4: PASSED.**
  - **Check files:** "596 file links · 417 on disk · 179 missing", exactly as expected.
  - **The zip:** `samtek-uploads-2026-12-03.zip`, 232 MB, 411 entries (read with Windows' zip reader, not unpacked):
    - one top folder `uploads` (18 sub-folders: lead-documents 198, rd-docs 68, delivery-docs 42, quote-evidence 17, vendor-documents 16, …)
    - `HOW-TO-PUT-BACK.txt` at the top
    - `uploads/_backup-file-list.txt` inside
  - **Why 409 files against 417 links:** the zip holds each file once, and a few file links point at the same file.
  - **The History line:** not on the open page at first (the History loads with the page; the server writes the row only after the browser has the whole zip).
    - Checked read-only: the row is there ("files", `samtek-uploads-2026-12-03.zip`, 409 files, 232 MB, Admin User, 18:02).
    - A page refresh shows it as "Uploaded files downloaded". Left as is.
  - Yesterday's Restore line still reads `upload-1796….json.gz`: it was written before the 2 Dec fix that shows the uploaded file's own name.
- **Step 8: PASSED.** test-1's Company Admin on `/admin/settings`: "Access Denied … Required role: Super Admin".

**Feature 40 browser test: DONE 3 Dec 2026** (all 8 steps). Nightly is OFF on dev.
