// Feature 78 (18 Dec 2026): R&D → BOM Management → Material Lists. GET for anyone who sees BOM Management; PUT with the
// BOM Management edit permission (the same gate as BOM Format & Modification).
// docs/client-features-2026-12/78-bom-material-lists-logic.md
import { listsOf, itemTypesOf, linesPerList, saveLists, norm, ListError, MAX_LISTS } from '../services/bom/materialLists.js';
import { userHasPermission } from '../middleware/permissions.js';

async function view(req, lists) {
  const companyId = req.user.companyId;
  const [types, inUse] = await Promise.all([itemTypesOf(companyId), linesPerList(companyId, lists)]);
  const owner = new Map();
  for (const l of lists) for (const t of l.itemTypes || []) owner.set(norm(t), l.name);
  return {
    lists: lists.map((l) => ({
      _id: l._id, name: l.name, itemTypes: l.itemTypes || [], order: l.order,
      forChildPart: l.forChildPart !== false, forMachine: l.forMachine !== false, active: l.active !== false,
      starting: !!l.seedKey, seed: l.seedKey || null, lines: inUse[String(l._id)] || 0,
    })),
    itemTypes: types.map((t) => ({ name: t.name, count: t.count, list: owner.get(norm(t.name)) || null })),
    maxLists: MAX_LISTS,
    canEdit: userHasPermission(req.user, 'rnd', 'bomManagement', 'edit'),
  };
}

export const getBOMMaterialLists = async (req, res) => {
  try {
    if (!req.user.companyId) return res.status(400).json({ success: false, message: 'No company on this login.' });
    res.json({ success: true, data: await view(req, await listsOf(req.user.companyId)) });
  } catch (err) {
    console.error('[bom-material-lists]', err.message);
    res.status(500).json({ success: false, message: 'Could not load the material lists.' });
  }
};

export const saveBOMMaterialLists = async (req, res) => {
  try {
    if (!req.user.companyId) return res.status(400).json({ success: false, message: 'No company on this login.' });
    const lists = await saveLists(req.user.companyId, req.body?.lists, req.user._id);
    res.json({ success: true, message: 'Material lists saved.', data: await view(req, lists) });
  } catch (err) {
    if (err instanceof ListError) return res.status(err.status).json({ success: false, message: err.message });
    console.error('[bom-material-lists]', err.message);
    res.status(500).json({ success: false, message: 'Could not save the material lists.' });
  }
};
