// Feature 71 (17 Dec 2026): a person's private details (bank, PAN, Aadhaar) and weekly off.
// docs/client-features-2026-12/71-employee-details-logic.md (decisions C and E). The rules: services/people/employeeDetails.js
import { readPrivate, savePrivate, setWeeklyOff, DetailsError } from '../services/people/employeeDetails.js';
import { weeklyOffDaysFor } from '../services/payroll/payrollService.js';
import User from '../models/User.js';

const fail = (res, err) => {
  if (err instanceof DetailsError) return res.status(err.status).json({ success: false, message: err.message, ...(err.errors ? { errors: err.errors } : {}) });
  console.error('[employeeDetails]', err.message);
  return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
};

// GET /api/users/:id/private: the person, HR, the Company Admin. Anyone else: 404.
export const getPrivate = async (req, res) => {
  try { res.json({ success: true, ...(await readPrivate(req.user, req.params.id)) }); } catch (err) { fail(res, err); }
};

// PUT /api/users/:id/private: HR / the Company Admin.
export const putPrivate = async (req, res) => {
  try { res.json({ success: true, message: 'Saved.', ...(await savePrivate(req.user, req.params.id, req.body)) }); } catch (err) { fail(res, err); }
};

// PUT /api/users/:id/weekly-off { days: [0..6] | [] (the company's), from: 'YYYY-MM-DD' }: HR / the Company Admin.
export const putWeeklyOff = async (req, res) => {
  try {
    const target = await User.findById(req.params.id).select('companyId').lean().catch(() => null);
    const companyDays = target?.companyId ? await weeklyOffDaysFor(target.companyId) : [0];
    const r = await setWeeklyOff(req.user, req.params.id, req.body, { companyDays });
    res.json({ success: true, message: `Weekly off saved: ${r.text}.`, weeklyOff: r.weeklyOff, companyDays });
  } catch (err) { fail(res, err); }
};
