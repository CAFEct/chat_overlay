import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { adminDb, firebaseConfigured } from "./firebase-admin";

/**
 * Google OAuth token store backed by Firestore.
 * Document: private/googleToken — the refresh token is encrypted with
 * AES-256-GCM using TOKEN_ENCRYPTION_KEY. Tokens are NEVER logged or
 * returned by any API route.
 */

export interface StoredTokens {
  refreshToken: string;
  accessToken?: string;
  /** epoch ms when accessToken expires */
  expiresAt?: number;
  scope?: string;
  email?: string;
}

interface StoredDoc {
  payload: string; // base64(iv).base64(tag).base64(ciphertext)
  updatedAt: number;
}

const DOC_PATH = "private/googleToken";

function encryptionKey(): Buffer {
  const raw = process.env.TOKEN_ENCRYPTION_KEY ?? "";
  if (!raw) throw new Error("TOKEN_ENCRYPTION_KEY is not set");
  // Accept 64-char hex, base64 of 32 bytes, or any string (sha256'd).
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, "hex");
  const b64 = Buffer.from(raw, "base64");
  if (b64.length === 32) return b64;
  return createHash("sha256").update(raw).digest();
}

function encrypt(plaintext: string): string {
  const key = encryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, data].map((b) => b.toString("base64")).join(".");
}

function decrypt(payload: string): string {
  const key = encryptionKey();
  const [ivB64, tagB64, dataB64] = payload.split(".");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivB64, "base64"),
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

export async function getTokens(): Promise<StoredTokens | null> {
  if (!firebaseConfigured()) return null;
  const snap = await adminDb().doc(DOC_PATH).get();
  if (!snap.exists) return null;
  const doc = snap.data() as StoredDoc | undefined;
  if (!doc?.payload) return null;
  try {
    return JSON.parse(decrypt(doc.payload)) as StoredTokens;
  } catch {
    return null;
  }
}

export async function setTokens(tokens: StoredTokens): Promise<void> {
  if (!firebaseConfigured()) {
    throw new Error("Firebase credentials not configured");
  }
  const payload = encrypt(JSON.stringify(tokens));
  await adminDb()
    .doc(DOC_PATH)
    .set({ payload, updatedAt: Date.now() });
}

export async function clearTokens(): Promise<void> {
  if (!firebaseConfigured()) return;
  await adminDb().doc(DOC_PATH).delete();
}
