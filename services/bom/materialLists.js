// Feature 78 (18 Dec 2026): the BOM material lists' rule, in one place.
// docs/client-features-2026-12/78-bom-material-lists-logic.md (decisions A–E).
//   listsOf(companyId)        — the company's lists by order; the first time, the two starting lists (so nothing changes
//                               until R&D edits them): Assembly Materials = every Item Type without "tool", Consumables
//                               = those with it, both for both BOMs.
//   listOfLine(line, lists)   — a line's list; a line from before this build (no materialList) by its materialKind.
//   itemFits(item, list)      — the item's Item Type is ticked on the list (case and spaces ignored).
//   pickListForLine(...)      — the add / edit check: the list on, for this BOM, the item's type ticked.
//   groupLinesByList(lines, lists) — [[name, lines]] in list order (production's material list sections).
//   saveLists(...)            — R&D's whole set, checked.
import mongoose from 'mongoose';
import BOMMaterialList from '../../models/BOMMaterialList.js';
import InventoryMasterOption from '../../models/InventoryMasterOption.js';
import { Item } from '../../models/Inventory.js';
import ChildPartBOM from '../../models/ChildPartBOM.js';
import MachineBOM from '../../models/MachineBOM.js';

export const MAX_LISTS = 12;
export const MAX_NAME = 40;
export const RESERVED = ['child part', 'child parts', 'sub child part', 'sub child parts', 'sheet metal', 'length fabrication'];
const oid = (v) => new mongoose.Types.ObjectId(String(v));
export const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const isTool = (t) => /tool/i.test(String(t || ''));

export class ListError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }

/** The company's Item Types: its Inventory settings list, plus any type its materials carry. → [{ name, count }] */
export async function itemTypesOf(companyId) {
  const C = oid(companyId);
  const [opts, counts] = await Promise.all([
    InventoryMasterOption.find({ companyId: C, field: 'ItemType' }).select('value').lean(),
    Item.aggregate([
      { $match: { companyId: C, productKind: { $in: [null, ''] }, itemType: { $nin: [null, ''] } } },
      { $group: { _id: '$itemType', n: { $sum: 1 } } },
    ]),
  ]);
  const out = new Map();
  for (const o of opts) if (o.value?.trim()) out.set(norm(o.value), { name: o.value.trim(), count: 0 });
  for (const c of counts) {
    const k = norm(c._id);
    if (!k) continue;
    if (out.has(k)) out.get(k).count += c.n; else out.set(k, { name: String(c._id).trim(), count: c.n });
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** The company's lists by order (made the first time). Lean documents. */
export async function listsOf(companyId) {
  const C = oid(companyId);
  let lists = await BOMMaterialList.find({ company: C }).sort({ order: 1, _id: 1 }).lean();
  if (lists.length) return lists;
  const types = (await itemTypesOf(C)).map((t) => t.name);
  const seeds = [
    { seedKey: 'assembly', name: 'Assembly Materials', order: 0, itemTypes: types.filter((t) => !isTool(t)) },
    { seedKey: 'consumables', name: 'Consumables', order: 1, itemTypes: types.filter(isTool) },
  ];
  for (const s of seeds) {
    // Upsert by seedKey: two first opens at once make one pair.
    await BOMMaterialList.updateOne({ company: C, seedKey: s.seedKey }, { $setOnInsert: { company: C, ...s, forChildPart: true, forMachine: true, active: true } }, { upsert: true })
      .catch((e) => { if (e?.code !== 11000) throw e; });
  }
  return BOMMaterialList.find({ company: C }).sort({ order: 1, _id: 1 }).lean();
}

/** A line's list. Old lines (no materialList): materialKind tool → the consumables seed list, else the assembly one. */
export function listOfLine(line, lists) {
  if (line?.materialList) {
    const hit = lists.find((l) => String(l._id) === String(line.materialList));
    if (hit) return hit;
  }
  return lists.find((l) => l.seedKey === (line?.materialKind === 'tool' ? 'consumables' : 'assembly')) || null;
}

export const itemFits = (item, list) => !!list && (list.itemTypes || []).some((t) => norm(t) === norm(item?.itemType));
export const forLevel = (list, level) => !!list && (level === 'machine' ? list.forMachine : list.forChildPart);
/** materialKind kept for the cost split and older readers: the consumables seed list → tool, else raw. */
export const kindOf = (list) => (list?.seedKey === 'consumables' ? 'tool' : 'raw');

/**
 * The list a new line goes in. listId sent → that list (on, for this BOM, the item's type ticked); none sent (an older
 * caller) → the list for this BOM that has the item's type. → { list } or throws ListError (400).
 */
export async function pickListForLine(companyId, listId, item, level) {
  const lists = await listsOf(companyId);
  const where = level === 'machine' ? 'the Machine BOM' : 'the Child Part BOM';
  let list;
  if (listId) {
    list = lists.find((l) => String(l._id) === String(listId));
    if (!list) throw new ListError('That material list isn\'t one of your company\'s: reload the page.');
    if (!list.active) throw new ListError(`The list "${list.name}" is switched off: nothing new can be added to it.`);
    if (!forLevel(list, level)) throw new ListError(`The list "${list.name}" isn't used in ${where}.`);
    if (!itemFits(item, list)) throw new ListError(`"${item.name || item.code}" (Item Type ${item.itemType || 'none'}) isn't in the list "${list.name}".`);
  } else {
    list = lists.find((l) => l.active && forLevel(l, level) && itemFits(item, l));
    if (!list) throw new ListError(`"${item.name || item.code}" (Item Type ${item.itemType || 'none'}) isn't in any material list of ${where}: tick its Item Type in Material Lists.`);
  }
  return { list };
}

/** [[name, lines]] in list order, for lines that are in a list (production's material list). Empty lists left out. */
export function groupLinesByList(lines, lists) {
  const by = new Map();
  for (const m of lines || []) {
    const l = listOfLine(m, lists);
    const key = l ? String(l._id) : `name:${m.materialListName || 'Materials'}`;
    if (!by.has(key)) by.set(key, { name: l?.name || m.materialListName || 'Materials', order: l ? l.order : 999, lines: [] });
    by.get(key).lines.push(m);
  }
  return [...by.values()].sort((a, b) => a.order - b.order).map((g) => [g.name, g.lines]);
}

/**
 * Production's material list section order: the fixed first section (Child Part / Sub Child Part), then the material
 * list sections in the order their rows were made (= the list order), then Sheet Metal and Length Fabrication.
 */
export function sectionOrder(rows, first) {
  const LAST = ['Sheet Metal', 'Length Fabrication'];
  const middle = [...new Set((rows || []).map((r) => r.category))].filter((n) => n && n !== first && !LAST.includes(n));
  return [first, ...middle, ...LAST];
}

/** Lines per list over the company's Child Part and Machine BOMs (old lines counted to the seed lists). → { listId: n } */
export async function linesPerList(companyId, lists) {
  const C = oid(companyId);
  const pipe = [
    { $match: { company: C } },
    { $unwind: '$materials' },
    { $group: { _id: { list: '$materials.materialList', kind: '$materials.materialKind' }, n: { $sum: 1 } } },
  ];
  const [a, b] = await Promise.all([ChildPartBOM.aggregate(pipe), MachineBOM.aggregate(pipe)]);
  const out = {};
  for (const r of [...a, ...b]) {
    const l = listOfLine({ materialList: r._id.list, materialKind: r._id.kind }, lists);
    if (l) out[String(l._id)] = (out[String(l._id)] || 0) + r.n;
  }
  return out;
}

/**
 * R&D's whole set, in the order sent: [{ _id?, name, itemTypes, forChildPart, forMachine, active }].
 * Refused: an empty / long / repeated / reserved name; an Item Type in two lists; a used list left out; > 12 lists.
 */
export async function saveLists(companyId, rows, userId) {
  if (!Array.isArray(rows)) throw new ListError('Send the lists as a list.');
  if (!rows.length) throw new ListError('Keep at least one material list.');
  if (rows.length > MAX_LISTS) throw new ListError(`At most ${MAX_LISTS} material lists.`);
  const C = oid(companyId);
  const current = await listsOf(C);
  const byId = new Map(current.map((l) => [String(l._id), l]));
  const names = new Set(), typeOwner = new Map();
  const clean = rows.map((r, i) => {
    const name = String(r?.name ?? '').replace(/\s+/g, ' ').trim();
    if (!name) throw new ListError(`List ${i + 1} needs a name.`);
    if (name.length > MAX_NAME) throw new ListError(`"${name}" is longer than ${MAX_NAME} characters.`);
    if (RESERVED.includes(norm(name))) throw new ListError(`"${name}" is already a fixed section of the BOM: choose another name.`);
    if (names.has(norm(name))) throw new ListError(`Two lists are named "${name}".`);
    names.add(norm(name));
    const id = r?._id && byId.has(String(r._id)) ? String(r._id) : null;
    const itemTypes = [];
    for (const t of Array.isArray(r?.itemTypes) ? r.itemTypes : []) {
      const v = String(t ?? '').replace(/\s+/g, ' ').trim();
      if (!v || itemTypes.some((x) => norm(x) === norm(v))) continue;
      if (typeOwner.has(norm(v))) throw new ListError(`The Item Type "${v}" is in both "${typeOwner.get(norm(v))}" and "${name}": one list per Item Type.`);
      typeOwner.set(norm(v), name);
      itemTypes.push(v);
    }
    return { id, name, itemTypes, forChildPart: r?.forChildPart !== false, forMachine: r?.forMachine !== false, active: r?.active !== false, order: i };
  });
  const kept = new Set(clean.filter((c) => c.id).map((c) => c.id));
  const used = await linesPerList(C, current);
  for (const l of current) {
    if (!kept.has(String(l._id)) && used[String(l._id)]) {
      throw new ListError(`"${l.name}" is used by ${used[String(l._id)]} BOM line(s): switch it off instead of removing it.`);
    }
    if (!kept.has(String(l._id)) && l.seedKey) {
      throw new ListError(`"${l.name}" is one of the two starting lists (older BOM lines belong to it): switch it off instead of removing it.`);
    }
  }
  // Write: updates, new ones, then the removed (unused) ones.
  for (const c of clean) {
    const set = { name: c.name, itemTypes: c.itemTypes, forChildPart: c.forChildPart, forMachine: c.forMachine, active: c.active, order: c.order, updatedBy: userId || null };
    if (c.id) await BOMMaterialList.updateOne({ _id: oid(c.id), company: C }, { $set: set });
    else await BOMMaterialList.create({ company: C, ...set });
  }
  const gone = current.filter((l) => !kept.has(String(l._id))).map((l) => l._id);
  if (gone.length) await BOMMaterialList.deleteMany({ _id: { $in: gone }, company: C });
  return listsOf(C);
}
