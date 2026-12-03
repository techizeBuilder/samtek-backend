// Feature 40 (2 Dec 2026), decision B: "Download uploaded files" = a .zip of the uploads folder.
// The zip holds ONE top folder, uploads/, with the same sub-folders inside, so unzipping it in the server folder
// (next to index.js) puts every file back at the exact path the records point to. It also carries
// uploads/_backup-file-list.txt (each file's path and size) and HOW-TO-PUT-BACK.txt.
//
// Plain Node, no package: "stored" entries (photos, PDFs and videos are already compressed). A first pass reads
// each file's CRC-32 so every header carries its sizes, and the download has a Content-Length.
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const MAX_ENTRIES = 65535;          // no ZIP64
const MAX_BYTES = 0xffffffff;       // 4 GB

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crcUpdate(crc, buf) {
  if (zlib.crc32) return zlib.crc32(buf, crc);
  let c = (crc ^ 0xffffffff) >>> 0;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
async function fileCrc(full) {
  let crc = 0;
  for await (const chunk of fs.createReadStream(full)) crc = crcUpdate(crc, chunk);
  return crc >>> 0;
}

function dosTime(d) {
  const year = Math.max(1980, d.getFullYear());
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

function walk(root, rel = '') {
  const out = [];
  for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...walk(root, r));
    else if (e.isFile()) out.push(r);
  }
  return out;
}

export const HOW_TO = [
  'Samtek ERP: uploaded files (photos, PDFs, videos, documents)',
  '',
  'How to put them back on the server:',
  '1. Stop the Samtek server (optional, but safest).',
  '2. Unzip this file IN THE SERVER FOLDER, the folder that holds index.js and the "uploads" folder.',
  '   The zip holds one folder, "uploads", with the same sub-folders inside, so every file lands at the',
  '   path its record points to (uploads/<folder>/<file>).',
  '3. If the unzip asks about files that already exist, choose "skip" (keep the ones on the server).',
  '4. Start the server, then Super Admin -> Settings -> Platform Backup -> Check files: it should say 0 missing.',
  '',
  'uploads/_backup-file-list.txt lists every file in this zip with its size.',
  '',
].join('\r\n');

/** The first pass: every file with its size and CRC, the two text files, and the zip's total size. */
export async function prepareUploadsZip(uploadsDir) {
  const files = fs.existsSync(uploadsDir) ? walk(uploadsDir).sort() : [];
  const entries = [];
  for (const rel of files) {
    const full = path.join(uploadsDir, rel);
    const st = fs.statSync(full);
    entries.push({ name: `uploads/${rel}`, full, size: st.size, mtime: st.mtime, crc: await fileCrc(full) });
  }
  const list = Buffer.from(['path\tbytes', ...entries.map((e) => `${e.name}\t${e.size}`), ''].join('\r\n'));
  const how = Buffer.from(HOW_TO);
  const now = new Date();
  entries.push({ name: 'uploads/_backup-file-list.txt', data: list, size: list.length, mtime: now, crc: crcUpdate(0, list) >>> 0 });
  entries.push({ name: 'HOW-TO-PUT-BACK.txt', data: how, size: how.length, mtime: now, crc: crcUpdate(0, how) >>> 0 });

  let total = 22;
  for (const e of entries) {
    e.nameBuf = Buffer.from(e.name, 'utf8');
    total += 30 + e.nameBuf.length + e.size + 46 + e.nameBuf.length;
  }
  if (entries.length > MAX_ENTRIES || total > MAX_BYTES) {
    throw Object.assign(new Error('The uploads folder is too big for one zip (over 65,535 files or 4 GB). Copy the folder from the server instead.'), { status: 413 });
  }
  return { entries, total, fileCount: files.length, bytes: entries.reduce((s, e) => s + (e.full ? e.size : 0), 0) };
}

/** The second pass: writes the zip to `out` (a response or a file stream). */
export async function writeUploadsZip(prepared, out) {
  const put = (buf) => new Promise((resolve, reject) => {
    if (out.destroyed) return reject(new Error('The download was cancelled.'));
    if (out.write(buf)) resolve(); else out.once('drain', resolve);
  });
  let offset = 0;
  const central = [];
  for (const e of prepared.entries) {
    const { time, date } = dosTime(e.mtime);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(10, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(0, 8);
    h.writeUInt16LE(time, 10); h.writeUInt16LE(date, 12); h.writeUInt32LE(e.crc, 14);
    h.writeUInt32LE(e.size, 18); h.writeUInt32LE(e.size, 22); h.writeUInt16LE(e.nameBuf.length, 26); h.writeUInt16LE(0, 28);
    await put(h); await put(e.nameBuf);
    if (e.data) await put(e.data);
    else if (e.size > 0) {
      // Exactly the size measured in the first pass, so the headers stay true even if the file grew since.
      let left = e.size;
      for await (const chunk of fs.createReadStream(e.full, { start: 0, end: e.size - 1 })) { await put(chunk); left -= chunk.length; }
      if (left > 0) throw new Error(`${e.name} got shorter while the zip was being made.`);
    }
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(10, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(0, 10);
    c.writeUInt16LE(time, 12); c.writeUInt16LE(date, 14); c.writeUInt32LE(e.crc, 16); c.writeUInt32LE(e.size, 20); c.writeUInt32LE(e.size, 24);
    c.writeUInt16LE(e.nameBuf.length, 28); c.writeUInt16LE(0, 30); c.writeUInt16LE(0, 32); c.writeUInt16LE(0, 34); c.writeUInt16LE(0, 36);
    c.writeUInt32LE(0, 38); c.writeUInt32LE(offset, 42);
    central.push(c, e.nameBuf);
    offset += 30 + e.nameBuf.length + e.size;
  }
  const cdStart = offset;
  let cdSize = 0;
  for (const b of central) { await put(b); cdSize += b.length; }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(0, 4); end.writeUInt16LE(0, 6);
  end.writeUInt16LE(prepared.entries.length, 8); end.writeUInt16LE(prepared.entries.length, 10);
  end.writeUInt32LE(cdSize, 12); end.writeUInt32LE(cdStart, 16); end.writeUInt16LE(0, 20);
  await put(end);
  return { files: prepared.fileCount, bytes: cdStart + cdSize + 22 };
}
