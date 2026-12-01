import { randomUUID } from "node:crypto";
import { clearChat, deleteMessage, pushMessage } from "./chatBus";
import type { ChatMessage } from "./types";

const MAX_TEXT_LENGTH = 300;
const SEEN_IDS_LIMIT = 2000;
const HIDE_COMMANDS = process.env.CHAT_HIDE_COMMANDS === "true";

interface PipelineState {
  seenIds: Set<string>;
}

const g = globalThis as unknown as { __chatOverlayPipeline?: PipelineState };
if (!g.__chatOverlayPipeline) {
  g.__chatOverlayPipeline = { seenIds: new Set() };
}
const state = g.__chatOverlayPipeline;

function isControlChar(codePoint: number): boolean {
  return codePoint < 32 || (codePoint >= 127 && codePoint <= 159);
}

function sanitizeText(text: string): string {
  let cleaned = "";
  for (const ch of text) {
    if (!isControlChar(ch.codePointAt(0) ?? 0)) cleaned += ch;
  }
  return cleaned.trim().slice(0, MAX_TEXT_LENGTH);
}

/**
 * Single entry point for every chat source. Sources call this instead of
 * touching the bus directly. Returns true if the message was accepted.
 */
export function ingestMessage(raw: ChatMessage): boolean {
  if (!raw || typeof raw !== "object") return false;

  const text = sanitizeText(typeof raw.text === "string" ? raw.text : "");
  if (!text && !["gift", "membership", "milestone", "sticker"].includes(raw.kind ?? raw.type)) return false;
  if (HIDE_COMMANDS && text.startsWith("!")) return false;

  const id =
    typeof raw.id === "string" && raw.id.length > 0 ? raw.id : randomUUID();
  if (state.seenIds.has(id)) return false;
  if (state.seenIds.size >= SEEN_IDS_LIMIT) state.seenIds.clear();
  state.seenIds.add(id);

  pushMessage({
    ...raw,
    id,
    text,
    timestamp:
      typeof raw.timestamp === "number" && Number.isFinite(raw.timestamp)
        ? raw.timestamp
        : Date.now(),
  });
  return true;
}

/** Passthrough for sources that need to remove a message (e.g. mock deletes). */
export function ingestDelete(id: string): void {
  if (typeof id === "string" && id.length > 0) deleteMessage(id);
}

/** Passthrough for sources/dev tools that need to clear the chat. */
export function ingestClear(): void {
  clearChat();
}
