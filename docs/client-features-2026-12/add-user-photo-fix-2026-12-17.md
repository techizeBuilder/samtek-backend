# Fix: Add User didn't keep the photo of someone with a login (17 Dec 2026)
- **Found while building feature 71; fixed on the user's word.**
- **The bug:** on Add User, HR picks a photo and the page sends it with the form. `createUser` (`controllers/userController.js`) never stored it, so the person was saved with no photo.
  - The no-login path (`createManpower`) and the profile's own photo upload did store it.
- **The fix:** `createUser` keeps the uploaded photo's file name in `profilePicture`, the same way as those two.
  - A refused Add User removes the photo file, like the documents (feature 71).
  - The photo stays optional.
- **Tested:** `profilepic` 5:
  - the photo is on the record and on disk;
  - no photo picked: none saved;
  - a refused add leaves no file.
  - f71-details 51 still passes.

## Second fix: the pages show the photos (the user's word, same day)
- **The bug:**
  - the pages put the server address straight in front of the stored file name (`http://host:5000` + `profile-….jpg`), which isn't a valid address, so **no stored photo could show**;
  - photos are served at `/uploads/profiles/<name>`. `/api/profile` already returned that path; login and the user routes return the bare name.
- **The fix:** one helper, `photoUrl` in `client/src/lib/mediaUrl.js`:
  - a bare name → `<server>/uploads/profiles/<name>`;
  - a stored path or a full link: as it is.
- **Used everywhere a photo is shown:** NavBar, SimpleHeader, `pages/Profile.jsx`, HR's Profile, Personal Information, the Employee list (2 places), the HRMS dashboard, Performance Metrics, the CRM header.
- **Tested:**
  - the real helper, bundled: bare name, `/uploads/profiles/…` and a full link give the right address; empty gives none;
  - on dev, `/uploads/profiles/<name>` answers 200;
  - esbuild on each file, and the full build is OK.
- **Backups:** `kit/pre123fe/`.

## Also (the user's word): Employee ID for production's Company Admin
- **Saket Kumar Maurya** was created at company setup (16 Oct), which assigns no Employee ID.
- **Given EMP-SAM-0016** on production, from Add User's own generator (dry run first; a second run says it's there).
- **Undo:** `db.users.updateOne({_id: ObjectId('6ad1afb2fdfd5bf04bc5a983')}, {$unset: {employeeId: ''}})`.
- **Then the gap itself (the user's word):** company setup (`createCompany`, `controllers/companyController.js`) now gives the Company Admin it makes an Employee ID, from the same generator.
  - If generating fails, the admin is still made, as before.
  - **Tested:** `companyadminid` 3:
    - the first company's admin gets EMP-ZQX-0001;
    - a second company with the same letters gets 0002;
    - nothing is left behind.
- **Not changed:** the old Unit Head screens (`unitHeadController.js`, `unitHeadUserController.js`) also make users without an Employee ID.
