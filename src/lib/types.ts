export type ChatKind = "text" | "superchat" | "sticker" | "membership" | "milestone" | "gift" | "system";
export interface ChatMessage {
  id: string;
  type: ChatKind | "member";
  kind?: ChatKind;
  author: {
    name: string;
    authorId?: string;
    avatarUrl?: string;
    isMod: boolean;
    isMember: boolean;
    isOwner: boolean;
    isVerified?: boolean;
    color?: string;
  };
  text: string;
  emojis?: string[];
  stickerUrl?: string;
  superchat?: { amountDisplay: string; amountMicros: number; currency: string; tier: number; color: string };
  amount?: string;
  amountValue?: number;
  currency?: string;
  tier?: number;
  timestamp: number;
}

export type ChatEvent =
  | { kind: "message"; message: ChatMessage }
  | { kind: "delete"; id: string }
  | { kind: "clear" };

export interface ChatSource {
  start(): void;
  stop(): void;
}
