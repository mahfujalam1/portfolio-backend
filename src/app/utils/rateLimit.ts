import { NextFunction, Request, Response } from "express";

/**
 * Tiny in-memory rate limiter. On serverless it is per-instance only,
 * which is still enough to stop casual spam of public endpoints.
 */
const rateLimit = (max: number, windowMs: number, name = "default") => {
  const hits = new Map<string, { count: number; reset: number }>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = `${name}:${getIp(req)}`;
    const entry = hits.get(key);

    if (!entry || entry.reset < now) {
      hits.set(key, { count: 1, reset: now + windowMs });
    } else {
      entry.count += 1;
      if (entry.count > max) {
        return res.status(429).json({
          success: false,
          statusCode: 429,
          message: "Too many requests, please try again later.",
        });
      }
    }

    if (hits.size > 5000) {
      for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
    }
    next();
  };
};

export const getIp = (req: Request) => {
  const fwd = req.headers["x-forwarded-for"];
  const raw = Array.isArray(fwd) ? fwd[0] : fwd;
  return (raw?.split(",")[0] || req.socket.remoteAddress || "unknown").trim();
};

export default rateLimit;
