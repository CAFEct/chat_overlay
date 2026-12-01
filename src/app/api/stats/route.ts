import { NextResponse } from "next/server";
import { formatCount } from "@/lib/youtube";
import { getLiveStatus, getStatsCached } from "@/lib/liveCache";

function overlayKeyOk(req: Request): boolean {
  const secret = process.env.OVERLAY_SECRET;
  if (!secret) return true;
  const key = new URL(req.url).searchParams.get("key");
  return key === secret;
}

export async function GET(req: Request) {
  if (!overlayKeyOk(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const [live, stats] = await Promise.all([getLiveStatus(), getStatsCached()]);
    return NextResponse.json({
      live: {
        status: live.status,
        title: live.title,
        channelTitle: live.channelTitle,
        videoId: live.videoId,
      },
      channel: stats.channel
        ? {
            title: stats.channel.title,
            subscribers: stats.channel.subscribers,
            subscribersFormatted: formatCount(stats.channel.subscribers),
            views: stats.channel.views,
            viewsFormatted: formatCount(stats.channel.views),
          }
        : null,
    });
  } catch {
    return NextResponse.json({
      live: { status: "offline" },
      channel: null,
    });
  }
}
