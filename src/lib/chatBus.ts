import { EventEmitter } from "node:events";
import type { ChatEvent, ChatMessage } from "./types";

const MAX_BUFFER = 50;
const MAX_SEEN_IDS = 2000;

interface BusState {
  emitter: EventEmitter;
  buffer: ChatMessage[];
  seenIds: Set<string>;
}

const g = globalThis as unknown as { __chatOverlayBus?: BusState };
if (!g.__chatOverlayBus) {
  g.__chatOverlayBus = {
    emitter: new EventEmitter(),
    buffer: [],
    seenIds: new Set(),
  };
}
const state = g.__chatOverlayBus;
state.emitter.setMaxListeners(0);

export const bus = state.emitter;
export const buffer = state.buffer;

export type { ChatEvent, ChatMessage };

export function pushMessage(message: ChatMessage): void {
  if (state.seenIds.has(message.id)) return;
  state.seenIds.add(message.id);
  if (state.seenIds.size > MAX_SEEN_IDS) state.seenIds.clear();

  state.buffer.push(message);
  if (state.buffer.length > MAX_BUFFER) {
    const dropped = state.buffer.shift();
    if (dropped) state.seenIds.delete(dropped.id);
  }
  bus.emit("event", { kind: "message", message } satisfies ChatEvent);
}

export function deleteMessage(id: string): void {
  const index = state.buffer.findIndex((m) => m.id === id);
  if (index !== -1) state.buffer.splice(index, 1);
  bus.emit("event", { kind: "delete", id } satisfies ChatEvent);
}

export function clearChat(): void {
  state.buffer.length = 0;
  bus.emit("event", { kind: "clear" } satisfies ChatEvent);
}

export function getBuffer(): ChatMessage[] {
  return state.buffer.slice();
}

export function subscribe(listener: (event: ChatEvent) => void): () => void {
  bus.on("event", listener);
  return () => bus.off("event", listener);
}
