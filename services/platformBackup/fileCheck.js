// Feature 40 (2 Dec 2026), decision B: "Check files". Reads every file link in the database and says how many
// files are on disk and which are missing. Records point at files in three spellings, all ending in
// uploads/<folder>/<file>: "/uploads/…", "uploads/…" and "http://host/uploads/…"; the part after "uploads/" is
// what matters. Long text (pictures saved inside records) is skipped.
//
// It reads the whole database on purpose, like a backup does; it only runs when the Super Admin presses the button.
import fs from 'fs';
import path from 'path';
import { backupCollections } from './backupFormat.js';

const MAX_LINK = 400;
const MAX_MISSING_LISTED = 500;

export function uploadsPathOf(value) {
  const s = value.replace(/\\/g, '/');
  const i = s.toLowerCase().lastIndexOf('uploads/');
  if (i < 0) return null;
  let rel = s.slice(i + 8).split(/[?#]/)[0];
  try { rel = decodeURIComponent(rel); } catch { /* keep as is */ }
  return rel || null;
}

export async function checkFiles({ db, uploadsDir, onPhase = () => {} }) {
  const byCollection = {};
  const missingList = [];
  let links = 0, onDisk = 0, missing = 0;
  const seen = new Map(); // a file checked once, however many records point at it
  const exists = (rel) => {
    if (!seen.has(rel)) {
      const full = path.resolve(uploadsDir, rel);
      seen.set(rel, full.startsWith(path.resolve(uploadsDir) + path.sep) && fs.existsSync(full));
    }
    return seen.get(rel);
  };
  const walk = (v, col, id) => {
    if (typeof v === 'string') {
      if (v.length > MAX_LINK || !/uploads[\\/]/i.test(v)) return;
      const rel = uploadsPathOf(v);
      if (!rel) return;
      links++;
      const b = (byCollection[col] ||= { links: 0, missing: 0 });
      b.links++;
      if (exists(rel)) onDisk++;
      else {
        missing++; b.missing++;
        if (missingList.length < MAX_MISSING_LISTED) missingList.push({ collection: col, id: String(id), file: `uploads/${rel}` });
      }
    } else if (Array.isArray(v)) v.forEach((x) => walk(x, col, id));
    else if (v && typeof v === 'object' && !v._bsontype && !(v instanceof Date)) for (const k of Object.keys(v)) walk(v[k], col, id);
  };
  const cols = await backupCollections(db);
  let i = 0;
  for (const c of cols) {
    onPhase(`reading ${++i} of ${cols.length}`);
    for await (const d of db.collection(c.name).find({})) walk(d, c.name, d._id);
  }
  return {
    links, onDisk, missing,
    filesChecked: seen.size,
    byCollection: Object.entries(byCollection).map(([name, v]) => ({ name, ...v })).sort((a, b) => b.missing - a.missing || a.name.localeCompare(b.name)),
    missingList,
    missingListCut: missing > missingList.length,
  };
}
