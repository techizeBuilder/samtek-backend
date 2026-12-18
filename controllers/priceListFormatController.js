// Feature 73 (17 Dec 2026): the Price List quotation's Format panel (which product fields show), one per company.
// Read by anyone who can build a price list; changed by the Sales Head / Company Admin / Super Admin.
// docs/client-features-2026-12/73-quotation-price-list-motor-logic.md (decision F)
// Feature 75 (18 Dec 2026): every salesperson may also keep their own default (models/PriceListMyFormat.js); the GET
// gives the fields to start from = their own, else the company's. Changing one list without saving is client-only.
// docs/client-features-2026-12/75-price-list-format-for-everyone-logic.md
import PriceListFormat, { MACHINE_FIELDS, MOTOR_FIELDS, DEFAULT_MACHINE_FIELDS, DEFAULT_MOTOR_FIELDS } from '../models/PriceListFormat.js';
import PriceListMyFormat from '../models/PriceListMyFormat.js';

const EDITORS = ['Sales Head', 'Company Admin', 'Super Admin', 'Superadmin'];
const shape = (doc) => ({
  machineCatalog: MACHINE_FIELDS,
  motorCatalog: MOTOR_FIELDS,
  machineFields: doc?.machineFields || DEFAULT_MACHINE_FIELDS,
  motorFields: doc?.motorFields || DEFAULT_MOTOR_FIELDS,
});
const keep = (list, catalog) => (Array.isArray(list) ? [...new Set(list.map(String))].filter((k) => catalog.some((f) => f.key === k)) : null);

/** The person's view: the company format, their own (or null), and the fields to start from. */
async function layered(req, companyDoc) {
  const company = companyDoc !== undefined ? companyDoc : await PriceListFormat.findOne({ company: req.user.companyId }).lean();
  const mineDoc = await PriceListMyFormat.findOne({ user: req.user._id, company: req.user.companyId }).lean();
  const base = shape(company);
  const mine = mineDoc ? {
    machineFields: mineDoc.machineFields || base.machineFields,
    motorFields: mineDoc.motorFields || base.motorFields,
    savedAt: mineDoc.updatedAt,
  } : null;
  return {
    ...base,
    machineFields: mine ? mine.machineFields : base.machineFields,
    motorFields: mine ? mine.motorFields : base.motorFields,
    company: { machineFields: base.machineFields, motorFields: base.motorFields },
    mine,
    canEdit: EDITORS.includes(req.user.role),
  };
}

export const getPriceListFormat = async (req, res) => {
  try {
    res.json({ success: true, data: await layered(req) });
  } catch (err) {
    console.error('[price-list-format]', err.message);
    res.status(500).json({ success: false, message: 'Could not load the price list format.' });
  }
};

export const savePriceListFormat = async (req, res) => {
  try {
    if (!EDITORS.includes(req.user.role)) return res.status(403).json({ success: false, message: 'Only the Sales Head or the Company Admin can change the price list format.' });
    if (!req.user.companyId) return res.status(400).json({ success: false, message: 'No company on this login.' });
    const machineFields = keep(req.body?.machineFields, MACHINE_FIELDS);
    const motorFields = keep(req.body?.motorFields, MOTOR_FIELDS);
    if (!machineFields && !motorFields) return res.status(400).json({ success: false, message: 'Send machineFields and / or motorFields.' });
    const doc = await PriceListFormat.findOneAndUpdate(
      { company: req.user.companyId },
      { $set: { ...(machineFields ? { machineFields } : {}), ...(motorFields ? { motorFields } : {}), updatedBy: req.user._id } },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    ).lean();
    res.json({ success: true, message: 'Price list format saved.', data: await layered(req, doc) });
  } catch (err) {
    console.error('[price-list-format]', err.message);
    res.status(500).json({ success: false, message: 'Could not save the price list format.' });
  }
};

// Feature 75: "Save as my default" — anyone who can make a price list; only their own record.
export const saveMyPriceListFormat = async (req, res) => {
  try {
    if (!req.user.companyId) return res.status(400).json({ success: false, message: 'No company on this login.' });
    const machineFields = keep(req.body?.machineFields, MACHINE_FIELDS);
    const motorFields = keep(req.body?.motorFields, MOTOR_FIELDS);
    if (!machineFields && !motorFields) return res.status(400).json({ success: false, message: 'Send machineFields and / or motorFields.' });
    await PriceListMyFormat.findOneAndUpdate(
      { user: req.user._id },
      { $set: { company: req.user.companyId, ...(machineFields ? { machineFields } : {}), ...(motorFields ? { motorFields } : {}) } },
      { upsert: true, setDefaultsOnInsert: true },
    );
    res.json({ success: true, message: 'Saved as your default.', data: await layered(req) });
  } catch (err) {
    console.error('[price-list-format/mine]', err.message);
    res.status(500).json({ success: false, message: 'Could not save your price list format.' });
  }
};

// Feature 75: "Back to company format" — removes the person's own default.
export const clearMyPriceListFormat = async (req, res) => {
  try {
    await PriceListMyFormat.deleteOne({ user: req.user._id });
    res.json({ success: true, message: 'Back to the company format.', data: await layered(req) });
  } catch (err) {
    console.error('[price-list-format/mine]', err.message);
    res.status(500).json({ success: false, message: 'Could not remove your price list format.' });
  }
};
