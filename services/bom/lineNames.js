// BOM rename fix (21 Dec 2026): a BOM line keeps a copy of its part's name (the Machine BOM page and PDF show it).
// When a Child Part / Sub Child Part is renamed, the copies on the company's BOM lines follow. Past documents
// (production orders, purchase orders, issues) keep the name they had. Never fails the rename itself.
// docs/client-features-2026-12/bom-child-part-rename-fix-2026-12-21.md
import MachineBOM from '../../models/MachineBOM.js';
import ChildPartBOM from '../../models/ChildPartBOM.js';

async function rename(Model, arrayField, refField, companyId, partId, name) {
  try {
    const r = await Model.updateMany(
      { company: companyId, [`${arrayField}.${refField}`]: partId },
      { $set: { [`${arrayField}.$[l].name`]: name } },
      { arrayFilters: [{ [`l.${refField}`]: partId }] },
    );
    return r.modifiedCount || 0;
  } catch (e) {
    console.error(`[bom] renaming lines (${arrayField}) failed:`, e.message);
    return 0;
  }
}

/** A Child Part renamed → its name on every Machine BOM line of the company. → BOMs changed */
export const renameChildPartLines = (companyId, childPartId, name) => rename(MachineBOM, 'childParts', 'childPart', companyId, childPartId, name);

/** A Sub Child Part renamed → its name on every Child Part BOM line of the company. → BOMs changed */
export const renameSubChildPartLines = (companyId, subChildPartId, name) => rename(ChildPartBOM, 'subChildParts', 'subChildPart', companyId, subChildPartId, name);
