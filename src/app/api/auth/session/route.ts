import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  clearSessionCookieHeader,
  createSessionCookie,
  parseCookies,
  sessionCookieHeader,
  verifyIdToken,
  verifySessionCookie,
} from "@/lib/session";

export async function POST(req: Request) {
  let body: { idToken?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }
  if (!body.idToken) {
    return NextResponse.json({ error: "missing idToken" }, { status: 400 });
  }

  const session = await verifyIdToken(body.idToken);
  if (!session) {
    // Covers both invalid tokens and non-owner accounts.
    return NextResponse.json(
      { error: "This account is not allowed." },
      { status: 403 },
    );
  }

  const cookie = await createSessionCookie(body.idToken);
  const res = NextResponse.json({ ok: true, email: session.email ?? null });
  res.headers.set(
    "Set-Cookie",
    sessionCookieHeader(cookie, 5 * 24 * 60 * 60),
  );
  return res;
}

export async function GET(req: Request) {
  const cookies = parseCookies(req.headers.get("cookie"));
  const session = await verifySessionCookie(cookies.get(SESSION_COOKIE));
  if (!session) {
    return NextResponse.json({ authenticated: false });
  }
  return NextResponse.json({
    authenticated: true,
    email: session.email ?? null,
    uid: session.uid,
  });
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.headers.set("Set-Cookie", clearSessionCookieHeader());
  return res;
}
