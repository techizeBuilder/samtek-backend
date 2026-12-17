// Feature 60 slice 3 (15 Dec 2026): the Material window's addresses. services/marketing/material.js does the work.
//   /api/leads/:id/material…  — the lead card (routes/leadRoutes.js: ownLeadParam + leadsView)
//   /api/sales/material…      — the Marketing Content page, no lead (routes/salesRoutes.js: the page's own permission)
import { MaterialError, materialFor, findProducts, sendMaterial, askMarketing, leadFor } from '../services/marketing/material.js';

const handle = (fn) => async (req, res) => {
  try { res.json({ success: true, ...(await fn(req)) }); } catch (err) {
    if (err instanceof MaterialError) return res.status(err.status).json({ success: false, message: err.message });
    console.error('[material]', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
const productOf = (req) => String(req.query.product || '').slice(0, 30);

export const leadMaterial = handle(async (req) => materialFor(req.user, { lead: await leadFor(req.user, req.params.id), productId: productOf(req) }));
export const leadMaterialSend = handle(async (req) => sendMaterial(req.user, { lead: await leadFor(req.user, req.params.id), body: req.body || {} }));
export const leadMaterialAsk = handle(async (req) => askMarketing(req.user, await leadFor(req.user, req.params.id), req.body || {}));
export const materialProducts = handle((req) => findProducts(req.user, req.query.q));
export const salesMaterial = handle((req) => materialFor(req.user, { productId: productOf(req) }));
export const salesMaterialSend = handle((req) => sendMaterial(req.user, { body: req.body || {} }));
