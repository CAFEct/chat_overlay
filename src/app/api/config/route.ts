import { NextResponse } from "next/server";
import { adminDb, firebaseConfigured } from "@/lib/firebase-admin";

const CACHE_MS = 30_000;
let cache: { value: Record<string, unknown>; at: number } | null = null;

function overlayKeyOk(req: Request): boolean {
  const secret = process.env.OVERLAY_SECRET;
  if (!secret) return true;
  const key = new URL(req.url).searchParams.get("key");
  return key === secret;
}

/** Reads settings/overlay { theme, scale, maxMessages } — cached 30s. */
export async function GET(req: Request) {
  if (!overlayKeyOk(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const now = Date.now();
  if (cache && now - cache.at < CACHE_MS) {
    return NextResponse.json(cache.value);
  }
  if (!firebaseConfigured()) {
    return NextResponse.json({ theme: "default", scale: 1, maxMessages: null });
  }
  try {
    const snap = await adminDb().doc("settings/overlay").get();
    const data = (snap.exists ? snap.data() : {}) as Record<string, unknown>;
    const value = {
      theme: typeof data.theme === "string" ? data.theme : "default",
      scale: typeof data.scale === "number" ? data.scale : 1,
      maxMessages:
        typeof data.maxMessages === "number" ? data.maxMessages : null,
    };
    cache = { value, at: now };
    return NextResponse.json(value);
  } catch {
    return NextResponse.json({ theme: "default", scale: 1, maxMessages: null });
  }
}
