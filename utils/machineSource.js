// 16 Dec 2026 (client data on production): is a Product Master machine BUILT by us (so it has a BOM, Production's QC
// checklists and Production's Final checklist), or bought?
// It used to be the exact Product Source Type text 'In House Manufacturing' / 'Out Source Manufactured'. Those values are
// typed by each company in Manage Classifications, so "INHOUSE MANUFACTURING" or "OUTSOURCE MANUFACTURING" made a built
// machine look bought: no BOM could be made. Now the product's own settings decide:
//   - the make / buy choice "Internal Manufacturing" (internalManufacturing), or
//   - "Forward to Design & Prototype" (forwardToNextPhase; the approval flow already calls a machine without it a
//     Purchase Machine), or
//   - the old texts, in any case or spacing (so nothing that worked before changes).
// The same rule is in the client: client/src/lib/machineSource.js.
const OLD_TEXTS = new Set(['inhousemanufacturing', 'outsourcemanufactured', 'outsourcemanufacturing']);
const letters = (s) => String(s || '').toLowerCase().replace(/[^a-z]/g, '');

/** A machine as stored (Item): built by us? */
export const isBuiltMachine = (item) => !!item && item.productKind === 'Machine' && (
  !!item.internalManufacturing || !!item.machineDetails?.forwardToNextPhase || OLD_TEXTS.has(letters(item.productSourceType)));
