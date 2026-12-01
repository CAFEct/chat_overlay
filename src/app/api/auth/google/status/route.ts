import { NextResponse } from "next/server";
import { getTokens } from "@/lib/token-store";
import {
  SESSION_COOKIE,
  parseCookies,
  verifySessionCookie,
} from "@/lib/session";

export async function GET(req: Request) {
  const cookies = parseCookies(req.headers.get("cookie"));
  const session = await verifySessionCookie(cookies.get(SESSION_COOKIE));
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const tokens = await getTokens();
  // Never return token material — only whether a link exists.
  return NextResponse.json({
    connected: Boolean(tokens?.refreshToken),
    email: tokens?.email ?? null,
    scope: tokens?.scope ?? null,
  });
}
