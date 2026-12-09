// Security row 10 D6 (7 Dec 2026): any route param named *id / *Id must be a real id, or the route answers 400
// (instead of a 500 from a failed cast). Put it after the permission check, so other roles still get 403 first.
export const validIds = (req, res, next) => {
  for (const [k, v] of Object.entries(req.params || {})) {
    if (/id$/i.test(k) && !/^[0-9a-f]{24}$/i.test(String(v))) {
      return res.status(400).json({ success: false, message: `Invalid ${k}` });
    }
  }
  next();
};

export const isObjectIdString = (v) => /^[0-9a-f]{24}$/i.test(String(v ?? ''));
