# Hivo Chat — Client

The Hivo Chat mobile app: real-time messaging and 24-hour stories for iOS,
Android, and web, built with **Expo SDK 54**, **Expo Router**, **Clerk**
authentication, and a REST + WebSocket backend (see the sibling
[`../server`](../server) package).

## Features

- **Real-time 1-on-1 messaging** — text, image, and video in gradient
  sender/receiver bubbles, delivered over a persistent WebSocket.
- **Live chat events** — typing indicators, double-tick read receipts, online
  presence, and edit/delete/reaction updates stream into the open chat instantly.
- **Rich message actions** — emoji reactions (quick pill + per-person reactions
  sheet), reply with quoted context, edit, delete, copy, and a pinch-to-zoom
  media lightbox.
- **24-hour Stories** — post auto-compressed image/video stories, ring-based
  stories rail, full-screen viewer (progress bars, tap-to-seek, pause), "seen
  by" list, replies, and story delete.
- **Emoji-smart bubbles** — single-emoji clusters render as large "sticker"
  glyphs instead of text bubbles.
- **Conversations** — unread badges, read ticks, search filter, pull-to-refresh,
  long-press to delete.
- **User search & discovery** — debounced find by name/handle; start a chat from
  any profile.
- **Profile editing** — name/handle/bio, avatar upload, online/last-seen status,
  graceful sign-out.

## Tech stack

| Area | Choice |
|---|---|
| Framework | React Native 0.81 · React 19 · Expo SDK ~54 |
| Routing | Expo Router (file-based, typed routes, `(auth)` / `(tabs)` groups) |
| Auth | Clerk Expo (password + email-code MFA / sign-up verification) |
| HTTP | Axios with a Bearer-token request interceptor |
| Realtime | WebSocket (token-as-subprotocol, exponential-backoff reconnect + data resync) |
| Animation | react-native-reanimated + gesture-handler, expo-linear-gradient |
| Media | expo-image-picker, expo-image-manipulator, expo-video, expo-image, Cloudinary URLs |
| UX extras | expo-haptics, expo-clipboard, expo-secure-store |
| Icons / Brand | @expo/vector-icons (Ionicons), react-native-svg |

## Project structure

```
app/                        # Expo Router screens
├─ _layout.tsx              #   Root: Clerk → Gesture Handler → Keyboard → AppProvider + Stack + WS bootstrap
├─ +not-found.tsx           #   Styled 404
├─ (auth)/index.tsx         #   Sign in / sign up / MFA verification
├─ (tabs)/                  #   Messages · Search · Profile tab bar
├─ chat/[id].tsx            #   Chat screen (bubbles, reactions, replies, media, lightbox)
└─ profile/[id].tsx         #   Other-user profile + start chat
components/                 # Avatar, Bubble, ConvoItem, StoriesBar, StoryViewer,
                            # EmojiPicker, ReactionsSheet, Lightbox,
                            # ContextActionOverlay, BrandMark, EmptyState
context/AppContext.tsx      # Single global context: auth, API client, WebSocket, all state
constants/
├─ config.ts                # API base URL + WebSocket URL (WS derived from API, http → ws)
└─ Colors.ts                # Shared Material-style theme palette (primary/surface/outline/…)
types/index.ts              # User, Conversation, Message, Story + WS event types
utils/                      # mediaValidation, mediaLimits, isEmojiOnly, formatTime, cloudinaryUrl
assets/                     # Brand svg/images + per-screen *.styles.ts modules
```

There is no separate state store (no Redux/Zustand) — auth, conversations,
messages, stories, users, typing flags, and WebSocket dispatch all live in the
single `AppProvider` in `context/AppContext.tsx`, consumed via `useAppContext()`.
Visual styling is organized as per-screen `*.styles.ts` modules under
`assets/styles/`.

## Getting started

### Prerequisites

- Node.js 18+, npm
- A running Hivo server (see [`../server`](../server)) reachable from your
  device or emulator
- A Clerk application — publishable key from <https://dashboard.clerk.com>

### Install & run

```bash
npm install
cp .env.example .env   # then fill in the values below
npx expo start
```

Then open with **Expo Go**, an iOS simulator, an Android emulator, or a
development build.

### Environment variables

| Variable | Purpose |
|---|---|
| `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk application publishable key |
| `EXPO_PUBLIC_API_URL` | Backend REST base URL |

**Choosing `EXPO_PUBLIC_API_URL`:**

- Physical device → your machine's LAN IP, e.g. `http://192.168.1.4:3000`
- Android emulator → `http://10.0.2.2:3000`
- iOS simulator / web → `http://localhost:3000`

The WebSocket URL is derived automatically from the API URL
(`http` → `ws`, `https` → `wss`) in `constants/config.ts`, so the two never
drift.

## How it works

**Auth** — Clerk owns sessions. The app maps the signed-in Clerk user into the
app's own `User` model (name, handle, bio) and attaches the active session token
as a `Bearer` header on every API request via the Axios interceptor in
`context/AppContext.tsx`.

**Server / socket connection** — REST calls go through a shared Axios instance
(`api`). A single persistent WebSocket to `{WS_URL}/ws` authenticates by sending
the Clerk token as a `Sec-WebSocket-Protocol` subprotocol (never in a URL), and
streams live events: `message`, `read_receipt`, `typing`, `online_status`,
`user_update`, `chat_deleted`, `message_deleted`, `message_updated`,
`reaction_updated`, and `story_created` / `story_deleted` / `story_seen`. On
disconnect the client reconnects with exponential backoff, and on `open` it
refetches stories and conversations to reconcile anything missed while offline.

**Sending a message** — sends go through `POST /api/messages/send`; the sender
updates local state optimistically via `pushConversationMessage`, because the
server never echoes a message back to its sender.

## Scripts

| Command | Purpose |
|---|---|
| `npx expo start` | Start the Metro dev server |
| `npx expo run:ios` / `npx expo run:android` | Native development build |
| `npm run lint` | ESLint (expo config) |
| `node scripts/generate-brand-assets.mjs` | Regenerate brand/store icon assets |

## Learn more

- [Expo SDK 54 docs](https://docs.expo.dev/versions/v54.0.0/)
- [Expo Router](https://docs.expo.dev/router/introduction)
- [Clerk for Expo](https://clerk.com/docs/quickstarts/expo)