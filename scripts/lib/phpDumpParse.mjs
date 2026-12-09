// Feature 45 (5 Dec 2026): reads a phpMyAdmin .sql dump AS TEXT and returns the rows of chosen tables.
// Nothing in the dump is executed. Only the tables asked for are read; columns in `drop` are left out.
// MySQL quoting: '...' with \' \\ \n \r \t \0 and '' escapes; NULL; numbers.

function columnsOf(sql, table) {
  const m = sql.match(new RegExp('CREATE TABLE `' + table + '` \\(([\\s\\S]*?)\\n\\) ENGINE'));
  if (!m) return null;
  return m[1].split('\n').map((l) => l.trim()).filter((l) => l.startsWith('`')).map((l) => l.slice(1, l.indexOf('`', 1)));
}

function parseTuples(s, i) {
  const rows = [];
  const n = s.length;
  while (i < n) {
    while (i < n && /\s|,/.test(s[i])) i++;
    if (s[i] === ';') return { rows, end: i + 1 };
    if (s[i] !== '(') throw new Error(`Unexpected text in the dump at ${i}: ${s.slice(i, i + 40)}`);
    i++;
    const row = [];
    for (;;) {
      while (s[i] === ' ' || s[i] === '\n' || s[i] === '\r') i++;
      if (s[i] === "'") {
        i++;
        let v = '';
        for (;;) {
          const c = s[i];
          if (c === undefined) throw new Error('The dump ends inside a quoted value');
          if (c === '\\') { const e = s[i + 1]; v += e === 'n' ? '\n' : e === 'r' ? '\r' : e === 't' ? '\t' : e === '0' ? '\0' : e; i += 2; continue; }
          if (c === "'") { if (s[i + 1] === "'") { v += "'"; i += 2; continue; } i++; break; }
          v += c; i++;
        }
        row.push(v);
      } else {
        let j = i;
        while (s[j] !== ',' && s[j] !== ')') j++;
        const raw = s.slice(i, j).trim();
        row.push(raw === 'NULL' ? null : (/^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : raw));
        i = j;
      }
      while (s[i] === ' ') i++;
      if (s[i] === ',') { i++; continue; }
      if (s[i] === ')') { i++; break; }
      throw new Error(`Unexpected text in the dump at ${i}: ${s.slice(i, i + 40)}`);
    }
    rows.push(row);
  }
  return { rows, end: i };
}

/** { table: [row objects] } for each table asked for (missing table → []). */
export function parseDump(sql, tables, { drop = {} } = {}) {
  const out = {};
  for (const t of tables) {
    out[t] = [];
    if (!columnsOf(sql, t)) continue;
    const re = new RegExp('INSERT INTO `' + t + '` \\(([^)]*)\\) VALUES', 'g');
    let m;
    while ((m = re.exec(sql))) {
      const names = m[1].split(',').map((x) => x.trim().replace(/`/g, ''));
      const { rows, end } = parseTuples(sql, re.lastIndex);
      re.lastIndex = end;
      for (const r of rows) {
        const o = {};
        names.forEach((name, k) => { if (!(drop[t] || []).includes(name)) o[name] = r[k]; });
        out[t].push(o);
      }
    }
  }
  return out;
}
