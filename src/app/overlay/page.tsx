"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import "./overlay.css";
import "@/styles/theme.css";
import type { ChatEvent, ChatMessage } from "@/lib/types";
import { userColorVar } from "@/lib/userColor";
import { SUPERCHAT_DURATIONS, SUPERCHAT_AFTER_EXPIRE, SUPERCHAT_TIER_COLORS } from "@/lib/chat-parser";

const DEFAULT_MAX = 50;
const MAX_SEEN_IDS = 2000;

const FRAME_SRC = "/assets/overlay/chat-frame.png";
let nextSuperchatEntryAt = 0;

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
  const kind = message.kind ?? (message.type === "member" ? "membership" : message.type);
  const badges = [message.author.isOwner && "owner", message.author.isMod && "mod", message.author.isMember && "member"].filter(Boolean).slice(0, 2);
  const badgeIcon = (role: unknown) => {
    if (role === "mod") {
      return (
        <>
          <img
            src="/imgs/mod.png"
            width="24"
            height="24"
            decoding="async"
            alt="Moderator"
            onError={(e) => {
              e.currentTarget.style.display = "none";
              e.currentTarget.parentElement
                ?.querySelector(".mod-fallback")
                ?.classList.add("show");
            }}
          />
          <svg
            className="mod-fallback"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            role="img"
            aria-label="Moderator"
          >
            <path
              fill="#aeb6c4"
              stroke="#f0f4fa"
              d="M12 1 22 5v7c0 5-4 9-10 11C6 21 2 17 2 12V5z"
            />
            <path
              fill="none"
              stroke="#313744"
              strokeWidth="2"
              strokeLinecap="round"
              d="m8 15 6-6m-1-2 2-2 3 3-2 2m-9 7-2 1 1-2"
            />
          </svg>
        </>
      );
    }

    if (role === "member") {
      return (
        <img
          src="/imgs/member.png"
          width="24"
          height="24"
          decoding="async"
          alt="Member"
          onError={(e) => {
            e.currentTarget.style.display = "none";
            e.currentTarget.parentElement
              ?.querySelector(".member-fallback")
              ?.classList.add("show");
          }}
        />
      );
    }

    return (
      <svg
        className="owner-badge"
        width="24"
        height="24"
        viewBox="0 0 24 24"
        role="img"
        aria-label="Owner"
      >
        <path
          fill="#e8bd57"
          stroke="#fff0aa"
          strokeWidth=".8"
          d="M3 18h18l-1.5 3h-15zM4 15 2 6l5 4 5-7 5 7 5-4-2 9z"
        />
        <circle cx="12" cy="13" r="2" fill="#a76cff" />
      </svg>
    );
  };
  const roleBadges = <span className="msg-badges">{badges.map((b) => <span className={`badge badge-${b}`} key={String(b)}>{badgeIcon(b)}{b === "member" && <svg className="member-fallback" width="24" height="24" viewBox="0 0 24 24" role="img" aria-label="Member"><path fill="#087a54" stroke="#9bf1c2" d="M12 1 21 5v7c0 5-4 8-9 11-5-3-9-6-9-11V5z"/><path fill="#c9ffe0" d="m12 5 1.5 4 4 .2-3.1 2.5 1.1 4-3.5-2.2-3.5 2.2 1.1-4-3.1-2.5 4-.2z"/></svg>}</span>)}</span>;
  if (kind === "superchat" && message.superchat) return <SuperChatCard message={message as ChatMessage & { superchat: NonNullable<ChatMessage["superchat"]> }} badges={roleBadges} />;
  if (["membership", "milestone", "gift"].includes(kind)) return <div className="event-banner msg"><span>✦</span><b>{message.author.name} {message.text || (kind === "gift" ? "sent a membership gift" : "became a member")}</b><span>✦</span></div>;
  if (kind === "sticker") return <div className="msg msg-sticker">{roleBadges}<b className="msg-name" style={{ color: nameColor }}>{message.author.name}</b>{message.stickerUrl ? <img src={message.stickerUrl} alt="Super sticker" /> : <span className="msg-text">{message.text}</span>}</div>;
  return <div className={`msg msg-${kind}`} style={{ "--row-delay": "0ms" } as React.CSSProperties} onAnimationEnd={(e) => { if (e.animationName === "msg-in") e.currentTarget.classList.add("animation-done"); }}>
    {roleBadges}<span className="msg-name" style={{ color: nameColor }}>{message.author.name}:</span>{" "}
    <span className="msg-text">{renderText(message.text)}</span>
  </div>;
}

function SuperChatCard({ message, badges }: { message: ChatMessage & { superchat: NonNullable<ChatMessage["superchat"]> }; badges: React.ReactNode }) {
  const [entryDelay] = useState(() => {
    const now = Date.now();
    const startsAt = Math.max(now, nextSuperchatEntryAt);
    nextSuperchatEntryAt = startsAt + 400;
    return startsAt - now;
  });
  const duration = SUPERCHAT_DURATIONS[message.superchat?.tier ?? message.tier ?? 1] ?? 15000;
  const color = message.superchat?.color ?? SUPERCHAT_TIER_COLORS[message.tier ?? 1] ?? "#a76cff";
  const [compact, setCompact] = useState(false);
  const [expiring, setExpiring] = useState(false);
  const [showSparkles, setShowSparkles] = useState(true);
  useEffect(() => { const t = window.setTimeout(() => setShowSparkles(false), entryDelay + 1200); return () => window.clearTimeout(t); }, [entryDelay]);
  useEffect(() => { const t = window.setTimeout(() => { setExpiring(true); window.setTimeout(() => setCompact(true), 340); }, duration + entryDelay); return () => window.clearTimeout(t); }, [duration, entryDelay]);
  if (compact && SUPERCHAT_AFTER_EXPIRE === "remove") return null;
  return <div className={`superchat-card ${expiring && !compact ? "is-expired" : ""} ${compact ? "is-compact" : ""}`} style={{ "--tier-color": color, "--sc-duration": `${duration}ms`, "--entry-delay": `${entryDelay}ms` } as React.CSSProperties} onAnimationEnd={(e) => { if (e.animationName === "sc-entry") e.currentTarget.classList.add("animation-done"); }}>
    <div className="sc-medallion"><span className="sc-gem"/>{showSparkles && <i className="sparkles">{Array.from({length:12},(_,i)=><b key={i} style={{"--spark-x":`${Math.cos(i*Math.PI/6)*26}px`,"--spark-y":`${Math.sin(i*Math.PI/6)*26}px`} as React.CSSProperties}>✦</b>)}</i>}</div>
    <div className="sc-content"><div className="sc-head">{badges}<strong>{message.author.name}</strong><b className="sc-amount">{message.superchat.amountDisplay || message.amount}</b></div><div className="sc-message">{compact ? "Super Chat" : message.text}</div>{!compact && <div className="sc-progress"/>}</div>
  </div>;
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
  const preview = params.get("preview") === "1";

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
  const protectedSuperchats = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    if (!preview) return;
    const author = (name: string, roles: Partial<ChatMessage["author"]> = {}) => ({ name, isMod: false, isOwner: false, isMember: false, ...roles });
    const examples: ChatMessage[] = [
      { id:"pv-text",type:"text",kind:"text",author:author("Viewer"),text:"A regular message in the overlay.",timestamp:Date.now() },
      { id:"pv-member",type:"text",kind:"text",author:author("Member",{isMember:true}),text:"Member badge preview",timestamp:Date.now() },
      { id:"pv-mod",type:"text",kind:"text",author:author("Moderator",{isMod:true}),text:"Moderator badge preview",timestamp:Date.now() },
      { id:"pv-owner",type:"text",kind:"text",author:author("ChannelOwner",{isOwner:true}),text:"Owner badge preview",timestamp:Date.now() },
      { id:"pv-modmem",type:"text",kind:"text",author:author("ModMember",{isMod:true,isMember:true}),text:"Two role badges",timestamp:Date.now() },
      ...[1,3,5,7].map((tier,i)=>({id:`pv-sc-${tier}`,type:"superchat" as const,kind:"superchat" as const,author:author(`Gemer ${i+1}`,{isMember:i===1}),text:`Tier ${tier} contribution`,amount:["R$ 2,00","R$ 10,00","R$ 50,00","R$ 100,00"][i],tier,superchat:{amountDisplay:["R$ 2,00","R$ 10,00","R$ 50,00","R$ 100,00"][i],amountMicros:0,currency:"BRL",tier,color:SUPERCHAT_TIER_COLORS[tier]},timestamp:Date.now()})),
      {id:"pv-long",type:"superchat",kind:"superchat",author:author("LongMessage"),text:"A long super chat message wraps across multiple lines while the gothic frame and gem detail remain crisp. This is the full width content test.",tier:6,superchat:{amountDisplay:"R$ 250,00",amountMicros:0,currency:"BRL",tier:6,color:SUPERCHAT_TIER_COLORS[6]},timestamp:Date.now()},
      {id:"pv-sticker",type:"sticker",kind:"sticker",author:author("StickerFan"),text:"✨ Super sticker ✨",timestamp:Date.now()},
      {id:"pv-newmember",type:"membership",kind:"membership",author:author("NewMember"),text:"became a member!",timestamp:Date.now()},
      {id:"pv-gift",type:"gift",kind:"gift",author:author("GiftGiver"),text:"gifted 5 memberships",timestamp:Date.now()},
      {id:"pv-mile",type:"milestone",kind:"milestone",author:author("VeteranMember"),text:"celebrated a 12 month milestone",timestamp:Date.now()},
    ];
    // URL-driven preview fixtures are seeded after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMessages(examples);
  }, [preview]);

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
        protectedSuperchats.current.clear();
        setMessages([]);
        return;
      }
      if (chatEvent.kind === "delete") {
        seenIds.current.delete(chatEvent.id);
        protectedSuperchats.current.delete(chatEvent.id);
        setMessages((prev) => prev.filter((m) => m.id !== chatEvent.id));
        return;
      }

      const message = chatEvent.message;
      if (preview) return;
      if (seenIds.current.has(message.id)) return;
      if ((message.kind ?? message.type) === "superchat") {
        const tier = message.superchat?.tier ?? message.tier ?? 1;
        protectedSuperchats.current.set(message.id, Date.now() + (SUPERCHAT_DURATIONS[tier] ?? 15000));
      }
      if (seenIds.current.size > MAX_SEEN_IDS) seenIds.current.clear();
      seenIds.current.add(message.id);
      setMessages((prev) => {
        const next = [...prev, message];
        const now = Date.now();
        for (const [id, expires] of protectedSuperchats.current) if (expires <= now) protectedSuperchats.current.delete(id);
        const active = next.filter((m) => (protectedSuperchats.current.get(m.id) ?? 0) > now);
        const regular = next.filter((m) => !active.includes(m)).slice(-max);
        return [...regular, ...active].sort((a,b) => a.timestamp - b.timestamp);
      });
    };

    return () => source.close();
  }, [max, preview]);

  return (
    <div className="overlay-root">
      <link rel="preload" as="image" href="/imgs/mod.png" />
      <link rel="preload" as="image" href="/imgs/member.png" />
      <link rel="preload" as="image" href="/imgs/member.png" />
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
