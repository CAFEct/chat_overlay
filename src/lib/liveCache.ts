import { adminDb, firebaseConfigured } from "./firebase-admin";
import type { ChatMessage } from "./types";
import { detectLive, getAccessToken, getChannelStats, type ChannelStats, type LiveInfo } from "./youtube";

/**
 * Shared state in Firestore so every serverless instance sees the same
 * live-detection result, chat cursor and stats — no duplicated YouTube calls.
 *
 *  cache/liveState   { status, videoId, liveChatId, title, channelTitle, checkedAt, error? }
 *  cache/chatState   { nextPageToken, pollingIntervalMillis, lastPollAt }
 *  cache/stats       { data, checkedAt }
 */

const LIVE_DOC = "cache/liveState";
const CHAT_DOC = "cache/chatState";
const STATS_DOC = "cache/stats";

const LIVE_TTL_LIVE_MS = 150_000; // re-detect every ~2.5 min while live
const LIVE_TTL_OFFLINE_MS = 30_000; // re-detect every 30s while offline
const LOCK_MS = 8_000; // don't stampede: wait this long before another instance re-checks
const STATS_TTL_MS = 20_000;
const RECENT_MAX = 50;
const RECENT_WRITE_THROTTLE_MS = 2_000;

export interface LiveStatus extends LiveInfo {
  checkedAt: number;
  error?: string;
}

export interface ChatCursor {
  nextPageToken?: string;
  pollingIntervalMillis?: number;
  lastPollAt?: number;
}

async function readDoc<T>(path: string): Promise<T | null> {
  try {
    const snap = await adminDb().doc(path).get();
    return snap.exists ? (snap.data() as T) : null;
  } catch {
    return null; // Firestore unavailable — callers degrade gracefully
  }
}

async function writeDoc(path: string, data: Record<string, unknown>, merge = true) {
  await adminDb().doc(path).set(data, { merge });
}

/* ------------------------------------------------------------------ */
/* Live detection                                                      */
/* ------------------------------------------------------------------ */

export async function getLiveStatus(): Promise<LiveStatus> {
  if (!firebaseConfigured()) {
    return { status: "offline", checkedAt: Date.now() };
  }
  const doc = await readDoc<LiveStatus & { status?: string }>(LIVE_DOC);
  const now = Date.now();

  if (doc?.checkedAt) {
    const ttl = doc.status === "live" ? LIVE_TTL_LIVE_MS : LIVE_TTL_OFFLINE_MS;
    if (now - doc.checkedAt < ttl) return doc as LiveStatus;
    // Another instance checked very recently — serve slightly stale data
    // instead of everyone hitting YouTube at once.
    if (now - doc.checkedAt < LOCK_MS) {
      return { ...(doc as LiveStatus), status: doc.status === "live" ? "live" : "offline" };
    }
  }

  // Claim the check by bumping checkedAt first.
  await writeDoc(LIVE_DOC, { checkedAt: now, status: "checking" });
  try {
    const token = await getAccessToken();
    const live = await detectLive(token);
    const fresh: LiveStatus = {
      status: live.status,
      videoId: live.videoId,
      liveChatId: live.liveChatId,
      title: live.title,
      channelTitle: live.channelTitle,
      startedAt: live.startedAt,
      checkedAt: Date.now(),
    };
    await writeDoc(LIVE_DOC, fresh as unknown as Record<string, unknown>, false);
    return fresh;
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown";
    await writeDoc(LIVE_DOC, { status: "error", error: message, checkedAt: Date.now() });
    return {
      status: "offline",
      checkedAt: Date.now(),
      error: message,
    };
  }
}

/* ------------------------------------------------------------------ */
/* Chat cursor + rolling buffer                                        */
/* ------------------------------------------------------------------ */

export async function getChatCursor(): Promise<ChatCursor> {
  if (!firebaseConfigured()) return {};
  const doc = await readDoc<ChatCursor>(CHAT_DOC);
  return doc ?? {};
}

let lastRecentWrite = 0;

export async function saveChatCursor(cursor: ChatCursor): Promise<void> {
  if (!firebaseConfigured()) return;
  await writeDoc(CHAT_DOC, cursor as unknown as Record<string, unknown>);
}

/** Throttled append of the last ~50 messages for cross-instance reconnects. */
export async function appendRecentMessages(messages: ChatMessage[]): Promise<void> {
  if (messages.length === 0 || !firebaseConfigured()) return;
  const now = Date.now();
  if (now - lastRecentWrite < RECENT_WRITE_THROTTLE_MS) return;
  lastRecentWrite = now;
  const doc = await readDoc<{ recent?: ChatMessage[] }>(CHAT_DOC);
  const recent = [...(doc?.recent ?? []), ...messages].slice(-RECENT_MAX);
  await writeDoc(CHAT_DOC, { recent });
}

export async function getRecentMessages(): Promise<ChatMessage[]> {
  if (!firebaseConfigured()) return [];
  const doc = await readDoc<{ recent?: ChatMessage[] }>(CHAT_DOC);
  return doc?.recent ?? [];
}

export async function resetChatCursor(): Promise<void> {
  if (!firebaseConfigured()) return;
  await adminDb().doc(CHAT_DOC).set(
    { nextPageToken: null, lastPollAt: null },
    { merge: true },
  );
}

/* ------------------------------------------------------------------ */
/* Stats                                                               */
/* ------------------------------------------------------------------ */

export async function getStatsCached(): Promise<{
  channel?: ChannelStats;
  checkedAt: number;
}> {
  if (!firebaseConfigured()) return { checkedAt: Date.now() };
  const doc = await readDoc<{ data?: { channel?: ChannelStats }; checkedAt: number }>(STATS_DOC);
  const now = Date.now();
  if (doc?.checkedAt && now - doc.checkedAt < STATS_TTL_MS && doc.data) {
    return { channel: doc.data.channel, checkedAt: doc.checkedAt };
  }
  try {
    const token = await getAccessToken();
    const channel = await getChannelStats(token);
    await writeDoc(STATS_DOC, { data: { channel }, checkedAt: now });
    return { channel, checkedAt: now };
  } catch {
    return { checkedAt: now };
  }
}
