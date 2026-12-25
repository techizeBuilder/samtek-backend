# Uploaded file names kept as written (F24), 24 Dec 2026
Found in the marketing walkthrough (4.14). A task submitted with the file "AI Bot lead webhook – integration guide.pdf" showed as "AI Bot lead webhook **â��** integration guide.pdf".

## What was wrong, in plain words
- The upload library (multer) reads the **name** of an uploaded file as old Western text (latin1) unless told otherwise. Browsers send names as UTF-8.
- So any name with a dash "–", ₹, an accent or **Hindi letters** was saved garbled. The file itself was always fine; only its name was wrong wherever the ERP shows it.
- This affected every upload that keeps the original name, not only tasks:
  - task submissions;
  - lead documents;
  - HR policies;
  - R&D / Child Part files;
  - manual quotation evidence;
  - vendor documents;
  - conduct notes;
  - QC rejection photos;
  - step media;
  - the marketing library;
  - warranty claims;
  - email attachments.
- Lead import was the only place that already converted the name itself.

## What changed
- **`config/uploadNames.js` (new):** loaded first by `index.js`, before any route. It makes UTF-8 the default for every multer upload in the server (about 37 setups), including any added later. Names are now kept exactly as written.
- **`routes/leadImport.routes.js`:** its own conversion was removed. With names already right, converting again would garble them.
- If a future multer version changes how this works, the server logs a warning at start-up instead of failing silently.

## Names saved before the fix
- **Dev:** 1, today's test task T-0001. Corrected.
- **Production:** none. A read-only survey checked every file-name field in all 18,178 documents. **No production step is needed.**

## Tests
- **f24-names: 7 passed.**
  - Without the fix, a name with "–", Hindi letters and ₹ comes out garbled.
  - With it, the name comes out exactly as sent through single / array / fields / any uploads and disk storage, as the ERP uses them.
  - No upload setup in the server picks its own charset.
- **f65-lead-import: 57 passed.**

## Files
`config/uploadNames.js` (new), `index.js` (first import), `routes/leadImport.routes.js`. Backups: scratchpad `f24-bak/`.
