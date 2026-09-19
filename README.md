# Hivo Chat

Real-time messaging and 24-hour stories, WhatsApp-style, for iOS, Android, and web.

Hivo Chat is a full-stack monorepo. A **React Native (Expo)** client syncs with a
**Node.js** backend over REST + WebSocket for live chat, presence, typing
indicators, read receipts, reactions, and stories.

| Directory | Package | Stack |
|---|---|---|
| [`client/`](./client/) | Hivo Chat mobile app | Expo SDK 54, React Native 0.81, Expo Router, Clerk, Axios, WebSocket |
| [`server/`](./server/) | Hivo Chat server | Express 5, Mongoose 9, raw `ws`, Clerk JWT, Cloudinary |

## Features

- **Real-time 1-on-1 messaging** — text, image, and video in gradient
  sender/receiver bubbles delivered over a persistent WebSocket.
- **Live chat events** — typing indicators, double-tick read receipts, online
  presence, and message updates stream to open conversations instantly.
- **Rich message actions** — emoji reactions (quick pill + per-person sheet),
  reply with quoted context, edit, delete, copy, and a pinch-to-zoom media
  lightbox.
- **24-hour Stories** — post auto-compressed image/video stories, ring-based
  stories rail, full-screen viewer with progress bars and tap-to-seek, the "seen
  by" list, replies, and story delete. Expired stories auto-purge after 24h.
- **Emoji-smart bubbles** — single-emoji clusters render as large "sticker"
  glyphs (grapheme/ZWJ-safe).
- **Conversations** — unread badges, search filter, pull-to-refresh,
  long-press to delete.
- **User search & discovery** — debounced find by name/handle, start a chat from
  any profile.
- **Profile editing** — name/handle/bio, avatar upload, online/last-seen status.
- **Auth** — Clerk-powered sessions (password + email-code MFA / sign-up
  verification), tokens passed securely over a WS subprotocol (never in URLs).

## Architecture

```
┌─────────────────────────────┐        REST (Axios, Bearer JWT)         ┌──────────────────────────────┐
│         client/             │ ──────────────────────────────────────▶ │         server/              │
│  React Native / Expo app    │                                         │  Express 5 API (/api/*)      │
│  Expo Router · Clerk ·      │ ──◀─────────────────────────────────── ─│  Clerk JWT auth (lazy user)   │
│  AppContext global state    │       JSON { success, ... }             │  Multer + ffprobe validation  │
└─────────────┬───────────────┘                                         │  Cloudinary uploads          │
              │                                                         └──────────────┬───────────────┘
              │ WebSocket (ws://…/ws)                                                MongoDB
              │ token-as-subprotocol · auto-reconnect + resync               (users · conversations
              │ messages/typing/read/presence/reactions/stories             · messages · stories)
              └──────────────────────────────▶  server/socket/socketManager.ts
```

- **REST** carries all mutations; the server is the single source of truth.
- **WebSocket** pushes realtime events to the online participants of a
  conversation. Client-sent `message` events are deliberately ignored on the
  server — messages can only be created via the REST endpoint, preventing forged
  payloads.
- **Reconnect + resync** — the client reconnects with exponential backoff and,
  on `open`, refetches stories and conversations to close any gap from events
  missed while offline.

## Repository structure

```
hivo-chat/
├─ client/                        # Expo / React Native app
│  ├─ app/                        #   Expo Router screens
│  │  ├─ _layout.tsx              #     Root layout: Clerk → provider → stack + WS bootstrap
│  │  ├─ (auth)/index.tsx         #     Sign in / sign up / MFA
│  │  ├─ (tabs)/                  #     Messages · Search · Profile tabs
│  │  ├─ chat/[id].tsx            #     Chat screen
│  │  └─ profile/[id].tsx         #     User profile + start chat
│  ├─ components/                 #   Avatar, Bubble, ConvoItem, StoriesBar, StoryViewer, …
│  ├─ context/AppContext.tsx      #   Global state + Axios + WebSocket
│  ├─ constants/                  #   config.ts (API/WS URLs), Colors.ts (theme)
│  ├─ types/index.ts              #   Shared TS types for models and WS events
│  ├─ utils/                      #   Media validation, emoji, time, Cloudinary URL helpers
│  └─ assets/                     #   Brand images + per-screen *.styles.ts modules
└─ server/                        # Node.js / TypeScript backend
   ├─ src/
   │  ├─ server.ts                #   Express app, middleware, rate limits, routes, WS mount
   │  ├─ config/                  #   db.ts, cloudinary.ts
   │  ├─ middlewares/             #   auth.middleware.ts (Clerk JWT), upload.middleware.ts
   │  ├─ controllers/             #   user / message / story controllers
   │  ├─ models/                  #   user / conversation / message / story Mongoose models
   │  ├─ routes/                  #   /api/users · /api/messages · /api/stories
   │  └─ socket/socketManager.ts  #   Raw ws server: presence, typing, realtime broadcasts
   └─ scripts/migrate-conversations.ts   #   One-off fix for the legacy participants index
```

## Getting started

### Prerequisites

- **Node.js 18+** and npm
- **MongoDB** (local instance or Atlas URI)
- A **Clerk** application — keys from <https://dashboard.clerk.com>
- A **Cloudinary** account — keys from <https://cloudinary.com>

### 1. Start the server

```bash
cd server
cp .env.example .env      # fill in MONGODB_URI, CLERK_*, CLOUDINARY_*
npm install
npm run dev               # or: npm run dev:watch
```

See [`server/README.md`](./server/README.md) for full details.

### 2. Start the client

```bash
cd client
cp .env.example .env      # fill in EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY + EXPO_PUBLIC_API_URL
npm install
npx expo start            # then open in Expo Go / simulator / dev build
```

**Point `EXPO_PUBLIC_API_URL` at your machine's LAN IP** (e.g.
`http://192.168.1.4:3000`) for physical devices, `http://10.0.2.2:3000` for the
Android emulator, or `http://localhost:3000` for the iOS simulator/web. The
WebSocket URL is derived automatically (`http` → `ws`), so the two can never
drift.

See [`client/README.md`](./client/README.md) for full details.

## Environment variables

### `server/.env`

| Variable | Purpose |
|---|---|
| `PORT` | HTTP port (defaults to `3000` in the example, `3001` in code) |
| `NODE_ENV` | `development` / `production` (controls error verbosity) |
| `MONGODB_URI` | MongoDB connection string |
| `CLERK_PUBLISHABLE_KEY` | Clerk frontend key |
| `CLERK_SECRET_KEY` | Clerk backend key (REST JWT verify + WebSocket token verify) |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary account name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |
| `CLIENT_ORIGINS` | Comma-separated allowed browser origins (`*` in dev; native apps are always allowed) |

### `client/.env`

| Variable | Purpose |
|---|---|
| `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk application publishable key |
| `EXPO_PUBLIC_API_URL` | Backend REST base URL; WS URL derived from it |

## API overview

All `/api/*` routes require `Authorization: Bearer <Clerk JWT>` and return
`{ success, ... }`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/` | Health check |
| GET | `/api/users` · `/api/users/search?query=` | List / search users |
| GET | `/api/users/profile` · `PUT /api/users/profile` | Get / update own profile |
| GET | `/api/users/:id` | Public profile |
| GET | `/api/messages/conversations` · `/with/:userId` | List conversations / get-or-create with a user |
| GET | `/api/messages/conversations/:id/messages` | Paginated history (marks read) |
| POST | `/api/messages/send` | Send text/image/video message (multipart) |
| POST | `/api/messages/conversations/:id/read` | Mark messages read |
| PUT/DELETE | `/api/messages/conversations/:id/messages/:mid` | Edit / delete a message |
| DELETE | `/api/messages/conversations/:id` | Delete conversation + messages |
| POST | `/api/messages/:mid/reactions` | Toggle emoji reaction |
| GET/POST/DELETE | `/api/stories` | Story feed / create / delete |
| POST | `/api/stories/:id/seen` | Mark story seen |

See [`server/README.md`](./server/README.md) for the full WebSocket event table.

## Scripts

| Package | Command | Purpose |
|---|---|---|
| server | `npm run dev` | Run with nodemon + tsx (hot reload) |
| server | `npm run dev:watch` | Run with `tsx watch` |
| server | `npm run build` · `npm start` | Build to `dist/` · run compiled server |
| server | `npx tsx scripts/migrate-conversations.ts` | One-off legacy index migration |
| client | `npx expo start` | Start Metro dev server |
| client | `npx expo run:ios` / `run:android` | Native dev build |
| client | `npm run lint` | ESLint (expo config) |

## Notable design & security decisions

- **Server-authoritative messaging** — clients can't push `message` events over
  the socket; all sends go through REST and are broadcast server-side.
- **JWT never in URL logs** — the WebSocket auth token travels in the
  `Sec-WebSocket-Protocol` subprotocol header, not the query string.
- **Conversation uniqueness** — a deterministic `participantsKey` guarantees one
  conversation per user pair, with E11000-safe creation.
- **Media rules & cleanup** — uploads are validated by MIME + size (images ≤5MB,
  chat videos ≤50MB/60s, story videos ≤30MB/30s) and ffprobe; Cloudinary assets
  are destroyed when messages/stories/conversations are deleted.
- **Rate limiting** — 120 req/min global API limit, 20 req/min on sends/stories;
  CORS origin whitelist via `CLIENT_ORIGINS`; Helmet security headers.

## License

ISC