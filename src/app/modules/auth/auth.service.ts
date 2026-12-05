import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import config from "../../config";
import { User } from "../user/user.model";

const isHash = (s?: string) => /^\$2[aby]\$\d{2}\$/.test(String(s || ""));

export class AuthError extends Error {
  statusCode = 401;
}

const signToken = (user: { _id: unknown; email: string; role: string }) =>
  jwt.sign(
    { id: String(user._id), email: user.email, role: user.role },
    config.jwt_secret,
    { expiresIn: config.jwt_expires_in } as jwt.SignOptions
  );

const publicUser = (user: { _id: unknown; name: string; email: string; image?: string; role: string }) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  image: user.image || "",
  role: user.role,
});

const login = async (email: string, password: string) => {
  const user = await User.findOne({
    email: String(email || "").trim().toLowerCase(),
  }).select("+password");

  if (!user || user.role !== "admin" || !user.password) {
    throw new AuthError("Invalid email or password");
  }

  let valid = false;
  if (isHash(user.password)) {
    valid = await bcrypt.compare(String(password || ""), user.password);
  } else {
    // legacy plain-text password: compare once, then upgrade to a hash
    valid = String(password || "") === user.password;
    if (valid) {
      user.password = await bcrypt.hash(String(password), 10);
      await user.save();
    }
  }
  if (!valid) throw new AuthError("Invalid email or password");

  return { token: signToken(user), user: publicUser(user) };
};

const me = async (id: string) => {
  const user = await User.findById(id);
  if (!user || user.role !== "admin") throw new AuthError("Unauthorized");
  return publicUser(user);
};

const changePassword = async (
  id: string,
  currentPassword: string,
  newPassword: string
) => {
  const user = await User.findById(id).select("+password");
  if (!user || !user.password) throw new AuthError("Unauthorized");
  const ok = isHash(user.password)
    ? await bcrypt.compare(String(currentPassword || ""), user.password)
    : currentPassword === user.password;
  if (!ok) throw new AuthError("Current password is incorrect");
  if (String(newPassword || "").length < 8) {
    const err = new AuthError("New password must be at least 8 characters");
    err.statusCode = 400;
    throw err;
  }
  user.password = await bcrypt.hash(newPassword, 10);
  await user.save();
};

const updateAccount = async (
  id: string,
  data: { name?: string; email?: string; image?: string }
) => {
  const update: Record<string, string> = {};
  if (data.name) update.name = String(data.name).trim();
  if (data.email) update.email = String(data.email).trim().toLowerCase();
  if (typeof data.image === "string") update.image = data.image;
  const user = await User.findByIdAndUpdate(id, update, {
    new: true,
    runValidators: true,
  });
  if (!user) throw new AuthError("Unauthorized");
  return publicUser(user);
};

/**
 * Makes sure an admin account exists.
 *  - ADMIN_EMAIL matches an existing user  -> that user is promoted to admin
 *  - ADMIN_EMAIL + ADMIN_PASSWORD, no user -> a new admin is created
 */
const ensureAdmin = async () => {
  const email = config.admin_email?.trim().toLowerCase();
  if (!email) {
    const anyAdmin = await User.exists({ role: "admin" });
    if (!anyAdmin && (await User.countDocuments()) === 1) {
      // Old setup: a single dashboard user without the admin role -> promote it.
      await User.updateOne({}, { role: "admin" });
      return;
    }
    if (!anyAdmin) {
      // eslint-disable-next-line no-console
      console.warn(
        "[auth] No admin user found. Set ADMIN_EMAIL (and ADMIN_PASSWORD) env vars to create one."
      );
    }
    return;
  }
  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role !== "admin") {
      existing.role = "admin";
      await existing.save();
    }
    return;
  }
  if (config.admin_password) {
    await User.create({
      name: config.admin_name,
      email,
      image: "",
      role: "admin",
      password: await bcrypt.hash(config.admin_password, 10),
    });
    // eslint-disable-next-line no-console
    console.log(`[auth] Admin user created for ${email}`);
  }
};

export const AuthServices = {
  login,
  me,
  changePassword,
  updateAccount,
  ensureAdmin,
};
