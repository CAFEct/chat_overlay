import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { bus, getBuffer } from "@/lib/chatBus";
import { ingestClear, ingestDelete, ingestMessage } from "@/lib/pipeline";
import type { ChatMessage } from "@/lib/types";

function devEnabled(): boolean {
  const source = process.env.CHAT_SOURCE ?? "mock";
  return source === "mock" || process.env.NODE_ENV !== "production";
}

const DEV_AUTHOR = {
  name: "DevTester",
  authorId: "dev-tester",
  isMod: true,
  isMember: true,
  isOwner: false,
};

function makeMessage(
  type: ChatMessage["type"],
  text: string,
  extra?: Partial<ChatMessage>,
): ChatMessage {
  return {
    id: randomUUID(),
    type,
    author: { ...DEV_AUTHOR },
    text,
    timestamp: Date.now(),
    ...extra,
  };
}

export async function POST(req: Request) {
  if (!devEnabled()) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  let body: { action?: string; text?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  if (body.action === "stats") {
    const mem = process.memoryUsage();
    return NextResponse.json({
      listeners: bus.listenerCount("event"),
      bufferSize: getBuffer().length,
      rssMB: Math.round(mem.rss / 1024 / 1024),
      heapUsedMB: Math.round(mem.heapUsed / 1024 / 1024),
    });
  }

  switch (body.action) {
    case "text":
      ingestMessage(makeMessage("text", body.text ?? "Mensagem de teste do dev!"));
      break;
    case "long":
      ingestMessage(
        makeMessage(
          "text",
          "Essa e uma mensagem bem longa para testar o comportamento do overlay quando o texto nao cabe em uma linha so. ".repeat(8),
        ),
      );
      break;
    case "superchat":
      ingestMessage(
        makeMessage("superchat", "Superchat de teste!", { amount: "R$ 20,00" }),
      );
      break;
    case "member":
      ingestMessage(makeMessage("member", "entrou como membro do canal!"));
      break;
    case "system":
      ingestMessage(makeMessage("system", "Mensagem de sistema de teste."));
      break;
    case "delete": {
      const buffer = getBuffer();
      const last = buffer[buffer.length - 1];
      if (last) ingestDelete(last.id);
      break;
    }
    case "clear":
      ingestClear();
      break;
    case "flood":
      for (let i = 0; i < 50; i++) {
        ingestMessage(makeMessage("text", `Flood message #${i + 1}`));
      }
      break;
    case "xss":
      ingestMessage(
        makeMessage("text", '<img src=x onerror=alert("XSS")> teste xss'),
      );
      break;
    default:
      return NextResponse.json({ error: "unknown action" }, { status: 400 });
  }

  return NextResponse.json({ ok: true, bufferSize: getBuffer().length });
}
