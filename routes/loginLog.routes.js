// Feature 64 (15 Dec 2026): /api/login-log — the Company Admin (own company) or a Super Admin (any; also unknown logins).
// services/access/loginLog.js checks who may see what.
import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import { LoginLogError, listLog, lastSignIns } from '../services/access/loginLog.js';

const router = express.Router();
router.use(authenticateToken);
const handle = (fn) => async (req, res) => {
  try { res.json({ success: true, ...(await fn(req)) }); } catch (err) {
    if (err instanceof LoginLogError) return res.status(err.status).json({ success: false, message: err.message });
    console.error('[login log]', err);
    res.status(500).json({ success: false, message: 'Something went wrong.' });
  }
};
router.get('/', handle((req) => listLog(req.user, req.query)));
router.get('/people', handle((req) => lastSignIns(req.user, req.query)));

export default router;
