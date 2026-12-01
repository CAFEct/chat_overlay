"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface YtStatus {
  connected: boolean;
  email: string | null;
  scope: string | null;
}

const btn: React.CSSProperties = {
  padding: "10px 18px",
  background: "#1a1626",
  color: "#ece7f5",
  border: "1px solid #9b6bff",
  borderRadius: 8,
  cursor: "pointer",
  fontSize: 14,
};
const dangerBtn: React.CSSProperties = {
  ...btn,
  borderColor: "#ff5c5c",
};

export default function AdminPanel({
  email,
  youtube,
  reason,
}: {
  email: string;
  youtube?: string;
  reason?: string;
}) {
  const router = useRouter();
  const [yt, setYt] = useState<YtStatus | null>(null);
  const [notice] = useState(() =>
    youtube === "connected"
      ? "YouTube account connected."
      : youtube === "error"
        ? `YouTube connect failed (${reason ?? "unknown"}).`
        : "",
  );

  const refresh = useCallback(async () => {
    const res = await fetch("/api/auth/google/status");
    if (res.ok) setYt(await res.json());
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/google/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: YtStatus | null) => {
        if (!cancelled && d) setYt(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  async function disconnectYouTube() {
    await fetch("/api/auth/google/disconnect", { method: "POST" });
    await refresh();
  }

  async function signOut() {
    await fetch("/api/auth/session", { method: "DELETE" });
    router.push("/admin");
    router.refresh();
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        padding: 32,
        fontFamily: "system-ui, sans-serif",
        background: "#0c0a14",
        color: "#ece7f5",
        maxWidth: 560,
      }}
    >
      <h1>Chat Overlay — Admin</h1>
      <p style={{ color: "#9a94ad" }}>Signed in as {email}</p>

      <section
        style={{
          marginTop: 24,
          padding: 20,
          border: "1px solid #2a2440",
          borderRadius: 12,
          background: "#14101f",
        }}
      >
        <h2 style={{ fontSize: 16 }}>YouTube account</h2>
        <p style={{ color: "#9a94ad", fontSize: 14 }}>
          {yt === null
            ? "Loading…"
            : yt.connected
              ? `Connected${yt.email ? ` as ${yt.email}` : ""}`
              : "Not connected — required for live chat."}
        </p>
        {notice && <p style={{ color: "#7bd958", fontSize: 14 }}>{notice}</p>}
        <div style={{ display: "flex", gap: 12, marginTop: 12 }}>
          <a href="/api/auth/google/start" style={{ ...btn, textDecoration: "none", display: "inline-block" }}>
            {yt?.connected ? "Reconnect YouTube" : "Connect YouTube"}
          </a>
          {yt?.connected && (
            <button onClick={disconnectYouTube} style={dangerBtn}>
              Disconnect
            </button>
          )}
        </div>
      </section>

      <section
        style={{
          marginTop: 16,
          padding: 20,
          border: "1px solid #2a2440",
          borderRadius: 12,
          background: "#14101f",
          fontSize: 14,
          color: "#9a94ad",
        }}
      >
        <h2 style={{ fontSize: 16, color: "#ece7f5" }}>Overlay</h2>
        <p>
          OBS Browser Source → <code>http://localhost:3000/overlay</code> (or your
          App Hosting URL). Optional params: <code>?max=50&amp;debug=1</code>.
        </p>
      </section>

      <button onClick={signOut} style={{ ...dangerBtn, marginTop: 24 }}>
        Sign out
      </button>
    </main>
  );
}
