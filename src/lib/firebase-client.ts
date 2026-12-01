import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, connectAuthEmulator, type Auth } from "firebase/auth";

const MOCK = /^(1|true|yes|on)$/i.test(process.env.NEXT_PUBLIC_MOCK ?? process.env.MOCK ?? "");

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;

function firebaseConfig() {
  return {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  };
}

/** Client SDK — ONLY for use in /admin components. */
export function getFirebaseAuth(): Auth {
  if (typeof window === "undefined") {
    throw new Error("firebase client auth is browser-only");
  }
  if (!authInstance) {
    app = getApps()[0] ?? initializeApp(firebaseConfig());
    authInstance = getAuth(app);
    if (MOCK) {
      connectAuthEmulator(authInstance, "http://127.0.0.1:9099", { disableWarnings: true });
    }
  }
  return authInstance;
}

export function googleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.addScope("https://www.googleapis.com/auth/youtube.readonly");
  return provider;
}
