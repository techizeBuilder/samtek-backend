import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { safeExt } from "../utils/safeUpload.js"; // security E7: the saved extension is never a web-page type

const ALLOWED_MIMES = {
  'application/pdf': 'PDF',
  'application/msword': 'DOC',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX',
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
  'image/webp': 'WEBP',
  'video/mp4': 'MP4',
  'video/quicktime': 'MOV',
};

const storageIn = (dir) => multer.diskStorage({
  destination(req, file, cb) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename(req, file, cb) {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, 'mkt-' + unique + safeExt(file));
  },
});

const uploadTo = (dir) => multer({
  storage: storageIn(dir),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB
  fileFilter(req, file, cb) {
    if (ALLOWED_MIMES[file.mimetype]) return cb(null, true);
    cb(new Error('Unsupported file type. Allowed: PDF, DOC, DOCX, JPG, PNG, WEBP, MP4, MOV'));
  },
});

export const marketingUpload = uploadTo('uploads/marketing/');
/** Feature 60 slice 2: the library's uploads start in the closed folder (index.js), until they are approved. */
export const marketingDraftUpload = uploadTo('uploads/marketing-drafts/');

export const getFileType = (mimetype) => ALLOWED_MIMES[mimetype] || 'PDF';
