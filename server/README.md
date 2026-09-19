# Hivo Chat — Server

Realtime chat backend for the Hivo Chat React Native app (see the sibling
[`../client`](../client)). Built with **Express 5**, **Mongoose 9** (MongoDB),
raw **`ws`** WebSockets, **Clerk** JWT authentication, and **Cloudinary** media
storage. Compiled from TypeScript (ESM, NodeNext) to `dist/`.

## Features

- REST API for users, 1-on-1 conversations, messages, and 24h stories
- Raw WebSocket server at `/ws` for presence, typing, read receipts, and
  realtime story/message broadcasts
- Clerk JWT authentication for both REST and WebSocket (token passed as a
  `Sec-WebSocket-Protocol` subprotocol so it never leaks into URL logs)
- Mongoose models with TTL-based story expiry, deterministic conversation
  uniqueness, and soft-deleted messages
- Multer + ffprobe media validation, Cloudinary uploads and on-delete cleanup
- Rate limiting, CORS origin whitelist, and Helmet security headers

## Project structure

```
src/
├─ server.ts                    # Entry point: Express app, middleware, rate limits, routes, WS mount
├─ config/
│  ├─ db.ts                     #   connectDB() via mongoose.connect(MONGODB_URI)
│  └─ cloudinary.ts             #   Lazy Cloudinary config from env
├─ middlewares/
│  ├─ auth.middleware.ts        #   Clerk JWT check + idempotent local User provisioning
│  └─ upload.middleware.ts      #   Multer memory uploads, MIME whitelist, size/duration checks (ffprobe)
├─ controllers/
│  ├─ user.controller.ts        #   User list/search, profile get/update (avatar upload)
│  ├─ message.controller.ts     #   Conversations, send/edit/delete, reactions, read receipts, media
│  └─ story.controller.ts       #   Story CRUD, seen receipts, grouped feed with expiry purge
├─ models/
│  ├─ user.model.ts             #   _id = Clerk id, name, email, handle, avatar, bio, presence fields
│  ├─ conversation.model.ts     #   participants, unique participantsKey, lastMessage ref
│  ├─ message.model.ts          #   text/media, read/deleted/edited, replyTo, reactions Map
│  └─ story.model.ts            #   user ref, mediaUrl/type, viewedBy, 24h TTL expiry
├─ routes/
│  ├─ user.route.ts             #   /api/users
│  ├─ message.routes.ts         #   /api/messages
│  └─ story.routes.ts           #   /api/stories
└─ socket/
   └─ socketManager.ts          #   WebSocket server: presence map, heartbeat, realtime broadcasts
scripts/
└─ migrate-conversations.ts     #   One-off: fix the legacy participants_1 index, backfill participantsKey
```

## Getting started

### Prerequisites

- Node.js 18+, npm
- MongoDB (local or Atlas)
- A Clerk application with `CLERK_SECRET_KEY` / `CLERK_PUBLISHABLE_KEY`
- A Cloudinary account (`CLOUDINARY_CLOUD_NAME` / `_API_KEY` / `_API_SECRET`)

### Install & run

```bash
npm install
cp .env.example .env   # then fill in the values below
npm run dev            # nodemon + tsx (hot reload)
```

### Environment variables

| Variable | Purpose |
|---|---|
| `PORT` | HTTP port (example: `3000`; code defaults to `3001`) |
| `NODE_ENV` | `development` / `production` (controls error message verbosity) |
| `MONGODB_URI` | MongoDB connection string |
| `CLERK_PUBLISHABLE_KEY` | Clerk frontend key |
| `CLERK_SECRET_KEY` | Clerk backend key (JWT verification for REST + WebSocket) |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary account name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |
| `CLIENT_ORIGINS` | Comma-separated allowed browser origins for CORS (`*` in dev; native apps are always allowed) |

### Build & production

```bash
npm run build         # tsc → dist/
npm start             # node dist/server.js
```

## REST API

All `/api/*` endpoints require `Authorization: Bearer <Clerk JWT>` and return
JSON `{ success, ... }`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/` | Health check |
| GET | `/api/users` | List all users except the caller |
| GET | `/api/users/search?query=` | Search users by name/handle (regex-escaped, max 10) |
| GET | `/api/users/profile` | Current user's full profile |
| GET | `/api/users/:id` | Public profile (views, presence, join date) |
| PUT | `/api/users/profile` | Update name/handle/bio, optional `avatar` multipart upload |
| GET | `/api/messages/conversations` | Caller's conversations, sorted by `updatedAt`, populated |
| GET | `/api/messages/conversations/with/:userId` | Get-or-create the 1-on-1 conversation with a user |
| POST | `/api/messages/conversations/:id/read` | Mark unread incoming messages as read |
| GET | `/api/messages/conversations/:id/messages?limit&before` | Paginated history (default 30, max 50) |
| POST | `/api/messages/send` | Send a message (optional multipart `file`, reply-to, forwarded media) |
| DELETE | `/api/messages/conversations/:id` | Delete conversation + all messages/media |
| DELETE | `/api/messages/conversations/:id/messages/:mid` | Soft-delete own message + Cloudinary cleanup |
| PUT | `/api/messages/conversations/:id/messages/:mid` | Edit own message text |
| POST | `/api/messages/:mid/reactions` | Toggle emoji reaction (one emoji per user per message) |
| GET | `/api/stories` | Grouped story feed, purges expired >24h stories/media |
| POST | `/api/stories` | Create a story (multipart `file`; image, or video ≤30s) |
| DELETE | `/api/stories/:id` | Delete own story + Cloudinary cleanup |
| POST | `/api/stories/:id/seen` | Mark a story seen, notify the owner |

## WebSocket events

The raw `ws` server is mounted at path `/ws` on the same HTTP server. The client
offers its Clerk JWT as a `Sec-WebSocket-Protocol` subprotocol; the server
verifies it with `verifyToken` and echoes the protocol back (required for native
clients). Invalid or missing tokens close the connection with code **1008**. A
30-second ping/pong heartbeat terminates dead sockets.

**Presence:** connect → user marked online + `online_status` broadcast; close →
marked offline with `lastSeen` + `online_status` broadcast.

### Client → server

| Event | Payload | Purpose |
|---|---|---|
| `typing` | `{ type, conversationId, isTyping }` | Forward typing indicator to the conversation partner (membership verified server-side) |

> Message delivery is **server-authoritative**: client-sent `message` events are
> deliberately ignored so payloads can't be forged. Messages are only created
> through `POST /api/messages/send`.

### Server → client (conversation scope, never back to the sender)

| Event | Payload | Notes |
|---|---|---|
| `message` | `{ type, payload: <message> }` | New message |
| `read_receipt` | `{ type, payload: { conversationId, messageIds, readAt } }` | Partner read messages |
| `typing` | `{ type, senderId, isTyping }` | Typing indicator |
| `message_deleted` | `{ type, conversationId, messageId, updatedLastMessage }` | Soft-deleted message |
| `message_updated` | `{ type, conversationId, messageId, text, editedAt }` | Edited message |
| `reaction_updated` | `{ type, messageId, reactions }` | Reactions map changed |
| `chat_deleted` | `{ type, conversationId }` | Whole conversation removed |

### Server → client (global / targeted)

| Event | Payload | Scope |
|---|---|---|
| `online_status` | `{ type, userId, isOnline, lastSeen? }` | All online users |
| `user_update` | `{ type, user }` | All online users (profile changed) |
| `story_created` | `{ type, story }` | Conversation partners of the author |
| `story_deleted` | `{ type, storyId, userId }` | Conversation partners of the author |
| `story_seen` | `{ type, storyId, userId, viewedBy, viewer? }` | Story owner only |

## Authentication model

1. Global `clerkMiddleware()` attaches Clerk auth state to every request.
2. `auth.middleware.ts` extracts `userId` from the session; returns **401** if absent.
3. **Lazy provisioning** — if no local `User` exists for that Clerk id, the
   server fetches the profile from Clerk, derives a unique `handle` (lowercased
   alphanumeric with a numeric suffix on collision), and creates the Mongo user.
4. The WebSocket path verifies the token directly with Clerk
   (`verifyToken(token, { secretKey })`); `decoded.sub` becomes the user id.

## Database models

| Model | Key fields | Notes |
|---|---|---|
| **User** | `_id` = Clerk id, `name`, `email` (unique), `handle` (unique), `avatar`, `bio`, `isOnline`, `lastSeen` | `timestamps: true` |
| **Conversation** | `participants`, `participantsKey` (unique), `lastMessage` | Deterministic key = sorted ids joined by `"__"` guarantees one per pair; E11000-safe creation |
| **Message** | `sender`, `receiver`, `conversationId`, `text`, `mediaUrl`, `mediaType`, `read`, `deleted`/`edited`/`editedAt`, `replyTo`, `reactions` (Map) | Soft-delete pattern; `timestamps: true` |
| **Story** | `user`, `mediaUrl`, `mediaType`, `viewedBy` | TTL index (`createdAt` + 86400s) auto-purges after 24h; eager purge in feed endpoint |

## Media rules

| Kind | Limit | Allowed |
|---|---|---|
| Images | ≤ 5MB | JPG, PNG, GIF, WEBP, HEIC/HEIF |
| Chat videos | ≤ 50MB / 60s | MP4, MOV, WebM, M4V |
| Story videos | ≤ 30MB / 30s | MP4, MOV, WebM, M4V |

Violations return **413** (`LIMIT_FILE_SIZE`). Cloudinary `public_id` is rebuilt
from the URL and destroyed on message, story, or conversation deletion so no
assets are orphaned.

## Notable details

- **Rate limits** — 120 req/min on `/api`, plus 20 req/min on
  `/api/messages/send` and `/api/stories`.
- **Migration script** — `npx tsx scripts/migrate-conversations.ts` drops the
  legacy `participants_1` multikey index (which wrongly allowed only one
  conversation per user), backfills `participantsKey`, and creates the correct
  unique `participantsKey_1` index.
- **CORS** — browser origins must be in `CLIENT_ORIGINS`; native apps send no
  `Origin` header and are always allowed.

## License

ISC