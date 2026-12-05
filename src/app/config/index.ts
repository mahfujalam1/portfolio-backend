import dotenv from "dotenv";
import crypto from "crypto";

dotenv.config();

const dbUrl = process.env.DB_URL;

// If JWT_SECRET is not set, derive a stable secret from the (already secret) DB URL
// so tokens still survive restarts. Setting JWT_SECRET explicitly is recommended.
const jwtSecret =
  process.env.JWT_SECRET ||
  crypto
    .createHash("sha256")
    .update(`portfolio-jwt:${dbUrl || "local"}`)
    .digest("hex");

export default {
  port: process.env.PORT || 5000,
  db_url: dbUrl,
  jwt_secret: jwtSecret,
  jwt_expires_in: process.env.JWT_EXPIRES_IN || "7d",
  admin_email: process.env.ADMIN_EMAIL,
  admin_password: process.env.ADMIN_PASSWORD,
  admin_name: process.env.ADMIN_NAME || "Admin",
  ipinfo_token: process.env.IPINFO_TOKEN || "",
  ip_lookup: (process.env.IP_LOOKUP || "on").toLowerCase(),
  ip_retention_days: Math.max(1, Number(process.env.IP_RETENTION_DAYS) || 90),
  cors_origins:(process.env.CORS_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
};
