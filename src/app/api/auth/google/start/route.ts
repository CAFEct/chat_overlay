import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  parseCookies,
  verifySessionCookie,
} from "@/lib/session";

export const OAUTH_STATE_COOKIE = "oauth_state";
const OAUTH_SCOPE = "https://www.googleapis.com/auth/youtube.readonly";
const OAUTH_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";

async function requireSession(req: Request) {
  const cookies = parseCookies(req.headers.get("cookie"));
  return verifySessionCookie(cookies.get(SESSION_COOKIE));
}

export async function GET(req: Request) {
  const session = await requireSession(req);
  if (!session) {
    return NextResponse.redirect(new URL("/admin", req.url));
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  if (!clientId || !redirectUri) {
    return NextResponse.json(
      { error: "GOOGLE_CLIENT_ID / GOOGLE_REDIRECT_URI not configured" },
      { status: 500 },
    );
  }

  const state = randomBytes(16).toString("hex");
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: OAUTH_SCOPE,
    access_type: "offline",
    prompt: "consent", // force refresh_token on every connect
    state,
  });

  const res = NextResponse.redirect(`${OAUTH_AUTH_URL}?${params}`);
  res.headers.set(
    "Set-Cookie",
    `${OAUTH_STATE_COOKIE}=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${
      process.env.NODE_ENV === "production" ? "; Secure" : ""
    }`,
  );
  return res;
}
