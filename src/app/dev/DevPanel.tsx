"use client";

import { useState } from "react";

const ACTIONS: { label: string; action: string }[] = [
  { label: "Send text", action: "text" },
  { label: "Long message", action: "long" },
  { label: "Superchat", action: "superchat" },
  { label: "Member", action: "member" },
  { label: "System", action: "system" },
  { label: "Delete last", action: "delete" },
  { label: "Clear chat", action: "clear" },
  { label: "Flood 50", action: "flood" },
  { label: "XSS test", action: "xss" },
];

export default function DevPanel() {
  const [customText, setCustomText] = useState("");
  const [status, setStatus] = useState("");

  async function send(action: string, text?: string) {
    const res = await fetch("/api/dev/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, text }),
    });
    const data = await res.json().catch(() => ({}));
    setStatus(
      res.ok
        ? `${action}: ok (buffer ${data.bufferSize ?? "?"})`
        : `${action}: failed (${res.status})`,
    );
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        padding: 24,
        fontFamily: "monospace",
        background: "#111",
        color: "#eee",
      }}
    >
      <h1>Chat Overlay — Dev Panel</h1>
      <p>
        Overlay:{" "}
        <a href="/overlay?debug=1" style={{ color: "#9b6bff" }}>
          /overlay?debug=1
        </a>
      </p>
      <div
        style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "16px 0" }}
      >
        {ACTIONS.map(({ label, action }) => (
          <button key={action} onClick={() => send(action)} style={btn}>
            {label}
          </button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <input
          value={customText}
          onChange={(e) => setCustomText(e.target.value)}
          placeholder="custom message text"
          style={{ ...btn, flex: 1, textAlign: "left" }}
        />
        <button onClick={() => send("text", customText || undefined)} style={btn}>
          Send custom
        </button>
      </div>
      <p style={{ color: "#888" }}>{status}</p>
    </main>
  );
}

const btn: React.CSSProperties = {
  padding: "8px 14px",
  background: "#222",
  color: "#eee",
  border: "1px solid #444",
  borderRadius: 6,
  cursor: "pointer",
  fontFamily: "monospace",
};
