import type { Request, Response, NextFunction } from "express";

/** Optional shared secret for polling/cron endpoints (header: x-polling-secret). */
export function pollingSecret(req: Request, res: Response, next: NextFunction) {
  const expected = process.env.POLLING_SECRET;
  if (!expected) {
    next();
    return;
  }
  const provided = req.header("x-polling-secret");
  if (provided !== expected) {
    res.status(401).json({ error: "Unauthorized polling request" });
    return;
  }
  next();
}
