// Feature 68 slice 2 (16 Dec 2026): a machine's variant by its code, for the records that copy a product's name
// (production orders, packing jobs, dispatch orders, QC jobs, labels): they keep the variant beside the name, so screens
// can show two rows (name, variant under it). docs/client-features-2026-12/68-product-variant-slice2-plan.md
// Looked up by the code, never taken from a page. A part / material / motor has no variant → ''.
import mongoose from 'mongoose';
import { Item } from '../models/Inventory.js';

const scope = (companyId) => {
  const c = String(companyId?._id || companyId || '');
  return mongoose.isValidObjectId(c) ? { $or: [{ companyId: new mongoose.Types.ObjectId(c) }, { store: c }] } : {};
};

/** The machine's variant for one code ('' when none). */
export async function variantByCode(companyId, code) {
  const c = String(code ?? '').trim();
  if (!c) return '';
  const it = await Item.findOne({ code: c, productKind: 'Machine', ...scope(companyId) }).select('machineDetails.variant').lean();
  return String(it?.machineDetails?.variant || '').replace(/\s+/g, ' ').trim();
}

/** code → variant for many codes, one query. */
export async function variantsByCodes(companyId, codes = []) {
  const list = [...new Set(codes.map((c) => String(c ?? '').trim()).filter(Boolean))];
  if (!list.length) return new Map();
  const items = await Item.find({ code: { $in: list }, productKind: 'Machine', ...scope(companyId) }).select('code machineDetails.variant').lean();
  return new Map(items.map((i) => [i.code, String(i.machineDetails?.variant || '').replace(/\s+/g, ' ').trim()]));
}
