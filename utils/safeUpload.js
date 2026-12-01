/** @format */
// Security E7 (28 Nov 2026): one rule for the name an uploaded file is saved under, and for files a refused
// request leaves behind.
//
// Most upload setups saved the file with the uploader's own extension. /uploads is public, so a file sent as
// "x.html" (or .svg / .js / .xml) with an allowed-looking type was stored as a web page anyone could open from
// our own address. safeExt keeps the uploader's extension only when it is a harmless document / picture / media /
// drawing type; anything else gets the extension of the declared type, or ".bin" (served as a download).
import fs from "fs";
import path from "path";

const SAFE_EXTS = new Set([
  // pictures (no .svg: it can carry script)
  ".jpg", ".jpeg", ".jfif", ".png", ".webp", ".gif", ".bmp", ".heic", ".heif", ".tif", ".tiff",
  // documents
  ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".xlsm", ".csv", ".ppt", ".pptx", ".odt", ".ods", ".odp", ".rtf", ".txt",
  // video / audio
  ".mp4", ".mov", ".avi", ".mkv", ".webm", ".m4v", ".3gp", ".wmv", ".mp3", ".wav", ".m4a", ".aac", ".ogg",
  // archives
  ".zip", ".rar", ".7z",
  // drawings (R&D)
  ".dwg", ".dxf", ".step", ".stp", ".iges", ".igs",
]);

const MIME_EXT = {
  "image/jpeg": ".jpg", "image/jpg": ".jpg", "image/pjpeg": ".jpg", "image/png": ".png", "image/webp": ".webp",
  "image/gif": ".gif", "image/bmp": ".bmp", "image/heic": ".heic", "image/heif": ".heif", "image/tiff": ".tif",
  "application/pdf": ".pdf",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.ms-excel": ".xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
  "application/vnd.ms-powerpoint": ".ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": ".pptx",
  "text/csv": ".csv", "text/plain": ".txt",
  "video/mp4": ".mp4", "video/quicktime": ".mov", "video/x-msvideo": ".avi", "video/webm": ".webm",
  "video/x-matroska": ".mkv", "audio/mpeg": ".mp3", "audio/wav": ".wav",
  "application/zip": ".zip",
};

export function safeExt(file) {
  const ext = path.extname(file?.originalname || "").toLowerCase();
  if (SAFE_EXTS.has(ext)) return ext;
  return MIME_EXT[String(file?.mimetype || "").toLowerCase()] || ".bin";
}

// Every file multer stored on disk for this request (single, array or fields).
export function storedUploads(req) {
  const list = [];
  if (req?.file) list.push(req.file);
  if (Array.isArray(req?.files)) list.push(...req.files);
  else if (req?.files && typeof req.files === "object") for (const v of Object.values(req.files)) if (Array.isArray(v)) list.push(...v);
  return list.filter((f) => f && typeof f.path === "string" && f.path);
}

// multer stores a file before the handler decides. When the answer is a refusal (4xx), the file isn't kept
// anywhere, so remove it. (A 5xx is left alone: a failure after saving must not break a stored link.)
export function dropUploadsOnRefusal(req, res, next) {
  res.on("finish", () => {
    if (res.statusCode >= 400 && res.statusCode < 500) for (const f of storedUploads(req)) fs.unlink(f.path, () => {});
  });
  next();
}
