import { NextFunction, Request, Response } from "express";
import jwt, { JwtPayload } from "jsonwebtoken";
import config from "../config";

export interface AuthPayload extends JwtPayload {
  id: string;
  email: string;
  role: string;
}

const readToken = (req: Request) => {
  const header = req.headers.authorization || "";
  return header.startsWith("Bearer ") ? header.slice(7).trim() : "";
};

const verify = (token: string): AuthPayload | null => {
  try {
    const payload = jwt.verify(token, config.jwt_secret) as AuthPayload;
    return payload?.role === "admin" ? payload : null;
  } catch {
    return null;
  }
};

/** Requires a valid admin token. */
const auth = (req: Request, res: Response, next: NextFunction) => {
  const payload = verify(readToken(req));
  if (!payload) {
    return res
      .status(401)
      .json({ success: false, statusCode: 401, message: "Unauthorized" });
  }
  res.locals.user = payload;
  next();
};

/** Attaches the admin (if a valid token was sent) but never blocks. */
export const optionalAuth = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const token = readToken(req);
  if (token) {
    const payload = verify(token);
    if (payload) res.locals.user = payload;
  }
  next();
};

export const isAdmin = (res: Response) => Boolean(res.locals.user);

export default auth;
