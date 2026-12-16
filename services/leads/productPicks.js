// Feature 68 slice 1 (16 Dec 2026): what a lead's product picker picked, by id (decision B).
// docs/client-features-2026-12/68-product-variant-slice1-plan.md
// The lead keeps productPicks [{ kind: 'Product' | 'Plant', id, label }] next to its productRequired text. The page sends
// them; they are rebuilt here from the database: the id must be this company's product (not a motor) or plant, the
// label comes from utils/productLabel.js. Discontinued / not released is not refused here (an old lead's pick can be
// saved again); the picker itself offers only sellable ones.
import mongoose from 'mongoose';
import { Item } from '../../models/Inventory.js';
import RDPlant from '../../models/RDPlant.js';
import { productLabel, plantLabel } from '../../utils/productLabel.js';

export const MAX_PICKS = 30;
export const PICK_KINDS = ['Product', 'Plant'];
export class PicksError extends Error { constructor(message) { super(message); this.status = 400; } }
const isId = (v) => /^[0-9a-f]{24}$/i.test(String(v ?? ''));

/** The page's picks → the stored picks (checked, labels from the database). Throws PicksError (400). */
export async function cleanProductPicks(companyId, raw) {
  if (raw === null) return [];
  if (!Array.isArray(raw)) throw new PicksError('The products picked could not be read: pick them again.');
  if (raw.length > MAX_PICKS) throw new PicksError(`At most ${MAX_PICKS} products / plants on one lead.`);
  const seen = new Set(), want = [];
  for (const p of raw) {
    const kind = p?.kind, id = String(p?.id ?? '');
    if (!PICK_KINDS.includes(kind) || !isId(id)) throw new PicksError('A product picked could not be read: pick it again.');
    if (!seen.has(`${kind}:${id}`)) { seen.add(`${kind}:${id}`); want.push({ kind, id }); }
  }
  if (!want.length) return [];
  const C = String(companyId);
  const pIds = want.filter((w) => w.kind === 'Product').map((w) => w.id), plIds = want.filter((w) => w.kind === 'Plant').map((w) => w.id);
  const [items, plants] = await Promise.all([
    pIds.length ? Item.find({ _id: { $in: pIds }, $or: [{ store: C }, { companyId: new mongoose.Types.ObjectId(C) }], productKind: { $ne: 'Motor' } }).select('name machineDetails.variant').lean() : [],
    plIds.length ? RDPlant.find({ _id: { $in: plIds }, company: new mongoose.Types.ObjectId(C) }).select('name productionRate').lean() : [],
  ]);
  const itemOf = new Map(items.map((i) => [String(i._id), i])), plantOf = new Map(plants.map((p) => [String(p._id), p]));
  return want.map((w) => {
    const doc = w.kind === 'Product' ? itemOf.get(w.id) : plantOf.get(w.id);
    if (!doc) throw new PicksError('A product or plant picked is not one of your company\'s: pick it again.');
    return { kind: w.kind, id: new mongoose.Types.ObjectId(w.id), label: w.kind === 'Product' ? productLabel(doc) : plantLabel(doc) };
  });
}
