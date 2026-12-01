import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const MOCK = /^(1|true|yes|on)$/i.test(process.env.MOCK ?? "");

// Point the Admin SDK at the emulators before any service is used.
if (MOCK) {
  process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
  process.env.FIREBASE_AUTH_EMULATOR_HOST ??= "127.0.0.1:9099";
}

const g = globalThis as unknown as { __firebaseAdminApp?: ReturnType<typeof initializeApp> };

function adminApp() {
  if (!g.__firebaseAdminApp) {
    g.__firebaseAdminApp = getApps()[0] ?? initializeApp({
      projectId:
        process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ??
        process.env.GOOGLE_CLOUD_PROJECT ??
        process.env.GCLOUD_PROJECT ??
        // Emulator-friendly fallback; real Firestore still needs credentials.
        "demo-chat-overlay",
    });
  }
  return g.__firebaseAdminApp;
}

export function adminDb() {
  return getFirestore(adminApp());
}

export function adminAuth() {
  return getAuth(adminApp());
}

export function isMockMode(): boolean {
  return MOCK;
}
