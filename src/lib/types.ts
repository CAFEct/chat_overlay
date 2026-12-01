export interface ChatMessage {
  id: string;
  type: "text" | "superchat" | "member" | "system";
  author: {
    name: string;
    authorId?: string;
    avatarUrl?: string;
    isMod: boolean;
    isMember: boolean;
    isOwner: boolean;
  };
  text: string;
  amount?: string;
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
