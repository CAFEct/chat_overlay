"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import "./overlay.css";
import "@/styles/theme.css";
import type { ChatEvent, ChatMessage } from "@/lib/types";
import { userColorVar } from "@/lib/userColor";

const DEFAULT_MAX = 50;
const MAX_SEEN_IDS = 2000;

const FRAME_SRC = "/assets/overlay/chat-frame.png";

let warnedMissingFrame = false;

function clampInt(value: string | null, fallback: number, min: number, max: number) {
  const n = value ? Number.parseInt(value, 10) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

const MENTION_PATTERN = /@[\p{L}\p{N}_.-]+/gu;

function renderText(text: string) {
  const parts = text.split(MENTION_PATTERN);
  const mentions = text.match(MENTION_PATTERN) ?? [];
  return parts.map((part, i) => (
    <span key={i}>
      {part}
      {i < mentions.length && <span className="mention">{mentions[i]}</span>}
    </span>
  ));
}

function MessageRow({ message }: { message: ChatMessage }) {
  const nameColor = message.author.isOwner
    ? "var(--user-owner)"
    : userColorVar(message.author.authorId ?? message.author.name);
  return (
    <div className={`msg msg-${message.type}`}>
      <span className="msg-badges" />
      <span className="msg-name" style={{ color: nameColor }}>
        {message.author.name}:
      </span>{" "}
      <span className="msg-text">{renderText(message.text)}</span>
    </div>
  );
}

interface OverlayConfig {
  theme?: string;
  scale?: number;
  maxMessages?: number | null;
}

function OverlayChat() {
  const params = useSearchParams();
  const [config, setConfig] = useState<OverlayConfig | null>(null);
  const debug = params.get("debug") === "1";

  useEffect(() => {
    fetch("/api/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: OverlayConfig | null) => d && setConfig(d))
      .catch(() => {});
  }, []);

  const maxParam = params.get("max");
  const max = clampInt(
    maxParam ?? (config?.maxMessages ? String(config.maxMessages) : null),
    DEFAULT_MAX,
    1,
    500,
  );
  const scaleParam = params.get("scale");
  const scaleParamNum = scaleParam ? Number.parseFloat(scaleParam) : NaN;
  const scale = Number.isFinite(scaleParamNum)
    ? Math.min(3, Math.max(0.25, scaleParamNum))
    : config?.scale && config.scale > 0 && config.scale <= 3
      ? config.scale
      : 1;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<"connecting" | "connected" | "reconnecting">(
    "connecting",
  );
  const [frameMissing, setFrameMissing] = useState(false);
  const seenIds = useRef<Set<string>>(new Set());

  useEffect(() => {
    const source = new EventSource("/api/chat/stream");

    source.onopen = () => setStatus("connected");
    source.onerror = () => setStatus("reconnecting");

    source.onmessage = (event) => {
      let chatEvent: ChatEvent;
      try {
        chatEvent = JSON.parse(event.data) as ChatEvent;
      } catch {
        return;
      }

      if (chatEvent.kind === "clear") {
        seenIds.current.clear();
        setMessages([]);
        return;
      }
      if (chatEvent.kind === "delete") {
        seenIds.current.delete(chatEvent.id);
        setMessages((prev) => prev.filter((m) => m.id !== chatEvent.id));
        return;
      }

      const message = chatEvent.message;
      if (seenIds.current.has(message.id)) return;
      if (seenIds.current.size > MAX_SEEN_IDS) seenIds.current.clear();
      seenIds.current.add(message.id);
      setMessages((prev) => [...prev, message].slice(-max));
    };

    return () => source.close();
  }, [max]);

  return (
    <div className="overlay-root">
      <div
        className="frame-wrap"
        style={{ "--overlay-scale": scale } as React.CSSProperties}
      >
        <div className="chat-backdrop" />
        <div className="chat-window">
          <div className="chat-messages">
            {messages.map((m) => (
              <MessageRow key={m.id} message={m} />
            ))}
          </div>
        </div>
        {frameMissing ? (
          <div className="frame-fallback" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="frame-img"
            src={FRAME_SRC}
            alt=""
            draggable={false}
            onError={() => {
              if (!warnedMissingFrame) {
                warnedMissingFrame = true;
                console.warn(
                  `[chat-overlay] Frame image not found at ${FRAME_SRC}; using CSS fallback.`,
                );
              }
              setFrameMissing(true);
            }}
          />
        )}
      </div>
      {debug && (
        <div className="debug-badge">
          {status} · {messages.length} msgs
        </div>
      )}
    </div>
  );
}

export default function OverlayPage() {
  return (
    <Suspense fallback={null}>
      <OverlayChat />
    </Suspense>
  );
}
