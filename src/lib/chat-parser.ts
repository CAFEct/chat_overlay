import type { ChatKind, ChatMessage } from "./types";

export const SUPERCHAT_TIER_COLORS: Record<number, string> = {
  1: "#397bff", 2: "#27d8e8", 3: "#18c998", 4: "#d4e342", 5: "#ffad32", 6: "#ff4da6", 7: "#ef3948",
  8: "#d92b43", 9: "#bf1939", 10: "#a90e32", 11: "#890923",
};
export const SUPERCHAT_DURATIONS: Record<number, number> = { 1: 15000, 2: 20000, 3: 25000, 4: 30000, 5: 40000, 6: 50000, 7: 60000, 8: 65000, 9: 70000, 10: 80000, 11: 90000 };
export const SUPERCHAT_AFTER_EXPIRE: "compact" | "remove" = "compact";

type YtRun = { text?: string };
type YtResource = {
  id: string;
  snippet?: { type?: string; superChatDetails?: { amountDisplayString?: string; amountMicros?: string; currency?: string; tier?: number; userComment?: unknown }; displayMessage?: unknown; publishedAt?: string; superStickerDetails?: { highResImage?: { url?: string }; largeImage?: { url?: string } } };
  authorDetails?: { displayName?: string; channelId?: string; isChatModerator?: boolean; isChatOwner?: boolean; isChatSponsor?: boolean; isChatSponsorMember?: boolean; isVerified?: boolean };
};
const textOf = (raw: unknown): string => {
  if (typeof raw === "string") return raw;
  if (raw && typeof raw === "object" && "runs" in raw) {
    const runs = (raw as { runs?: YtRun[] }).runs;
    return Array.isArray(runs) ? runs.map((r) => r.text ?? "").join("") : "";
  }
  return "";
};

export function parseYouTubeChatItem(m: YtResource): ChatMessage | null {
  const s = m.snippet;
  if (!s) return null;
  const a = m.authorDetails ?? {};
  const typeMap: Record<string, ChatKind> = {
    textMessageEvent: "text", superChatEvent: "superchat", superStickerEvent: "sticker", newSponsorEvent: "membership",
    memberMilestoneChatEvent: "milestone", membershipGiftingEvent: "gift", giftMembershipReceivedEvent: "gift",
  };
  const kind = typeMap[s.type ?? ""];
  if (!kind) return null;
  const details = s.superChatDetails ?? {};
  const tier = Math.min(11, Math.max(1, Number(details.tier ?? 1)));
  const raw = kind === "superchat" ? (details.userComment ?? s.displayMessage) : s.displayMessage;
  const msg = textOf(raw).trim();
  const author = { name: a.displayName ?? "System", authorId: a.channelId, isMod: !!a.isChatModerator, isOwner: !!a.isChatOwner, isMember: !!(a.isChatSponsor ?? a.isChatSponsorMember), isVerified: !!a.isVerified };
  return {
    id: m.id, type: kind, kind, author, text: msg || (kind === "superchat" ? "Super Chat!" : kind === "membership" ? "became a member!" : kind === "gift" ? "Membership gift" : ""), emojis: [], timestamp: s.publishedAt ? Date.parse(s.publishedAt) : Date.now(),
    ...(kind === "superchat" ? { amount: details.amountDisplayString ?? "", currency: details.currency ?? "", tier, amountValue: Number(details.amountMicros ?? 0) / 1e6, superchat: { amountDisplay: details.amountDisplayString ?? "", amountMicros: Number(details.amountMicros ?? 0), currency: details.currency ?? "", tier, color: SUPERCHAT_TIER_COLORS[tier] } } : {}),
    ...(kind === "sticker" ? { stickerUrl: s.superStickerDetails?.highResImage?.url ?? s.superStickerDetails?.largeImage?.url ?? "" } : {}),
  };
}
