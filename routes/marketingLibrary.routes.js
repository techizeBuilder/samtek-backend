// Feature 60 slice 1 (14 Dec 2026): /api/marketing/library. services/marketing/library.js
// By the existing ticks: Library → View / Edit / Delete, Upload → Add. Own company only.
import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import { checkPermission } from '../middleware/permissions.js';
import { listHappy, setStatus, linkTestimonial } from '../services/marketing/happyCustomers.js'; // slice 4
import { marketingDraftUpload } from '../middleware/marketingUpload.js';
import { sendFile, approveFile, sendBackFile, addPost, removePost, adminKinds, saveAdminKinds, PLATFORMS } from '../services/marketing/approval.js'; // slice 2
import { LibraryError, MAX_FILES, ACCEPTS, listFiles, searchProducts, productFiles, addFiles, markFile, editFile, removeFile, replaceFile, fileOnDisk, own, view as show, dropFiles } from '../services/marketing/library.js';

const router = express.Router();
router.use(authenticateToken);
router.use((req, res, next) => (req.user?.companyId ? next() : res.status(400).json({ success: false, message: 'This login has no company.' })));
// The Company Admin sees the library and approves (slice 2); adding, editing, marking and deleting stay with Marketing.
const mayView = checkPermission('marketing', 'library', 'view');
const view = (req, res, next) => (req.user.role === 'Company Admin' ? next() : mayView(req, res, next));
const add = checkPermission('marketing', 'upload', 'add'), edit = checkPermission('marketing', 'library', 'edit');

const handle = (fn) => async (req, res) => {
  try { res.json({ success: true, ...(await fn(req)) }); } catch (err) {
    dropFiles(req.files); // a refused upload leaves nothing on the disk
    if (err instanceof LibraryError || err.library) return res.status(err.status).json({ success: false, message: err.message, ...err.extra });
    console.error('[library]', err);
    res.status(500).json({ success: false, message: 'Something went wrong.' });
  }
};
/** The upload itself, with plain words for its refusals. */
const take = (req, res, next) => marketingDraftUpload.array('files', MAX_FILES)(req, res, (err) => {
  if (!err) return next();
  dropFiles(req.files);
  const message = err.code === 'LIMIT_FILE_SIZE' ? 'A file can be at most 50 MB. For a long video, use a YouTube link.' : ['LIMIT_FILE_COUNT', 'LIMIT_UNEXPECTED_FILE'].includes(err.code) ? `At most ${MAX_FILES} files at once.` : err.message;
  return res.status(400).json({ success: false, message });
});

// Feature 60 slice 4 (15 Dec 2026): happy customers → testimonials. Seen with the Library View, changed with its Edit.
router.get('/happy', view, handle((req) => listHappy(req.user, req.query)));
router.post('/happy/:source/:id', edit, handle((req) => setStatus(req.user, req.params.source, req.params.id, req.body || {})));
router.post('/happy/:source/:id/link', edit, handle((req) => linkTestimonial(req.user, req.params.source, req.params.id, req.body || {})));
router.get('/', view, handle((req) => listFiles(req.user, req.query)));
router.get('/kinds', view, handle(async (req) => ({
  kinds: Object.entries(ACCEPTS).map(([name, accepts]) => ({ name, accepts })), platforms: PLATFORMS,
  adminKinds: await adminKinds(req.user.companyId?._id || req.user.companyId),
})));
router.put('/admin-kinds', view, handle((req) => saveAdminKinds(req.user, req.body?.kinds)));
router.get('/products', view, handle((req) => searchProducts(req.user, req.query)));
router.get('/products/:itemId', view, handle((req) => productFiles(req.user, req.params.itemId)));
router.post('/', add, take, handle((req) => addFiles(req.user, req.body, req.files)));
// Slice 2: approval. Who may decide is checked in services/marketing/approval.js.
const act = (fn) => handle(async (req) => {
  const a = await own(req.user, req.params.id), now = (await fn(req, a)) || a;
  return { files: await show(req.user, [now.toObject()]) };
});
router.get('/:id/file', view, async (req, res) => {
  try {
    const file = await fileOnDisk(req.user, req.params.id);
    res.set('X-Content-Type-Options', 'nosniff'); res.set('Cache-Control', 'private, no-store');
    res.sendFile(file, (err) => { if (err && !res.headersSent) res.status(404).json({ success: false, message: 'The file is not on the server.' }); });
  } catch (err) { res.status(err.status || 500).json({ success: false, message: err.status ? err.message : 'Something went wrong.' }); }
});
router.post('/:id/send', add, act((req, a) => sendFile(req.user, a)));
router.post('/:id/replace', add, take, handle((req) => replaceFile(req.user, req.params.id, req.body, req.files)));
router.post('/:id/approve', view, act((req, a) => approveFile(req.user, a)));
router.post('/:id/send-back', view, act((req, a) => sendBackFile(req.user, a, req.body?.comment)));
router.post('/:id/posts', edit, act((req, a) => addPost(req.user, a, req.body)));
router.delete('/:id/posts/:postId', edit, act((req, a) => removePost(req.user, a, req.params.postId)));
router.post('/:id/mark', edit, handle((req) => markFile(req.user, req.params.id, req.body?.product)));
router.put('/:id', edit, handle((req) => editFile(req.user, req.params.id, req.body)));
router.delete('/:id', checkPermission('marketing', 'library', 'delete'), handle((req) => removeFile(req.user, req.params.id, req.query.next ? String(req.query.next) : undefined)));

export default router;
