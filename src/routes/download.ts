import { Router } from "express";
import path from "node:path";
import fs from "node:fs";
import { execSync } from "node:child_process";

const uploadDir = process.env.UPLOAD_DIR ?? "./uploads";

export const downloadRouter = Router();

/** Download a file by its stored filename */
downloadRouter.get("/file/:filename", (req, res) => {
  try {
    const filename = req.params.filename;

    // Prevent directory traversal attacks
    const safeName = path.basename(filename);
    const filePath = path.join(uploadDir, safeName);

    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: "File not found" });
      return;
    }

    // Extract original name by removing the timestamp prefix
    const originalName = safeName.replace(/^\d+_/, "");

    res.download(filePath, originalName);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Download failed" });
  }
});

/** Search/list files from the upload directory */
downloadRouter.get("/files/search", (req, res) => {
  try {
    const query = typeof req.query.q === "string" ? req.query.q.toLowerCase().trim() : "";

    if (!fs.existsSync(uploadDir)) {
      res.json({ files: [] });
      return;
    }

    const allFiles = fs.readdirSync(uploadDir).filter((f) => {
      const stat = fs.statSync(path.join(uploadDir, f));
      return stat.isFile();
    });

    const results = allFiles
      .map((storedName) => {
        const stat = fs.statSync(path.join(uploadDir, storedName));
        // Remove timestamp prefix to get original name
        const originalName = storedName.replace(/^\d+_/, "");
        return {
          storedName,
          originalName,
          sizeBytes: stat.size,
          lastModified: stat.mtime.toISOString(),
          createdAt: stat.birthtime.toISOString(),
        };
      })
      .filter((f) => {
        if (!query) return true;
        return f.originalName.toLowerCase().includes(query);
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json({ files: results });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Search failed" });
  }
});

/** Retrieve storage statistics for the app's folder and the host drive */
downloadRouter.get("/storage-info", (req, res) => {
  try {
    let appUsedBytes = 0;
    if (fs.existsSync(uploadDir)) {
      const allFiles = fs.readdirSync(uploadDir);
      for (const f of allFiles) {
        try {
          const stat = fs.statSync(path.join(uploadDir, f));
          if (stat.isFile()) {
            appUsedBytes += stat.size;
          }
        } catch (e) {
          // ignore
        }
      }
    }

    const absPath = path.resolve(uploadDir);
    const driveLetter = absPath.match(/^([a-zA-Z]):/)?.[1] ?? "C";

    let driveTotalBytes = 1000 * 1024 * 1024 * 1024; // fallback 1TB
    let driveFreeBytes = 900 * 1024 * 1024 * 1024;

    try {
      if (process.platform === "win32") {
        const cmd = `powershell -Command "Get-Volume -DriveLetter ${driveLetter} | Select-Object Size, SizeRemaining | ConvertTo-Json"`;
        const output = execSync(cmd, { encoding: "utf8" });
        const data = JSON.parse(output);
        if (data && typeof data.Size === "number" && typeof data.SizeRemaining === "number") {
          driveTotalBytes = data.Size;
          driveFreeBytes = data.SizeRemaining;
        }
      } else {
        const output = execSync(`df -B1 "${absPath}" | tail -n 1`, { encoding: "utf8" });
        const parts = output.trim().split(/\s+/);
        if (parts.length >= 4) {
          driveTotalBytes = parseInt(parts[1], 10);
          driveFreeBytes = parseInt(parts[3], 10);
        }
      }
    } catch (err) {
      console.warn("Failed to get drive volume:", err);
    }

    res.json({
      driveLetter,
      appUsedBytes,
      driveTotalBytes,
      driveFreeBytes,
    });
  } catch (err: any) {
    console.error(err);
    res.status(500).json({ error: err.message ?? "Failed to get storage info" });
  }
});

