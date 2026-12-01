import { getTokens, setTokens } from "./token-store";

/**
 * YouTube Data API v3 helpers.
 * - Public/metadata calls can use YOUTUBE_API_KEY.
 * - Live chat + "mine" data require the stored OAuth refresh token.
 * Tokens are never logged or returned to clients.
 */

const API_BASE = "https://www.googleapis.com/youtube/v3";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

export class YtError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "YtError";
  }
}

async function ytFetch<T>(
  path: string,
  params: Record<string, string>,
  accessToken?: string,
): Promise<T> {
  const url = new URL(`${API_BASE}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  if (!accessToken) {
    const apiKey = process.env.YOUTUBE_API_KEY;
    if (!apiKey) throw new YtError("YOUTUBE_API_KEY not configured", 500);
    url.searchParams.set("key", apiKey);
  }
  const res = await fetch(url, {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    cache: "no-store",
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    throw new YtError(
      body?.error?.message ?? `YouTube ${path} failed (${res.status})`,
      res.status,
    );
  }
  return (await res.json()) as T;
}

/* ------------------------------------------------------------------ */
/* OAuth access token                                                  */
/* ------------------------------------------------------------------ */

export async function getAccessToken(): Promise<string> {
  const stored = await getTokens();
  if (!stored?.refreshToken) {
    throw new YtError("YouTube account not connected", 401);
  }
  if (
    stored.accessToken &&
    stored.expiresAt &&
    stored.expiresAt - 60_000 > Date.now()
  ) {
    return stored.accessToken;
  }

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      refresh_token: stored.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw new YtError("Token refresh failed", res.status);
  const data = (await res.json()) as {
    access_token: string;
    expires_in: number;
    scope?: string;
  };
  await setTokens({
    ...stored,
    accessToken: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
    scope: data.scope ?? stored.scope,
  });
  return data.access_token;
}

export async function hasYouTubeConnection(): Promise<boolean> {
  const t = await getTokens();
  return Boolean(t?.refreshToken);
}

/* ------------------------------------------------------------------ */
/* Channel / live resolution                                           */
/* ------------------------------------------------------------------ */

export async function resolveChannelId(accessToken: string): Promise<string> {
  const envId = process.env.YOUTUBE_CHANNEL_ID;
  if (envId) return envId;
  const data = await ytFetch<{ items?: { id: string }[] }>(
    "channels",
    { part: "id", mine: "true" },
    accessToken,
  );
  const id = data.items?.[0]?.id;
  if (!id) throw new YtError("No channel found for connected account", 404);
  return id;
}

export interface LiveInfo {
  status: "live" | "offline";
  videoId?: string;
  liveChatId?: string;
  title?: string;
  channelTitle?: string;
  startedAt?: string;
}

export async function detectLive(accessToken: string): Promise<LiveInfo> {
  const channelId = await resolveChannelId(accessToken);
  const search = await ytFetch<{
    items?: { id?: { videoId?: string } }[];
  }>(
    "search",
    {
      part: "id",
      channelId,
      eventType: "live",
      type: "video",
      maxResults: "1",
      fields: "items(id(videoId))",
    },
    accessToken,
  );
  const videoId = search.items?.[0]?.id?.videoId;
  if (!videoId) return { status: "offline" };

  const videos = await ytFetch<{
    items?: {
      id: string;
      snippet?: { title?: string; channelTitle?: string; publishedAt?: string };
      liveStreamingDetails?: { activeLiveChatId?: string };
    }[];
  }>(
    "videos",
    {
      part: "snippet,liveStreamingDetails",
      id: videoId,
      fields:
        "items(id,snippet(title,channelTitle,publishedAt),liveStreamingDetails(activeLiveChatId))",
    },
    accessToken,
  );
  const item = videos.items?.[0];
  const liveChatId = item?.liveStreamingDetails?.activeLiveChatId;
  if (!liveChatId) return { status: "offline", videoId };
  return {
    status: "live",
    videoId,
    liveChatId,
    title: item?.snippet?.title,
    channelTitle: item?.snippet?.channelTitle,
    startedAt: item?.snippet?.publishedAt,
  };
}

/* ------------------------------------------------------------------ */
/* Chat polling                                                        */
/* ------------------------------------------------------------------ */

export interface YtChatAuthor {
  name: string;
  authorId?: string;
  isMod: boolean;
  isMember: boolean;
  isOwner: boolean;
  isVerified?: boolean;
}

export interface YtChatItem {
  id: string;
  kind: "text" | "superchat" | "member" | "system";
  author: YtChatAuthor;
  text: string;
  amount?: string;
  amountValue?: number;
  currency?: string;
  timestamp: number;
}

interface LiveChatMessageResource {
  id: string;
  snippet?: {
    type?: string;
    liveChatId?: string;
    authorChannelId?: { value?: string };
    displayMessage?: unknown;
    publishedAt?: string;
    superChatDetails?: {
      amountMicros?: string;
      currency?: string;
      amountDisplayString?: string;
      tier?: number;
    };
    membershipGiftingDetails?: unknown;
    newSponsorDetails?: { memberLevelName?: string };
    messageDeletedDetails?: unknown;
  };
  authorDetails?: {
    channelId?: string;
    displayName?: string;
    isChatOwner?: boolean;
    isChatModerator?: boolean;
    isChatSponsorMember?: boolean;
  };
}

function displayText(raw: unknown): string {
  if (typeof raw === "string") return raw;
  if (raw && typeof raw === "object" && "runs" in (raw as object)) {
    const runs = (raw as { runs?: { text?: string }[] }).runs;
    if (Array.isArray(runs)) {
      return runs.map((r) => r.text ?? "").join("");
    }
  }
  return "";
}

function mapChatItem(m: LiveChatMessageResource): YtChatItem | null {
  const snip = m.snippet;
  if (!snip || snip.type === "chatEndedEvent" || snip.type === "liveChatEndedEvent") {
    return null;
  }
  const text = displayText(snip.displayMessage).trim();
  const author: YtChatAuthor = {
    name: snip.authorChannelId?.value
      ? (m.authorDetails?.displayName ?? "unknown")
      : (m.authorDetails?.displayName ?? "System"),
    authorId: m.authorDetails?.channelId ?? snip.authorChannelId?.value,
    isMod: Boolean(m.authorDetails?.isChatModerator),
    isMember: Boolean(m.authorDetails?.isChatSponsorMember),
    isOwner: Boolean(m.authorDetails?.isChatOwner),
  };

  const base = {
    id: m.id,
    author,
    text,
    timestamp: snip.publishedAt ? Date.parse(snip.publishedAt) : Date.now(),
  };

  if (snip.type === "superChatEvent" && snip.superChatDetails) {
    const micros = Number(snip.superChatDetails.amountMicros ?? 0);
    const currency = snip.superChatDetails.currency ?? "";
    return {
      ...base,
      kind: "superchat",
      amount: snip.superChatDetails.amountDisplayString,
      amountValue: micros / 1_000_000,
      currency,
      text: text || "Super Chat!",
    };
  }
  if (
    snip.type === "newSponsorEvent" ||
    snip.membershipGiftingDetails ||
    snip.newSponsorDetails
  ) {
    return {
      ...base,
      kind: "member",
      author: { ...author, isMember: true },
      text: text || `${author.name} became a member!`,
    };
  }
  if (snip.type === "textMessageEvent" || snip.type === undefined) {
    if (!text) return null;
    return { ...base, kind: "text" };
  }
  return null;
}

export interface ChatPollResult {
  items: YtChatItem[];
  nextPageToken?: string;
  pollingIntervalMillis?: number;
}

export async function pollLiveChat(
  liveChatId: string,
  accessToken: string,
  pageToken?: string,
): Promise<ChatPollResult> {
  const params: Record<string, string> = {
    liveChatId,
    part: "snippet,authorDetails",
    maxResults: "200",
  };
  if (pageToken) params.pageToken = pageToken;
  const data = await ytFetch<{
    items?: LiveChatMessageResource[];
    nextPageToken?: string;
    pollingIntervalMillis?: number;
  }>("liveChat/messages", params, accessToken);

  const items = (data.items ?? [])
    .map(mapChatItem)
    .filter((i): i is YtChatItem => i !== null);

  return {
    items,
    nextPageToken: data.nextPageToken,
    pollingIntervalMillis: data.pollingIntervalMillis,
  };
}

/* ------------------------------------------------------------------ */
/* Stats                                                               */
/* ------------------------------------------------------------------ */

export interface ChannelStats {
  title?: string;
  subscribers?: number;
  views?: number;
  videoCount?: number;
}

export async function getChannelStats(
  accessToken: string,
): Promise<ChannelStats> {
  const data = await ytFetch<{
    items?: {
      snippet?: { title?: string };
      statistics?: {
        subscriberCount?: string;
        viewCount?: string;
        videoCount?: string;
      };
    }[];
  }>(
    "channels",
    { part: "snippet,statistics", mine: "true" },
    accessToken,
  );
  const item = data.items?.[0];
  return {
    title: item?.snippet?.title,
    subscribers: item?.statistics?.subscriberCount
      ? Number(item.statistics.subscriberCount)
      : undefined,
    views: item?.statistics?.viewCount
      ? Number(item.statistics.viewCount)
      : undefined,
    videoCount: item?.statistics?.videoCount
      ? Number(item.statistics.videoCount)
      : undefined,
  };
}

/** Compact number format for the overlay stats (e.g. 1.2K, 3.4M). */
export function formatCount(n: number | undefined): string {
  if (n === undefined || !Number.isFinite(n)) return "—";
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  if (n < 1_000_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  return `${(n / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B`;
}
