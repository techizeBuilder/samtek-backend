// Feature 40 (2 Dec 2026): the Platform Backup file. docs/client-features-2026-12/40-platform-backup-logic.md
//
// One gzip file of lines, in MongoDB's exact format (canonical Extended JSON), so record ids, dates and money
// amounts come back exactly as they were (plain JSON would turn them into text and break every link):
//   line 1   {type:'samtek-backup', version, database, createdAt, createdBy, kind, collections:{name:{count, options, indexes}}}
//   then     {c:<collection>, d:<record>}   one line per record, collection after collection
//   last     {type:'end', total, perCollection}
// A file without the last line, or whose totals don't match, is cut off and is refused on restore.
import fs from 'fs';
import zlib from 'zlib';
import readline from 'readline';
import mongoose from 'mongoose';

export const { EJSON } = mongoose.mongo.BSON;
export const FORMAT = 'samtek-backup';
export const VERSION = 1;
export const SIDE_PREFIX = '__restore__';

const fail = (status, message) => Object.assign(new Error(message), { status });

/** The collections a backup holds: real collections only (no views, no system.*, no restore side copies). */
export async function backupCollections(db) {
  const all = await db.listCollections({}, { nameOnly: false }).toArray();
  return all
    .filter((c) => c.type !== 'view' && !c.name.startsWith('system.') && !c.name.startsWith(SIDE_PREFIX))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Writes the whole database to `file` (via `file.part`, renamed when finished). Returns the totals. */
export async function writeBackup(db, file, meta = {}) {
  const cols = await backupCollections(db);
  const collections = {};
  for (const c of cols) {
    const coll = db.collection(c.name);
    const { idIndex, ...options } = c.options || {};
    collections[c.name] = {
      count: await coll.estimatedDocumentCount(),
      options,
      indexes: (await coll.indexes()).filter((ix) => ix.name !== '_id_').map(({ v, ns, ...ix }) => ix),
    };
  }
  const header = {
    type: FORMAT, version: VERSION, database: db.databaseName, createdAt: new Date().toISOString(),
    createdBy: meta.createdBy || null, kind: meta.kind || 'manual', collections,
  };

  const part = `${file}.part`;
  const gz = zlib.createGzip({ level: 6 });
  const out = fs.createWriteStream(part);
  const finished = new Promise((resolve, reject) => { out.on('finish', resolve); out.on('error', reject); gz.on('error', reject); });
  gz.pipe(out);
  const write = async (obj) => {
    // Records in the exact (canonical) form; the first and last lines as plain numbers and text.
    if (!gz.write(`${EJSON.stringify(obj, { relaxed: !obj.c })}\n`)) await new Promise((r) => gz.once('drain', r));
  };

  const perCollection = {};
  let total = 0;
  try {
    await write(header);
    for (const c of cols) {
      let n = 0;
      // promoteValues:false keeps int / long / double as their own types, so a restore brings back the same types.
      for await (const d of db.collection(c.name).find({}, { promoteValues: false })) { await write({ c: c.name, d }); n++; }
      perCollection[c.name] = n;
      total += n;
    }
    await write({ type: 'end', total, perCollection });
    gz.end();
    await finished;
    fs.renameSync(part, file);
  } catch (err) {
    gz.destroy(); out.destroy();
    fs.rm(part, { force: true }, () => {});
    throw err;
  }
  return { header, total, perCollection, size: fs.statSync(file).size };
}

/** Only the first line (cheap): for the list of backups. null when it isn't a Samtek backup. */
export async function readHeader(file) {
  const input = fs.createReadStream(file);
  const rl = readline.createInterface({ input: input.pipe(zlib.createGunzip()), crlfDelay: Infinity });
  try {
    for await (const line of rl) {
      const h = EJSON.parse(line, { relaxed: true });
      return h?.type === FORMAT ? h : null;
    }
    return null;
  } catch {
    return null;
  } finally {
    rl.close(); input.destroy();
  }
}

/**
 * Reads the whole file and checks it. `onRecord(collection, doc)` (optional, awaited) gets every record.
 * Returns {header, counts, total, end}. Throws (status 400) for anything that isn't a complete Samtek backup.
 */
export async function readBackup(file, onRecord) {
  const input = fs.createReadStream(file);
  const gunzip = zlib.createGunzip();
  let gzError = null;
  gunzip.on('error', (e) => { gzError = e; });
  const rl = readline.createInterface({ input: input.pipe(gunzip), crlfDelay: Infinity });
  let header = null, end = null, total = 0, lineNo = 0;
  const counts = {};
  try {
    for await (const line of rl) {
      lineNo++;
      if (!line) continue;
      let obj;
      try { obj = EJSON.parse(line, { relaxed: !line.startsWith('{"c":') }); } catch { throw fail(400, `The backup file is damaged (line ${lineNo} can't be read).`); }
      if (lineNo === 1) {
        if (obj?.type !== FORMAT) throw fail(400, 'This is not a Samtek backup file.');
        if (obj.version !== VERSION) throw fail(400, `This backup was made by a different version of the backup (${obj.version}).`);
        header = obj;
        continue;
      }
      if (end) throw fail(400, 'The backup file is damaged (records after its last line).');
      if (obj?.type === 'end') { end = obj; continue; }
      if (typeof obj?.c !== 'string' || !obj.d || !header.collections[obj.c]) throw fail(400, `The backup file is damaged (line ${lineNo}).`);
      counts[obj.c] = (counts[obj.c] || 0) + 1;
      total++;
      if (onRecord) {
        try { await onRecord(obj.c, obj.d, line.length); } catch (e) { throw Object.assign(e, { fromRecord: true }); }
      }
    }
  } catch (err) {
    // Our own refusals and the caller's errors (e.g. the database refusing an insert) go out as they are.
    if (err.status || err.fromRecord) throw err;
    throw fail(400, 'The backup file is cut off or damaged (it can\'t be unpacked to the end).');
  } finally {
    rl.close(); input.destroy();
  }
  if (gzError) throw fail(400, 'The backup file is cut off or damaged (it can\'t be unpacked to the end).');
  if (!header) throw fail(400, 'This is not a Samtek backup file.');
  if (!end) throw fail(400, 'The backup file is cut off: its last line is missing, so it isn\'t complete.');
  if (end.total !== total) throw fail(400, `The backup file is incomplete: it says ${end.total} records, but holds ${total}.`);
  for (const name of Object.keys(header.collections)) {
    if ((end.perCollection?.[name] || 0) !== (counts[name] || 0)) throw fail(400, `The backup file is incomplete: "${name}" should have ${end.perCollection?.[name] || 0} records, it has ${counts[name] || 0}.`);
  }
  return { header, counts, total, end };
}
