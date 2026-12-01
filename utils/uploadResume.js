/** @format */
import multer from "multer";
import path from "path";
import fs from "fs";

// Configure storage for Candidate Resumes
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadPath = "uploads/resumes/";
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    // Security row 4 (28 Nov 2026): the extension comes from the checked type, never the uploader's file name,
    // so a page sent as "resume.html" can't be served back as a web page.
    cb(null, "resume-" + uniqueSuffix + (RESUME_TYPES[file.mimetype] || ".pdf"));
  },
});

// The only résumé types: the declared type AND the file name's extension must both be one of these.
const RESUME_TYPES = {
  "application/pdf": ".pdf",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
};
const RESUME_EXTS = [".pdf", ".doc", ".docx"];

// Create the multer instance
export const uploadResume = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: function (req, file, cb) {
    // Allow PDFs and Word docs
    const allowedTypes = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    
    if (allowedTypes.includes(file.mimetype) && RESUME_EXTS.includes(path.extname(file.originalname || "").toLowerCase())) {
      cb(null, true);
    } else {
      cb(new Error("Only PDF and Word files are allowed for resumes!"), false);
    }
  },
});
