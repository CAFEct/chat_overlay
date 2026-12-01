import type { ChatSource } from "./types";
import { createMockSource } from "./sources/mock";

const g = globalThis as unknown as { __chatOverlaySource?: ChatSource };

/**
 * Starts the configured chat source exactly once per server process.
 * CHAT_SOURCE=mock (default). Other sources are placeholders for now.
 */
export function startSource(): ChatSource {
  if (g.__chatOverlaySource) return g.__chatOverlaySource;

  const kind = process.env.CHAT_SOURCE ?? "mock";
  switch (kind) {
    case "mock":
      g.__chatOverlaySource = createMockSource();
      break;
    case "youtube":
      // YouTube chat is driven by lib/chatPoller.ts (started from
      // instrumentation.ts), not by a ChatSource. No-op here.
      g.__chatOverlaySource = { start() {}, stop() {} };
      break;
    default:
      throw new Error(`Unknown CHAT_SOURCE: ${kind}`);
  }

  g.__chatOverlaySource.start();
  return g.__chatOverlaySource;
}
