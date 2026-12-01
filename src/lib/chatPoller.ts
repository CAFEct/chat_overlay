import { ingestMessage } from "./pipeline";
import type { ChatMessage } from "./types";
import {
  appendRecentMessages,
  getChatCursor,
  getLiveStatus,
  resetChatCursor,
  saveChatCursor,
} from "./liveCache";
import { getAccessToken, pollLiveChat, YtError, type YtChatItem } from "./youtube";

/**
 * Polls the active YouTube live chat and feeds the pipeline.
 * Driven by a timer inside the Node server (instrumentation.ts).
 * Respects YouTube's pollingIntervalMillis via cache/chatState.
 */

let timer: ReturnType<typeof setInterval> | null = null;
let polling = false;

const TICK_MS = 4_000;

function toChatMessage(item: YtChatItem): ChatMessage {
  return {
    id: item.id,
    type: item.kind ?? "text",
    kind: item.kind ?? "text",
    author: {
      name: item.author.name,
      authorId: item.author.authorId,
      isMod: item.author.isMod,
      isMember: item.author.isMember,
      isOwner: item.author.isOwner,
      isVerified: item.author.isVerified,
    },
    text: item.text,
    emojis: item.emojis,
    stickerUrl: item.stickerUrl,
    superchat: item.superchat,
    amount: item.amount,
    amountValue: item.amountValue,
    currency: item.currency,
    timestamp: item.timestamp,
  };
}

export async function pollOnce(): Promise<void> {
  if (polling) return;
  polling = true;
  try {
    const live = await getLiveStatus();
    if (live.status !== "live" || !live.liveChatId) return;

    const cursor = await getChatCursor();
    const interval = cursor.pollingIntervalMillis ?? 5_000;
    if (
      cursor.lastPollAt &&
      Date.now() - cursor.lastPollAt < interval - 500
    ) {
      return; // YouTube asked us to wait
    }

    const token = await getAccessToken();
    const result = await pollLiveChat(
      live.liveChatId,
      token,
      cursor.nextPageToken,
    );

    const accepted: ChatMessage[] = [];
    for (const item of result.items) {
      const msg = toChatMessage(item);
      if (ingestMessage(msg)) accepted.push(msg);
    }
    if (accepted.length > 0) await appendRecentMessages(accepted);

    await saveChatCursor({
      nextPageToken: result.nextPageToken ?? cursor.nextPageToken,
      pollingIntervalMillis:
        result.pollingIntervalMillis ?? cursor.pollingIntervalMillis,
      lastPollAt: Date.now(),
    });
  } catch (err) {
    if (err instanceof YtError && (err.status === 400 || err.status === 404)) {
      // Stale page token (new broadcast / chat ended) — reset cursor.
      await resetChatCursor().catch(() => {});
      return;
    }
    console.error("[chatPoller]", err instanceof Error ? err.message : err);
  } finally {
    polling = false;
  }
}

export function startChatPoller(): void {
  if (timer) return;
  timer = setInterval(() => {
    pollOnce().catch(() => {});
  }, TICK_MS);
  timer.unref?.();
  void pollOnce();
}

export function stopChatPoller(): void {
  if (timer) clearInterval(timer);
  timer = null;
}
