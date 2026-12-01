# chat-overlay

Custom YouTube live chat overlay for OBS (Browser Source), built with
Next.js (App Router) + TypeScript. Chat pipeline:

```
YouTube Live Chat (OAuth) ─┐
Mock source (dev)        ─┼─> pipeline ─> chatBus (last 50) ─> SSE ─> /overlay ─> OBS
                           ┘        ▲
                            Firestore cache (liveState / chatState / stats)
```

## Stack

- **Next.js 16** App Router, `src/`, `@/*` alias, `cacheComponents` enabled.
- **Transport:** SSE (`/api/chat/stream`), consumed by `EventSource` on `/overlay`.
- **Backend state:** Firestore via `firebase-admin` (server only).
- **Admin auth:** Firebase Auth (Google sign-in) on `/admin` → session cookie
  verified by `firebase-admin`. Firestore security rules deny **all** client
  access — only the Admin SDK touches data.
- **YouTube OAuth:** offline refresh token stored encrypted (AES-256-GCM) in
  Firestore `private/googleToken`.

## Routes

| Route | Purpose |
|---|---|
| `/overlay` | OBS browser source. Params: `?max=`, `?debug=1` |
| `/dev` | Dev test panel (mock mode / non-production only) |
| `/admin` | Owner-only admin (Firebase Google sign-in) |
| `/api/chat/stream` | SSE chat stream (replay + live) |
| `/api/auth/session` | Create/verify/delete admin session cookie |
| `/api/auth/google/start` `/callback` `/status` `/disconnect` | YouTube OAuth flow |
| `/api/stats` | Live status + channel stats (optional `?key=`) |
| `/api/config` | `settings/overlay` doc → `{theme, scale, maxMessages}` |
| `/api/dev/send` | Dev chat injector (mock/non-prod only) |

## Local development

```bash
npm install
cp .env.example .env.local   # fill in values
npm run build && npm start   # or: npm run dev
```

Mock chat (no Firebase needed):

```bash
CHAT_SOURCE=mock npm run dev   # default
```

### Mock mode with Firebase emulators

```bash
npm i -g firebase-tools        # once
MOCK=true CHAT_SOURCE=mock npm run emulators   # Auth :9099, Firestore :8080, UI :4000
MOCK=true npm run dev          # in another terminal
```

`MOCK=true` points `firebase-admin` and the client SDK at the emulators
(`127.0.0.1:8080` / `:9099`). YouTube API calls still hit Google — use
`CHAT_SOURCE=mock` for fully offline chat.

## Firebase setup (manual steps)

1. **Create project**: <https://console.firebase.google.com> → Add project.
2. **Firestore**: Build → Firestore Database → Create database (production
   mode). Deploy rules: `firebase deploy --only firestore:rules` (deny-all is
   already in `firestore.rules`).
3. **Auth**: Build → Authentication → Sign-in method → enable **Google**.
   Add your Gmail as a test user if the provider is in testing mode.
4. **App Hosting**: `firebase apphosting:backends:create` (or console) →
   connect this repo. App Hosting reads `apphosting.yaml`.
5. **Secrets**: create in Secret Manager and grant to the backend's service
   account: `YOUTUBE_API_KEY`, `GOOGLE_CLIENT_SECRET`,
   `TOKEN_ENCRYPTION_KEY` (64 hex chars or base64 of 32 bytes),
   `OVERLAY_SECRET` (optional).
6. **`.firebaserc`**: replace `YOUR_FIREBASE_PROJECT_ID` with your project id.
7. **`NEXT_PUBLIC_FIREBASE_*`**: Project settings → Your apps → Web app →
   copy config into `apphosting.yaml` env values (or `.env.local`).

## Google Cloud / OAuth setup (manual steps)

1. Create OAuth client (Web) in Google Cloud Console with **both** redirect
   URIs authorized:
   - `http://localhost:3000/api/auth/google/callback`
   - `https://<your-app-hosting-domain>/api/auth/google/callback`
2. Enable **YouTube Data API v3**.
3. Set env vars: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
   `GOOGLE_REDIRECT_URI` (one of the above, matching the environment).
4. `YOUTUBE_API_KEY` is used for public metadata; live chat + channel
   resolution use the OAuth token.

## Admin allowlist

Set `ADMIN_EMAIL` and/or `ADMIN_UID` (comma-separated). Sessions for any
other account are denied at sign-in and signed out. If neither is set,
**nobody** can log in (secure default).

## Firestore layout

| Document | Contents |
|---|---|
| `private/googleToken` | AES-256-GCM encrypted OAuth tokens (`TOKEN_ENCRYPTION_KEY`) |
| `cache/liveState` | `{status, videoId, liveChatId, title, channelTitle, checkedAt}` — TTL: 30s offline / ~2.5min live, 8s stampede lock |
| `cache/chatState` | `{nextPageToken, pollingIntervalMillis, lastPollAt, recent[≤50]}` |
| `cache/stats` | channel stats, 20s TTL |
| `settings/overlay` | optional `{theme, scale, maxMessages}` for `/overlay` |

Never log or return token material — `/api/auth/google/status` exposes only
`connected`/`email`/`scope`.

## OBS

Browser Source → `http://localhost:3000/overlay` (or the App Hosting URL).
Suggested size **800×1200**. Optional: `?max=50&debug=1&key=<OVERLAY_SECRET>`.
