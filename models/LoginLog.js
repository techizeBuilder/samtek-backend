import mongoose from 'mongoose';

// Feature 64 (15 Dec 2026): every attempt to sign in at /auth/login (services/access/loginLog.js). Kept 180 days.
//   company / user — when the login name was known (an unknown one belongs to no company: only a Super Admin sees it)
export const LOGIN_RESULTS = ['Success', 'Unknown login', 'Wrong password', 'No login allowed', 'Disabled', 'Waiting for approval'];
export const KEEP_DAYS = 180;

const LoginLogSchema = new mongoose.Schema({
  company:   { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
  user:      { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  userName:  { type: String, default: '' },
  loginName: { type: String, default: '' },
  result:    { type: String, enum: LOGIN_RESULTS, required: true },
  ip:        { type: String, default: '' },
  device:    { type: String, default: '' },
  userAgent: { type: String, default: '' },
  at:        { type: Date, required: true },
  expireAt:  { type: Date, required: true },
});

LoginLogSchema.index({ company: 1, at: -1 });
LoginLogSchema.index({ company: 1, user: 1, at: -1 });
LoginLogSchema.index({ user: 1, result: 1, at: -1 });
LoginLogSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('LoginLog', LoginLogSchema);
