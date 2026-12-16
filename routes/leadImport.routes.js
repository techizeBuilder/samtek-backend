// Feature 65 (15 Dec 2026): /api/lead-imports — the lead import (template, check, import, past imports, an import's
// report and leads). services/leads/leadImport.js checks the role (Sales Head, Marketing Head, Company Admin) and the company.
import express from 'express';
import multer from 'multer';
import { authenticateToken } from '../middleware/auth.js';
import { ImportError } from '../services/bulkImport/common.js';
import { buildTemplate, check, startImport, listImports, importView, importLeads, IMPORT_ROLES } from '../services/leads/leadImport.js';

const router = express.Router();
router.use(authenticateToken);
// Security row 16 (V3, 15 Dec 2026): the role first, so a file is never read for someone who may not import.
router.use((req, res, next) => (IMPORT_ROLES.includes(req.user?.role) ? next()
  : res.status(403).json({ success: false, message: 'Only the Sales Head, the Marketing Head or the Company Admin can import leads.' })));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => (/\.(xlsx|xls|csv)$/i.test(file.originalname || '')
    ? cb(null, true)
    : cb(new ImportError(400, 'Upload the template (.xlsx) or a .csv with the same headers.'))),
});
const fileOnly = (req, res, next) => upload.single('file')(req, res, (err) => {
  if (!err) return next();
  const message = err.code === 'LIMIT_FILE_SIZE' ? 'The file is over 5 MB: split it into smaller files.' : err.message;
  return res.status(400).json({ success: false, message });
});
const fileOf = (req) => {
  if (!req.file?.buffer?.length) throw new ImportError(400, 'Choose the filled-in file to upload.');
  // multer reads the name as latin1; a Hindi / accented name is UTF-8.
  const fileName = Buffer.from(String(req.file.originalname || ''), 'latin1').toString('utf8').split(/[\\/]/).pop();
  return { buffer: req.file.buffer, fileName };
};
const handle = (fn) => async (req, res) => {
  try { res.json({ success: true, ...(await fn(req)) }); } catch (err) {
    if (err instanceof ImportError) return res.status(err.status).json({ success: false, message: err.message });
    console.error('[lead import]', err);
    res.status(500).json({ success: false, message: 'Something went wrong.' });
  }
};

router.get('/template', async (req, res) => {
  try {
    const buf = await buildTemplate(req.user);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="lead-import-template.xlsx"');
    res.send(buf);
  } catch (err) {
    if (err instanceof ImportError) return res.status(err.status).json({ success: false, message: err.message });
    console.error('[lead import]', err);
    res.status(500).json({ success: false, message: 'Something went wrong.' });
  }
});
router.post('/check', fileOnly, handle(async (req) => {
  const { buffer, fileName } = fileOf(req);
  const { good, ...out } = await check(req.user, buffer, { fileName, source: req.body?.source });
  return out;
}));
router.post('/', fileOnly, handle(async (req) => {
  const { buffer, fileName } = fileOf(req);
  return startImport(req.user, buffer, { fileName, source: req.body?.source, note: req.body?.note });
}));
router.get('/', handle((req) => listImports(req.user, req.query)));
router.get('/:id', handle((req) => importView(req.user, req.params.id)));
router.get('/:id/leads', handle((req) => importLeads(req.user, req.params.id, req.query)));

export default router;
