import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { getDatabase } from "../config/database.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72;
const HASH_ROUNDS = 12;

function createToken(userId) {
  return jwt.sign({}, process.env.JWT_SECRET, {
    algorithm: "HS256",
    subject: userId,
    expiresIn: "30d",
  });
}

function publicUser(user) {
  return { id: user._id, email: user.email };
}

export async function register(req, res, next) {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = req.body?.password;

  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return res.status(400).json({ error: "Enter a valid email address." });
  }
  if (
    typeof password !== "string" ||
    password.length < MIN_PASSWORD_LENGTH ||
    Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES
  ) {
    return res.status(400).json({
      error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters and no more than ${MAX_PASSWORD_BYTES} UTF-8 bytes.`,
    });
  }

  try {
    const user = {
      _id: randomUUID(),
      email,
      passwordHash: await bcrypt.hash(password, HASH_ROUNDS),
      createdAt: new Date(),
    };
    await getDatabase().collection("users").insertOne(user);
    return res.status(201).json({
      token: createToken(user._id),
      user: publicUser(user),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }
    return next(error);
  }
}

export async function login(req, res, next) {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = req.body?.password;
  if (!email || typeof password !== "string" || Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    return res.status(400).json({ error: "Enter your email and password." });
  }

  try {
    const user = await getDatabase().collection("users").findOne({ email });
    const passwordMatches = user && await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      return res.status(401).json({ error: "Email or password is incorrect." });
    }

    return res.json({
      token: createToken(user._id),
      user: publicUser(user),
    });
  } catch (error) {
    return next(error);
  }
}

export async function currentUser(req, res, next) {
  try {
    const user = await getDatabase().collection("users").findOne(
      { _id: req.userId },
      { projection: { email: 1 } },
    );
    if (!user) {
      return res.status(401).json({ error: "Your account no longer exists. Please sign in again." });
    }
    return res.json({ user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
}
