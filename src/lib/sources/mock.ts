import { randomInt, randomUUID } from "node:crypto";
import { ingestDelete, ingestMessage } from "../pipeline";
import type { ChatSource } from "../types";

interface MockAuthor {
  id: string;
  name: string;
  isMod: boolean;
  isMember: boolean;
  isOwner: boolean;
  color: string;
}

const AUTHORS: MockAuthor[] = [
  { id: "author-gabriel", name: "Gabriel", isMod: false, isMember: false, isOwner: true, color: "#f5c542" },
  { id: "author-mod-br", name: "ModsModerator", isMod: true, isMember: true, isOwner: false, color: "#4da3ff" },
  { id: "author-luna-mod", name: "LunaMod", isMod: true, isMember: false, isOwner: false, color: "#4da3ff" },
  { id: "author-tech-br", name: "TechMember_BR", isMod: false, isMember: true, isOwner: false, color: "#9b6bff" },
  { id: "author-pixel", name: "PixelRider", isMod: false, isMember: true, isOwner: false, color: "#9b6bff" },
  { id: "author-ana", name: "Ana_VIEWER", isMod: false, isMember: false, isOwner: false, color: "#8b93a7" },
  { id: "author-joao", name: "joaozinho_ttv", isMod: false, isMember: false, isOwner: false, color: "#8b93a7" },
  { id: "author-fan99", name: "StreamFan99", isMod: false, isMember: true, isOwner: false, color: "#9b6bff" },
  { id: "author-noite", name: "NoiteAdentro", isMod: false, isMember: false, isOwner: false, color: "#8b93a7" },
  { id: "author-retro", name: "RetroGamerPT", isMod: false, isMember: false, isOwner: false, color: "#8b93a7" },
];

function toAuthor(a: MockAuthor) {
  return {
    name: a.name,
    authorId: a.id,
    avatarUrl: avatarUrl(a),
    isMod: a.isMod,
    isMember: a.isMember,
    isOwner: a.isOwner,
  };
}

const TEXTS: string[] = [
  "salve galera!",
  "bora la",
  "esse jogo ta insano",
  "lol",
  "primeira vez aqui, o conteudo ta muito bom",
  "como faz pra entrar no discord?",
  "alguem mais vendo da europa?",
  "gg",
  "que partida foi essa ontem",
  "o chat ta muito ativo hoje",
  "mandei um pix errado kkkk",
  "alguem tem o link da playlist?",
  "isso ai!, show de bola",
  "opa, cheguei agora",
  "esse setup do gabriel e muito bom",
  "ta lagando pra vcs tb?",
  "bora Ranked?",
  "a musica do inicio e qual?",
  "kkkkkkkkkk",
  "nice play!",
  "esse mapa e lindo demais",
  "primeiro superchat da noite, parabens stream",
  "aqui do japao, boa noite!",
  "alguem sabe quando sai o proximo video?",
  "o overlay novo ficou lindo, manda um salve pro dev",
  "estou ha 3 horas assistindo sem piscar",
  "isso me lembrou os tempos de escola, saudadess",
  "alguem mais acha que o personagem X ta quebrado?",
  "MOD: lembrem-se de manter o respeito no chat",
  "quando vai ter pizza de novo?",
  "a narração do jogo em portugues e tao boa",
  "esse é o melhor live do youtube, sem",
  "alguem fez teorias sobre o enredo?",
  "minha avó tambem assiste essa live, ela ama",
  "gastei todas as moedas no gacha e nao saiu nada kkk",
  "o que acontece se o chat atingir 100k mensagens?",
  "sou novo aqui, como funciona o membro do canal?",
  "alguem tem print daquela jogada impossivel?",
  "stream de 8 horas e ainda ta engracado, respeita",
  "a parte do tutorial foi a melhor parte",
  "será que vamos ver o skin novo hoje?",
  "to assistindo enquanto trabalho, vida de adulto",
  "alguem mais ouvindo aquela musica de fundo?",
  "o delay ta uns 15 segundos pra mim",
  "primeira live que assisto ao vivo, que experiencia",
  "isso ai é brasil puro",
  "alguem sabe se vai ter giveaway hoje?",
  "o gato do gabriel apareceu na cam kkkk",
  "melhor live de segunda feira, anota ai",
  "quem mais ta no level 50 do chat?",
  "aquela clip vai bombar no tiktok",
  "alguem pode me explicar aquela mecanica de novo?",
  "parabens pelo marco de seguidores!",
  "to torcendo muito pra ganhar essa partida",
  "alguem mais notou que o chat muda de cor as vezes?",
];

const LONG_TEXT =
  "gente, preciso desabafar: eu tava no trabalho hoje e o chefe falou que ia ter live mais cedo, ai eu simplesmente nao consegui focar em mais nada. cheguei em casa correndo, abri o stream e agora to aqui ha quarenta minutos sem parar. esse conteudo e simplesmente viciante, cada minuto e uma surpresa nova. continuem assim, voces sao incriveis";

function initials(name: string): string {
  return name
    .replace(/[^a-zA-ZÀ-ÿ ]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

function avatarUrl(author: MockAuthor): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64">` +
    `<circle cx="32" cy="32" r="32" fill="${author.color}"/>` +
    `<text x="32" y="41" font-family="sans-serif" font-size="26" ` +
    `fill="#0b0b12" text-anchor="middle">${initials(author.name) || "?"}</text>` +
    `</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function pick<T>(arr: readonly T[]): T {
  return arr[randomInt(arr.length)];
}

export function createMockSource(): ChatSource {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running = false;
  const recentIds: string[] = [];

  const remember = (id: string) => {
    recentIds.push(id);
    if (recentIds.length > 30) recentIds.shift();
  };

  const sendDelete = () => {
    if (recentIds.length === 0) return;
    const idx = randomInt(recentIds.length);
    const id = recentIds.splice(idx, 1)[0];
    ingestDelete(id);
  };

  const send = () => {
    if (!running) return;
    const author = pick(AUTHORS);
    const roll = Math.random();
    const id = randomUUID();

    if (roll < 0.04) {
      const tier = pick([1, 3, 5, 7, 9]);
      const amount = `R$ ${randomInt(2, 60)},${String(randomInt(0, 99)).padStart(2, "0")}`;
      ingestMessage({
        id,
        type: "superchat",
        kind: "superchat",
        author: toAuthor(author),
        text: Math.random() < 0.12 ? LONG_TEXT : pick(TEXTS),
        amount,
        tier,
        superchat: { amountDisplay: amount, amountMicros: 0, currency: "BRL", tier, color: ({1:"#397bff",3:"#18c998",5:"#ffad32",7:"#ef3948",9:"#bf1939"} as Record<number,string>)[tier] },
        timestamp: Date.now(),
      });
      remember(id);
    } else if (roll < 0.065) {
      ingestMessage({
        id,
        type: "membership",
        kind: "membership",
        author: { ...toAuthor(author), isMember: true },
        text: "entrou como membro do canal!",
        timestamp: Date.now(),
      });
      remember(id);
    } else if (roll < 0.075) {
      const eventKind = pick(["sticker", "gift", "milestone"] as const);
      ingestMessage({
        id,
        type: eventKind,
        kind: eventKind,
        author: toAuthor(author),
        text: eventKind === "sticker" ? "✨ Super sticker ✨" : eventKind === "gift" ? "gifted 5 memberships" : "celebrated a 12 month milestone",
        stickerUrl: eventKind === "sticker" ? "/imgs/member.png" : undefined,
        timestamp: Date.now(),
      });
      remember(id);
    } else if (roll < 0.095) {
      ingestMessage({
        id,
        type: "system",
        kind: "system",
        author: { name: "Sistema", isMod: false, isMember: false, isOwner: false },
        text: pick([
          "A live vai comecar em breve...",
          "Lembrete: mantenham o respeito no chat.",
          "Novo marco de seguidores alcancado!",
        ]),
        timestamp: Date.now(),
      });
      remember(id);
    } else {
      const isLong = Math.random() < 0.06;
      ingestMessage({
        id,
        type: "text",
        author: toAuthor(author),
        text: isLong ? LONG_TEXT : pick(TEXTS),
        timestamp: Date.now(),
      });
      remember(id);
    }

    // occasional simulated delete ~ every 8-20 sends
    if (Math.random() < 0.08) sendDelete();

    timer = setTimeout(send, 1000 + randomInt(2000));
  };

  return {
    start() {
      if (running) return;
      running = true;
      timer = setTimeout(send, 800);
    },
    stop() {
      running = false;
      if (timer) clearTimeout(timer);
      timer = null;
    },
  };
}
