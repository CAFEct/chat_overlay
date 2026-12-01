import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  parseCookies,
  verifySessionCookie,
} from "@/lib/session";
import { setTokens } from "@/lib/token-store";
import { OAUTH_STATE_COOKIE } from "../start/route";

const TOKEN_URL = "https://oauth2.googleapis.com/token";

async function requireSession(req: Request) {
  const cookies = parseCookies(req.headers.get("cookie"));
  return verifySessionCookie(cookies.get(SESSION_COOKIE));
}

export async function GET(req: Request) {
  const adminUrl = new URL("/admin", req.url);
  const session = await requireSession(req);
  if (!session) return NextResponse.redirect(adminUrl);

  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookies = parseCookies(req.headers.get("cookie"));
  const expectedState = cookies.get(OAUTH_STATE_COOKIE);

  const fail = (reason: string) => {
    adminUrl.searchParams.set("youtube", "error");
    adminUrl.searchParams.set("reason", reason);
    const res = NextResponse.redirect(adminUrl);
    res.headers.set(
      "Set-Cookie",
      `${OAUTH_STATE_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
    );
    return res;
  };

  if (!code || !state || state !== expectedState) {
    return fail("state_mismatch");
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) {
    return fail("not_configured");
  }

  const tokenRes = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });

  if (!tokenRes.ok) return fail("token_exchange");
  const tokens = (await tokenRes.json()) as {
    refresh_token?: string;
    access_token?: string;
    expires_in?: number;
    scope?: string;
  };

  // Google only returns a refresh token on first consent (prompt=consent
  // should force it, but guard anyway).
  if (!tokens.refresh_token) return fail("no_refresh_token");

  await setTokens({
    refreshToken: tokens.refresh_token,
    accessToken: tokens.access_token,
    expiresAt: tokens.expires_in
      ? Date.now() + tokens.expires_in * 1000
      : undefined,
    scope: tokens.scope,
  });

  adminUrl.searchParams.set("youtube", "connected");
  const res = NextResponse.redirect(adminUrl);
  res.headers.set(
    "Set-Cookie",
    `${OAUTH_STATE_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
  );
  return res;
}
