import { adminAuth } from "./firebase-admin";

export const SESSION_COOKIE = "admin_session";
const SESSION_MAX_AGE_MS = 5 * 24 * 60 * 60 * 1000; // 5 days

export interface AdminSession {
  uid: string;
  email?: string;
}

function allowedList(env: string | undefined): string[] {
  return (env ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function isOwner(uid: string, email?: string): boolean {
  const uids = allowedList(process.env.ADMIN_UID);
  const emails = allowedList(process.env.ADMIN_EMAIL);
  if (uids.length === 0 && emails.length === 0) return false; // secure default
  if (uids.includes(uid.toLowerCase())) return true;
  if (email && emails.includes(email.toLowerCase())) return true;
  return false;
}

export function parseCookies(header: string | null): Map<string, string> {
  const map = new Map<string, string>();
  if (!header) return map;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    map.set(part.slice(0, idx).trim(), decodeURIComponent(part.slice(idx + 1).trim()));
  }
  return map;
}

/** Verify a Firebase ID token and enforce the owner allowlist. */
export async function verifyIdToken(idToken: string): Promise<AdminSession | null> {
  try {
    const decoded = await adminAuth().verifyIdToken(idToken);
    const session = { uid: decoded.uid, email: decoded.email };
    return isOwner(session.uid, session.email) ? session : null;
  } catch {
    return null;
  }
}

export async function createSessionCookie(idToken: string): Promise<string> {
  return adminAuth().createSessionCookie(idToken, {
    expiresIn: SESSION_MAX_AGE_MS,
  });
}

/** Verify the session cookie value. Returns null when invalid/expired. */
export async function verifySessionCookie(
  cookieValue: string | undefined,
): Promise<AdminSession | null> {
  if (!cookieValue) return null;
  try {
    const decoded = await adminAuth().verifySessionCookie(cookieValue, true);
    const session = { uid: decoded.uid, email: decoded.email };
    return isOwner(session.uid, session.email) ? session : null;
  } catch {
    return null;
  }
}

export function sessionCookieHeader(value: string, maxAgeSeconds: number): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return (
    `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`
  );
}

export function clearSessionCookieHeader(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}
