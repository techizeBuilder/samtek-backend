// Feature 68 slice 2 (decision E, 16 Dec 2026): which Master Inventory item a purchase is about.
// docs/client-features-2026-12/68-product-variant-slice2-plan.md
// The Purchase code built a list of conditions — the item's id, its code(s), its exact name — and took the FIRST item
// matching ANY of them (one $or query). So with two items of the same name (two variants of one product, or two materials
// named alike) the other one could come back even when the right id was given. Now the conditions are tried in order:
// the id, then the code(s), then the name; and a name that fits more than one item is refused instead of guessed.
import { Item } from '../../models/Inventory.js';

export class MasterItemError extends Error { constructor(message) { super(message); this.status = 400; } }

const nameText = (c) => String(c?.name?.$regex?.source ?? c?.name ?? '').replace(/^\^|\$$/g, '');

/** criteria: [{ _id }, { code }, { name: { $regex } }] in any order → the Item document, or null. Throws MasterItemError. */
export async function pickMasterItem(companyId, criteria = []) {
  const list = (criteria || []).filter(Boolean);
  for (const c of list.filter((x) => x._id)) {
    const it = await Item.findOne({ companyId, _id: c._id });
    if (it) return it;
  }
  for (const c of list.filter((x) => x.code)) {
    const it = await Item.findOne({ companyId, code: c.code });
    if (it) return it;
  }
  for (const c of list.filter((x) => x.name)) {
    const hits = await Item.find({ companyId, name: c.name }).limit(2);
    if (hits.length > 1) throw new MasterItemError(`More than one item is named "${nameText(c)}": pick it from the list (by its code).`);
    if (hits[0]) return hits[0];
  }
  return null;
}
