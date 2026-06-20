import { Router } from "express";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import { requirePermission } from "../middleware/auth.js";

const uploadDir = process.env.UPLOAD_DIR ?? "./uploads";
fs.mkdirSync(uploadDir, { recursive: true });

const maxMb = Number(process.env.MAX_FILE_SIZE_MB ?? 50);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    // Keep original name; prepend timestamp to avoid collisions
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    const finalName = `${Date.now()}_${safeName}`;
    cb(null, finalName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: maxMb * 1024 * 1024 },
});

export const uploadRouter = Router();

uploadRouter.post(
  "/file",
  requirePermission("UPLOAD_FILE"),
  upload.single("file"),
  async (req, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: "No file uploaded. Use field name 'file'." });
        return;
      }

      const resourceTag =
        typeof req.body.resourceTag === "string" ? req.body.resourceTag : null;

      res.status(201).json({
        originalName: req.file.originalname,
        storedName: req.file.filename,
        sizeBytes: req.file.size,
        resourceTag,
        uploadedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Upload failed" });
    }
  },
);
