import { NextResponse } from "next/server";
import { clearTokens } from "@/lib/token-store";
import {
  SESSION_COOKIE,
  parseCookies,
  verifySessionCookie,
} from "@/lib/session";

export async function POST(req: Request) {
  const cookies = parseCookies(req.headers.get("cookie"));
  const session = await verifySessionCookie(cookies.get(SESSION_COOKIE));
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  await clearTokens();
  return NextResponse.json({ ok: true });
}
