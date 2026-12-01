"use client";

import { useState } from "react";
import { signInWithPopup, signOut } from "firebase/auth";
import { getFirebaseAuth, googleProvider } from "@/lib/firebase-client";

const btn: React.CSSProperties = {
  padding: "10px 18px",
  background: "#1a1626",
  color: "#ece7f5",
  border: "1px solid #9b6bff",
  borderRadius: 8,
  cursor: "pointer",
  fontSize: 14,
};

export default function AdminLogin() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function signIn() {
    setBusy(true);
    setError("");
    try {
      const auth = getFirebaseAuth();
      const cred = await signInWithPopup(auth, googleProvider());
      const idToken = await cred.user.getIdToken();
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });
      if (res.ok) {
        window.location.reload();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? "Sign-in failed");
      await signOut(auth); // denied accounts are signed out immediately
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 16,
        fontFamily: "system-ui, sans-serif",
        background: "#0c0a14",
        color: "#ece7f5",
      }}
    >
      <h1>Chat Overlay — Admin</h1>
      <p style={{ color: "#9a94ad" }}>Sign in with the channel owner account.</p>
      <button onClick={signIn} disabled={busy} style={btn}>
        {busy ? "Signing in…" : "Sign in with Google"}
      </button>
      {error && <p style={{ color: "#ff7ec8" }}>{error}</p>}
    </main>
  );
}
