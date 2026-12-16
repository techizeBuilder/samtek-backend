/** @format */

import { Item } from '../models/Inventory.js';
import { reapplyItemPricingFormula } from '../services/itemPricingService.js';
import { TYPES, MAX_MONTHS, validMonths, warrantyOf } from '../services/warranty/productWarranty.js';

const PRICING_FIELDS = 'code name machineDetails.variant category subCategory unit costSource stdCost purchaseCost mrp salePrice profitPercent discountPercent billAmountPercent warranty';

// Same pool as the "Product / Service Required" dropdown in Add Lead (step 2)
// — see salesController.js's getSalespersonItems, which forces type:'Product'
// regardless of any query param. Kept in sync here since that's the definitive
// "items this company sells" list elsewhere in the app.
const sellableItemFilter = () => ({ type: 'Product' });

const canManagePricing = (user) => {
  const role = (user?.role || '').trim();
  return ['Superadmin', 'Super Admin', 'HR-Admin', 'Company Admin', 'Unit Head'].includes(role);
};

/**
 * List items this company actually sells — the same Item.type:'Product' pool
 * shown in Add Lead's "Product / Service Required" dropdown — with their
 * per-item Pricing Value fields.
 */
export const getPricingItems = async (req, res) => {
  try {
    const companyId = req.user.companyId;
    if (!companyId) return res.status(400).json({ success: false, message: 'Company not assigned' });

    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    // Scoped by 'store' (not 'companyId') to match getSalespersonItems exactly —
    // some items only ever had 'store' set (companyId missing on them), so
    // filtering by companyId silently dropped them from this list.
    const query = { store: companyId, ...sellableItemFilter() };
    const search = (req.query.search || '').trim();
    if (search) {
      query.$or = [
        { code: { $regex: search, $options: 'i' } },
        { name: { $regex: search, $options: 'i' } },
      ];
    }

    const [items, total] = await Promise.all([
      Item.find(query).select(PRICING_FIELDS).sort({ code: 1 }).skip(skip).limit(limit).lean(),
      Item.countDocuments(query),
    ]);

    res.json({
      success: true,
      items,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Set/update one item's Profit%/Discount% and recompute its MRP/Sale Price
 * from whatever real cost is already known (no-op if cost isn't resolved yet).
 */
export const updatePricingItem = async (req, res) => {
  try {
    if (!canManagePricing(req.user)) {
      return res.status(403).json({ success: false, message: 'Access denied. Insufficient permissions.' });
    }

    const { id } = req.params;
    const { profitPercent, discountPercent, billAmountPercent } = req.body;

    const item = await Item.findOne({ _id: id, store: req.user.companyId, ...sellableItemFilter() });
    if (!item) return res.status(404).json({ success: false, message: 'Item not found' });

    const toPercent = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
    if (profitPercent !== undefined) item.profitPercent = toPercent(profitPercent);
    if (discountPercent !== undefined) item.discountPercent = toPercent(discountPercent);
    if (billAmountPercent !== undefined) {
      const pct = toPercent(billAmountPercent);
      item.billAmountPercent = pct === null ? 10 : pct;
    }
    await item.save();

    await reapplyItemPricingFormula(item._id);

    const fresh = await Item.findById(item._id).select(PRICING_FIELDS).lean();
    res.json({ success: true, item: fresh });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Feature 43 (2 Dec 2026): the Company Admin sets a product's customer warranty (decision A, B: only the Company
 * Admin edits it; the price fields keep their own wider rule above). docs/client-features-2026-12/43-product-warranty-logic.md
 * Body: { months: 0–120 (0 = no warranty), type: Comprehensive | Parts Only | Labor Only, terms?: text }
 */
const canSetWarranty = (user) => ['Company Admin', 'Super Admin', 'Superadmin'].includes((user?.role || '').trim());
export const updateItemWarranty = async (req, res) => {
  try {
    if (!canSetWarranty(req.user)) {
      return res.status(403).json({ success: false, message: "Only the Company Admin sets a product's warranty." });
    }
    const months = req.body?.months === '' || req.body?.months == null ? NaN : Number(req.body.months);
    if (!validMonths(months)) return res.status(400).json({ success: false, message: `Warranty must be a whole number of months from 0 to ${MAX_MONTHS} (0 = no warranty).` });
    const type = req.body?.type || 'Comprehensive';
    if (!TYPES.includes(type)) return res.status(400).json({ success: false, message: 'Choose Comprehensive, Parts only or Labour only.' });
    const terms = String(req.body?.terms ?? '').trim();
    if (terms.length > 500) return res.status(400).json({ success: false, message: 'Keep the terms under 500 characters.' });

    const item = await Item.findOne({ _id: req.params.id, store: req.user.companyId, ...sellableItemFilter() });
    if (!item) return res.status(404).json({ success: false, message: 'Item not found' });
    await Item.updateOne({ _id: item._id }, { $set: {
      'warranty.period': months, 'warranty.type': type, 'warranty.terms': terms,
      'warranty.setAt': new Date(), 'warranty.setBy': req.user._id,
    } });
    const fresh = await Item.findById(item._id).select(PRICING_FIELDS).lean();
    res.json({ success: true, item: fresh, warranty: warrantyOf(fresh) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
