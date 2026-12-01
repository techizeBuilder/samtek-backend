/** @format */
import multer from "multer";
import path from "path";
import fs from "fs";

// Security E3 (28 Nov 2026): the declared type AND the file name's extension must both be an image or a PDF, and
// the saved extension comes from the checked type, never the uploader's name, so a page sent as "x.html" with a
// PDF type can't be stored and served back as a web page (as N5 on the résumé form).
const TRAVEL_TYPES = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "application/pdf": ".pdf",
};
const TRAVEL_EXTS = [".jpg", ".jpeg", ".png", ".pdf"];

// Configure storage for Travel Receipts/Documents
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadPath = "uploads/travel/";
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, "travel-" + uniqueSuffix + (TRAVEL_TYPES[file.mimetype] || ".pdf"));
  },
});

// Create the multer instance
export const travelUpload = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: function (req, file, cb) {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (TRAVEL_TYPES[file.mimetype] && TRAVEL_EXTS.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error("Only images (JPEG, PNG) and PDFs are allowed for travel documents!"), false);
    }
  },
});

// The receipt upload (E3): the screen sends the file as "receiptUrl", older callers as "receipt"; take either,
// and answer a refused file with 400 and the reason, not a server error.
export const travelReceiptUpload = (req, res, next) =>
  travelUpload.fields([{ name: "receipt", maxCount: 1 }, { name: "receiptUrl", maxCount: 1 }])(req, res, (err) => {
    if (err) return res.status(400).json({ message: err.message });
    req.file = req.files?.receipt?.[0] || req.files?.receiptUrl?.[0];
    next();
  });
