import { getBuffer, subscribe } from "@/lib/chatBus";
import { getRecentMessages } from "@/lib/liveCache";
import type { ChatEvent, ChatMessage } from "@/lib/types";

export async function GET(req: Request) {
  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let closed = false;

  const cleanup = () => {
    if (closed) return;
    closed = true;
    unsubscribe?.();
    unsubscribe = null;
    if (heartbeat) clearInterval(heartbeat);
    heartbeat = null;
  };

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ChatEvent) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(event)}\n\n`),
          );
        } catch {
          cleanup();
        }
      };

      // Replay buffered messages first so late joiners see recent chat.
      // In youtube mode, also merge the Firestore rolling buffer so a
      // reconnect landing on a different instance still gets history.
      let replay = getBuffer();
      if ((process.env.CHAT_SOURCE ?? "mock") === "youtube") {
        try {
          const recent = await getRecentMessages();
          const byId = new Map<string, ChatMessage>();
          for (const m of [...recent, ...replay]) byId.set(m.id, m);
          replay = [...byId.values()].sort((a, b) => a.timestamp - b.timestamp);
        } catch {
          // Firestore unavailable — fall back to the in-memory buffer.
        }
      }
      for (const message of replay) {
        send({ kind: "message", message });
      }

      unsubscribe = subscribe(send);

      heartbeat = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          cleanup();
        }
      }, 15000);

      req.signal.addEventListener("abort", cleanup, { once: true });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
