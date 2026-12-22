# TurfSync Server

> Production-style, role-based sports turf & court booking REST API built with **Express.js**, **TypeScript (`strict: true`, zero `any`)**, **Prisma ORM v5**, **PostgreSQL (Neon)**, **Google OAuth 2.0**, and **Stripe Sandbox Checkout**.

[![Live API](https://img.shields.io/badge/Live%20API-turfsync--server.vercel.app-000000?logo=vercel)](https://turfsync-server.vercel.app)
[![GitHub](https://img.shields.io/badge/Repo-akashdnet%2Fturfsync--server-181717?logo=github)](https://github.com/akashdnet/turfsync-server)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7%20Strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Prisma](https://img.shields.io/badge/Prisma-5.22-2D3748?logo=prisma)](https://www.prisma.io/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon%2018-4169E1?logo=postgresql&logoColor=white)](https://neon.tech/)
[![Stripe](https://img.shields.io/badge/Payments-Stripe%20Checkout-635BFF?logo=stripe&logoColor=white)](https://stripe.com/)

---

## Live Links & Quick Access

| Resource | URL |
|---|---|
| **Production API** | `https://turfsync-server.vercel.app` |
| **API Base Prefix** | `https://turfsync-server.vercel.app/api/v1` |
| **Health Check** | `GET https://turfsync-server.vercel.app/` → `200 OK` |
| **GitHub Repository** | `https://github.com/akashdnet/turfsync-server` |
| **Frontend App** | *Placeholder — add deployed frontend URL here* |

### Seeded Test Credentials

| Role | Email | Password | Permissions |
|---|---|---|---|
| `ADMIN` | `admin@turfsync.com` | `Admin@123` | Manage users, all turfs/bookings, platform analytics & payments ledger |
| `OWNER` | `owner@turfsync.com` | `Owner@123` | Manage own turfs (Dhaka), approve/complete/cancel own turf bookings |
| `OWNER` | `owner2@turfsync.com` | `Owner@123` | Manage own turfs (Chattogram & Sylhet), isolated from Owner 1's resources |
| `PLAYER` | `player@turfsync.com` | `Player@123` | Browse turfs, book slots, pay via Stripe, cancel/delete own eligible bookings |
| `PLAYER` | `player2@turfsync.com` | `Player@123` | Second player account for verifying ownership & slot-conflict isolation |

---

## Table of Contents

- [Engineering Highlights](#engineering-highlights)
- [Problem Statement & Solution](#problem-statement--solution)
- [Roles & Permissions Matrix](#roles--permissions-matrix)
- [API Integration Guide](#api-integration-guide)
  - [Response & Error Envelope](#response--error-envelope)
  - [Authentication & Token Handling](#authentication--token-handling)
  - [End-to-End Flows (Google OAuth & Stripe Checkout)](#end-to-end-flows-google-oauth--stripe-checkout)
  - [Complete API Reference](#complete-api-reference)
  - [Valid Time Slots & Enums](#valid-time-slots--enums)
  - [Observability Headers](#observability-headers)
- [Architecture & Maintenance](#architecture--maintenance)
  - [Modular Folder Structure](#modular-folder-structure)
  - [Request Pipeline & Booking Lifecycle](#request-pipeline--booking-lifecycle)
  - [Database Schema & Composite Indexes](#database-schema--composite-indexes)
  - [Key System Design & Security Decisions](#key-system-design--security-decisions)
  - [Production Scalability Architecture](#production-scalability-architecture)
  - [Local Setup, Seed & Verification](#local-setup-seed--verification)
  - [How to Add a New Feature Module](#how-to-add-a-new-feature-module)
  - [Deployment Checklist (Vercel)](#deployment-checklist-vercel)

---

## Engineering Highlights

- **Zero-Trust Payment & Booking Engine:** Double-booking prevention and Stripe Checkout session creation execute atomically inside a single `prisma.$transaction`. Booking prices are **always** computed from the database (`turf.pricePerHour`), never from the client body, and payments are confirmed **only** via direct server-side `stripe.checkout.sessions.retrieve()`.
- **Immediate Access Revocation:** Unlike stateless-only JWT implementations, `authGuard` performs a real-time PostgreSQL lookup for `status` and `isDeleted` on every protected request — blocked or soft-deleted users are rejected with `403`/`401` immediately even while holding an unexpired token.
- **Custom Rate Limiting Built from Scratch (Zero 3rd-Party Limiter):** Implemented both **Sliding Window Log** (prevents fixed-window boundary bursts on auth & booking creation) and **Token Bucket with lazy refill** (burst-friendly global protection on `/api/v1`) in strict TypeScript.
- **Cache-Aside TTL Layer:** In-memory `TTLCache` with prefix invalidation on mutations (`turfs:`, `dashboard:`) and `X-Cache: HIT | MISS` headers. Observed drop on `GET /api/v1/turfs` from **248ms (`MISS`) → 1ms (`HIT`)**, and `429` rate-limit rejection in **1ms** without touching the database.
- **Strict Type Safety & Modularity:** `"strict": true` with **zero `any` and zero `@ts-ignore`** across `src/`, `prisma/`, `scripts/`, and `api/`. Follows a clean 4-file modular architecture (`route`, `validation`, `controller`, `service`).
- **Live End-to-End Verification:** Automated suite (`npm run verify:system`) passes **8/8 checks** against both local production build (`dist/server.js`) and live Vercel deployment (`https://turfsync-server.vercel.app`).

---

## Problem Statement & Solution

**Problem:** Amateur sports players struggle to find football, cricket, badminton, and tennis turfs with transparent hourly pricing and instant slot confirmation. Turf owners manage reservations over phone calls, leading to double bookings, lost schedules, and payment disputes.

**Solution:** TurfSync centralizes discovery, hourly slot availability, atomic reservation holds, online Stripe Checkout payments, role-based booking approval workflows, and real-time revenue analytics into a single modular REST API.

> **Unified Domain Glossary:** Code, Prisma models, and routes strictly use **`PLAYER`**, **`OWNER`**, **`ADMIN`**, **`Turf`**, and **`Booking`** (never synonyms like *Customer*, *Vendor*, *Court*, or *Order*).

---

## Roles & Permissions Matrix

| Capability | Public | `PLAYER` | `OWNER` | `ADMIN` |
|---|:---:|:---:|:---:|:---:|
| Browse / Search / Filter / Sort / Paginate Turfs | Yes | Yes | Yes | Yes |
| View Turf Details & Booked/Available Slots | Yes | Yes | Yes | Yes |
| Register / Login (Email+Pass & Google OAuth) | Yes | Yes | Yes | Yes |
| Book a Slot & Pay via Stripe Checkout | No | Yes | No | No |
| View Own Bookings / Cancel Own `PENDING` or `PAID` | No | Yes | No | No |
| Delete Own `PENDING` or `CANCELLED` Booking | No | Yes | No | Yes |
| Create Turf | No | No | Yes | Yes |
| Update / Delete Turf | No | No | Own Only | Any |
| View Incoming Bookings for Own Turfs | No | No | Own Only | All |
| Transition Booking (`PAID → APPROVED → COMPLETED` / `CANCELLED`) | No | Cancel Own | Own Turfs | Any |
| View All Users, Change Role, Block/Unblock, Soft-Delete | No | No | No | Yes |
| View Role-Specific Dashboard Stats & Charts | No | Own Stats | Own Turf Stats | Platform Stats + Payments Ledger |

---

## API Integration Guide

### Base URL & CORS

- **Local:** `http://localhost:5000/api/v1`
- **Production:** `https://turfsync-server.vercel.app/api/v1`
- **Allowed Origins:** `http://localhost:3000` and `CLIENT_URL` (`credentials: true`).

### Response & Error Envelope

Every `/api/v1` endpoint returns a predictable JSON contract via `sendResponse`:

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Turfs retrieved successfully",
  "meta": {
    "page": 1,
    "limit": 6,
    "total": 9,
    "totalPage": 2
  },
  "data": []
}
```

> `meta` is included only on paginated list endpoints.

All errors (Zod validation, Prisma errors, `AppError`, 404, 500) are normalized by `globalErrorHandler`:

```json
{
  "success": false,
  "statusCode": 400,
  "message": "Validation error",
  "errorSources": [
    {
      "path": "bookingDate",
      "message": "Booking date cannot be in the past"
    }
  ]
}
```

Common status codes: `400` Validation / Invalid transition / Self-action blocked · `401` Missing/invalid/expired JWT or deleted user · `403` Blocked user / Insufficient role / Ownership failure · `404` Resource not found · `409` Duplicate email / Double-booked slot · `429` Rate limit exceeded.

> `stack` is returned only when `NODE_ENV=development`.

### Authentication & Token Handling

- Send the JWT on protected endpoints via:
  ```http
  Authorization: Bearer <accessToken>
  ```
- Cookie fallback: `authGuard` also reads `req.cookies.accessToken` if the `Authorization` header is absent.
- Public signup accepts `role: "PLAYER"` (default) or `role: "OWNER"`. Sending `role: "ADMIN"` returns `400`.
- `passwordHash` is **never** returned in any API response.

### End-to-End Flows (Google OAuth & Stripe Checkout)

#### 1. Google OAuth Flow
1. Render Google Identity Services button on the frontend using the public `GOOGLE_CLIENT_ID`.
2. On callback, send the Google-issued `credential` (`idToken`) to the backend:
   ```ts
   const res = await fetch(`${API_URL}/auth/google`, {
     method: 'POST',
     headers: { 'Content-Type': 'application/json' },
     body: JSON.stringify({ idToken: response.credential }),
   });
   const { data } = await res.json();
   // data = { accessToken, user } — same Express JWT format as email/password login
   ```
3. If the email already exists, the backend links `googleId` and preserves the existing user's `role` and history. New Google users default to `role: "PLAYER"`.

#### 2. Booking & Stripe Checkout Flow
1. Fetch slot availability: `GET /api/v1/bookings/slots?turfId=<uuid>&date=YYYY-MM-DD`.
2. Create booking as `PLAYER`:
   ```ts
   const res = await fetch(`${API_URL}/bookings`, {
     method: 'POST',
     headers: {
       'Content-Type': 'application/json',
       Authorization: `Bearer ${accessToken}`,
     },
     body: JSON.stringify({ turfId, bookingDate: '2026-12-25', timeSlot: '18:00-19:00' }),
   });
   const { data } = await res.json();
   // Redirect user to Stripe hosted checkout:
   window.location.href = data.checkoutUrl;
   ```
   - Backend reserves the slot as `PENDING` (held for **15 minutes**) and computes `totalAmount` from DB.
   - If the slot is already booked or held within 15 minutes → `409 Conflict`.
3. Stripe redirects to your frontend:
   - Success: `${CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`
   - Cancel: `${CLIENT_URL}/payment/cancel?booking_id=<bookingId>`
4. On `/payment/success`, call verify-payment with the `PLAYER`'s JWT:
   ```ts
   const res = await fetch(`${API_URL}/bookings/verify-payment`, {
     method: 'POST',
     headers: {
       'Content-Type': 'application/json',
       Authorization: `Bearer ${accessToken}`,
     },
     body: JSON.stringify({ sessionId }),
   });
   ```
   - Safe to retry (idempotent): calling again on an already `PAID`/`APPROVED`/`COMPLETED` booking returns `200`.

### Complete API Reference

#### Health
| Method & Path | Auth | Notes |
|---|---|---|
| `GET /` | Public | Returns `{ success: true, message: "TurfSync API is running" }` |

#### Auth (`/api/v1/auth`)
| Method & Path | Auth & Limiter | Body | Success |
|---|---|---|---|
| `POST /auth/signup` | Public · Sliding Window (`10/min`) | `{ name, email, password, role?: "PLAYER" \| "OWNER" }` | `201` `{ accessToken, user }` |
| `POST /auth/login` | Public · Sliding Window (`10/min`) | `{ email, password }` | `200` `{ accessToken, user }` |
| `POST /auth/google` | Public · Sliding Window (`10/min`) | `{ idToken }` | `200` `{ accessToken, user }` |
| `GET /auth/me` | `PLAYER`, `OWNER`, `ADMIN` | — | `200` `user` |

#### Users (`/api/v1/users`) — Admin Only
| Method & Path | Auth | Query / Body | Success |
|---|---|---|---|
| `GET /users` | `ADMIN` | Query: `search?`, `role?`, `status?`, `page?=1`, `limit?=10` (max `50`) | `200` paginated users + `_count: { turfs, bookings }` |
| `PATCH /users/:id/role` | `ADMIN` | Body: `{ role: "PLAYER" \| "OWNER" \| "ADMIN" }` | `200` updated user *(self-change → `400`)* |
| `PATCH /users/:id/status` | `ADMIN` | Body: `{ status: "ACTIVE" \| "BLOCKED" }` | `200` updated user *(self-block → `400`)* |
| `DELETE /users/:id` | `ADMIN` | — | `200` `{ id }` *(soft-delete; self-delete → `400`)* |

#### Turfs (`/api/v1/turfs`)
| Method & Path | Auth | Query / Body | Success |
|---|---|---|---|
| `GET /turfs` | Public *(Cached 30s)* | Query: `search?`, `sportType?`, `location?`, `minPrice?`, `maxPrice?`, `sortBy?="newest"\|"price_asc"\|"price_desc"`, `page?=1`, `limit?=6` (max `50`) | `200` paginated active turfs + `owner` + `X-Cache` header |
| `GET /turfs/my` | `OWNER`, `ADMIN` | Same query filters as `GET /turfs` | `200` owner's turfs *(includes inactive)* |
| `GET /turfs/:id` | Public | — | `200` turf details + `owner` *(`404` if soft-deleted)* |
| `POST /turfs` | `OWNER`, `ADMIN` | Body: `{ name, location, sportType, pricePerHour (int 100–100000), imageUrl, description }` | `201` created turf *(`ownerId` from JWT)* |
| `PATCH /turfs/:id` | `OWNER` (own), `ADMIN` | Partial create fields + `isActive?: boolean` | `200` updated turf *(invalidates caches)* |
| `DELETE /turfs/:id` | `OWNER` (own), `ADMIN` | — | `200` `{ id }` *(soft-delete, invalidates caches)* |

#### Bookings (`/api/v1/bookings`)
| Method & Path | Auth & Limiter | Query / Body | Success |
|---|---|---|---|
| `GET /bookings/slots` | Public | Query: `turfId` (uuid), `date` (`YYYY-MM-DD`) | `200` `{ allSlots, bookedSlots, availableSlots }` |
| `POST /bookings` | `PLAYER` · Sliding Window (`8/min`) | Body: `{ turfId, bookingDate (YYYY-MM-DD, not past), timeSlot }` | `201` `{ booking, checkoutUrl }` |
| `POST /bookings/verify-payment` | `PLAYER` | Body: `{ sessionId }` | `200` confirmed `PAID` booking *(idempotent)* |
| `GET /bookings/my` | `PLAYER` | Query: `status?`, `paymentStatus?`, `page?=1`, `limit?=10` | `200` paginated player bookings + `turf` |
| `GET /bookings/owner` | `OWNER` | Query: `status?`, `paymentStatus?`, `page?=1`, `limit?=10` | `200` paginated incoming bookings + `player`, `turf` |
| `GET /bookings` | `ADMIN` | Query: `status?`, `paymentStatus?`, `page?=1`, `limit?=10` | `200` paginated platform bookings + `player`, `turf` |
| `PATCH /bookings/:id/status` | `PLAYER`, `OWNER`, `ADMIN` | Body: `{ status: "APPROVED" \| "COMPLETED" \| "CANCELLED" }` | `200` updated booking *(role-checked transitions)* |
| `DELETE /bookings/:id` | `PLAYER` (own), `ADMIN` | — | `200` `{ id }` *(only `PENDING` or `CANCELLED`)* |

#### Dashboard & Payments (`/api/v1/dashboard`)
| Method & Path | Auth | Query | Response Shape |
|---|---|---|---|
| `GET /dashboard/stats` | `PLAYER`, `OWNER`, `ADMIN` *(Cached 30s)* | — | Role-specific real DB stats + `X-Cache: HIT \| MISS` |
| `GET /dashboard/payments` | `ADMIN` | `paymentStatus?`, `search?`, `page?=1`, `limit?=10` | `meta` + `{ summary: { totalPaidAmount, totalTransactions }, payments }` |

Dashboard response payloads by role:
- **`PLAYER`:** `{ totalBookings, activeBookings, completedBookings, totalSpent, bookingsByStatus: [{ status, count }], recentBookings }`
- **`OWNER`:** `{ totalTurfs, totalBookings, pendingApprovals, totalRevenue, bookingsByStatus: [{ status, count }], revenueByTurf: [{ turfName, revenue, bookings }] }`
- **`ADMIN`:** `{ totalUsers, usersByRole: [{ role, count }], totalTurfs, totalBookings, totalRevenue, bookingsByStatus: [{ status, count }], revenueByDate: [{ date, revenue, count }] }`

### Valid Time Slots & Enums

- **`UserRole`:** `PLAYER` · `OWNER` · `ADMIN`
- **`UserStatus`:** `ACTIVE` · `BLOCKED`
- **`SportType`:** `FOOTBALL` · `CRICKET` · `BADMINTON` · `TENNIS`
- **`BookingStatus`:** `PENDING` · `PAID` · `APPROVED` · `COMPLETED` · `CANCELLED`
- **`PaymentStatus`:** `UNPAID` · `PAID` · `FAILED`
- **`VALID_TIME_SLOTS` (17 hourly slots):**
  `06:00-07:00`, `07:00-08:00`, `08:00-09:00`, `09:00-10:00`, `10:00-11:00`, `11:00-12:00`, `12:00-13:00`, `13:00-14:00`, `14:00-15:00`, `15:00-16:00`, `16:00-17:00`, `17:00-18:00`, `18:00-19:00`, `19:00-20:00`, `20:00-21:00`, `21:00-22:00`, `22:00-23:00`

### Observability Headers

| Header | Endpoints | Meaning |
|---|---|---|
| `X-Cache` | `GET /turfs`, `GET /dashboard/stats` | `HIT` (served from TTL cache) or `MISS` (queried PostgreSQL) |
| `X-RateLimit-Policy` | `/api/v1/*` | `token-bucket` (global) or `sliding-window` (auth / booking creation) |
| `X-RateLimit-Limit` | `/api/v1/*` | Max capacity / request limit |
| `X-RateLimit-Remaining` | `/api/v1/*` | Remaining requests/tokens before `429` |
| `Retry-After` | `429` responses | Seconds the client should wait before retrying |

---

## Architecture & Maintenance

### Modular Folder Structure

Every domain feature lives under `src/app/modules/<moduleName>/` with 4 clear layers (`route` → `validation` → `controller` → `service`):

```text
turfsync-server/
├── api/
│   └── index.ts                   # Vercel serverless entrypoint exporting Express app
├── prisma/
│   ├── migrations/                # Committed SQL migration history
│   ├── schema.prisma              # User, Turf, Booking models + enums + composite indexes
│   └── seed.ts                    # Idempotent seed script (5 users, 8 turfs, 6 bookings)
├── scripts/
│   └── verify-system.ts           # Automated E2E verification suite (local or prod URL)
├── src/
│   ├── app/
│   │   ├── middlewares/
│   │   │   ├── authGuard.ts       # JWT verification + real-time DB block/delete + RBAC
│   │   │   ├── globalErrorHandler.ts # Zod, Prisma (P2002/P2025/P2003), AppError normalization
│   │   │   ├── rateLimiter.ts     # Custom Sliding Window Log & Token Bucket limiters
│   │   │   ├── requestLogger.ts   # METHOD URL STATUS DURATIONms logger
│   │   │   └── validateRequest.ts # Async Zod validation for body/query/params
│   │   ├── modules/
│   │   │   ├── auth/              # auth.{route,validation,controller,service}.ts
│   │   │   ├── user/              # user.{route,validation,controller,service}.ts
│   │   │   ├── turf/              # turf.{route,validation,controller,service}.ts
│   │   │   ├── booking/           # booking.{route,validation,controller,service}.ts
│   │   │   └── dashboard/         # dashboard.{route,controller,service}.ts
│   │   └── utils/
│   │       ├── AppError.ts        # Operational Error subclass with statusCode
│   │       ├── cache.ts           # Typed TTLCache (Cache-Aside, Redis-swappable interface)
│   │       ├── catchAsync.ts      # Express async error forwarding wrapper
│   │       ├── prisma.ts          # Dev hot-reload safe PrismaClient singleton
│   │       ├── sendResponse.ts    # Generic unified JSON response helper
│   │       └── stripe.ts          # Lazy Stripe SDK singleton getter
│   ├── routes/
│   │   └── index.ts               # Central /api/v1 module route registry
│   ├── types/
│   │   └── index.ts               # AuthUser, VALID_TIME_SLOTS, Express Request.user augmentation
│   ├── app.ts                     # Express assembly (trust proxy, helmet, cors, parsers, error handler)
│   └── server.ts                  # Local HTTP listener (skipped when process.env.VERCEL is set)
├── .env.example
├── tsconfig.json                  # strict: true, ES2020, commonjs
├── vercel.json                    # Catch-all rewrite to /api
└── package.json
```

### Request Pipeline & Booking Lifecycle

```mermaid
flowchart LR
  Client["Client Request"] --> Proxy["trust proxy + helmet + cors"]
  Proxy --> Parsers["json + cookieParser + requestLogger"]
  Parsers --> Bucket["Token Bucket Limiter (/api/v1)"]
  Bucket --> Route["Module Route"]
  Route --> SW["Sliding Window (auth / booking POST)"]
  SW --> Guard["authGuard (JWT + DB status + Role)"]
  Guard --> Zod["validateRequest (Zod)"]
  Zod --> Ctrl["Controller (catchAsync + sendResponse)"]
  Ctrl --> Svc["Service (Prisma / Cache / Stripe)"]
  Svc --> Err["globalErrorHandler (on thrown AppError/Zod/Prisma)"]
```

```mermaid
stateDiagram-v2
  [*] --> PENDING: POST /bookings (15m hold)
  PENDING --> PAID: POST /bookings/verify-payment (Stripe verified)
  PENDING --> CANCELLED: PLAYER (own) / OWNER (own turf) / ADMIN
  PAID --> APPROVED: OWNER (own turf) / ADMIN
  PAID --> CANCELLED: PLAYER (own) / OWNER (own turf) / ADMIN
  APPROVED --> COMPLETED: OWNER (own turf) / ADMIN
  APPROVED --> CANCELLED: OWNER (own turf) / ADMIN
  CANCELLED --> [*]
  COMPLETED --> [*]
```

### Database Schema & Composite Indexes

- **`User`** — `id (uuid)`, `name`, `email (unique)`, `passwordHash?`, `googleId? (unique)`, `avatarUrl?`, `role`, `status`, `isDeleted`, timestamps. Index: `[role, status]`.
- **`Turf`** — `id (uuid)`, `name`, `location`, `sportType`, `pricePerHour (Int)`, `imageUrl`, `description`, `ownerId → User`, `isActive`, `isDeleted`, timestamps. Indexes: `[sportType, location]`, `[pricePerHour]`, `[ownerId]`.
- **`Booking`** — `id (uuid)`, `turfId → Turf`, `playerId → User`, `bookingDate (YYYY-MM-DD)`, `timeSlot`, `totalAmount (Int)`, `status`, `paymentStatus`, `stripeSessionId? (unique)`, `paidAt?`, timestamps. Indexes: `[turfId, bookingDate, timeSlot]`, `[playerId, status]`, `[status, createdAt]`.

> **Important Note on `prisma/migrations`:** On Neon PostgreSQL, always use the **direct** (unpooled, no `-pooler`) connection string when running `npx prisma migrate dev` so advisory locks work reliably.

### Key System Design & Security Decisions

1. **Atomic Double-Booking Prevention:** `createBooking` checks active conflicts (`PAID`/`APPROVED`/`COMPLETED`, or `PENDING` created within the last 15 minutes), creates the `PENDING` row, creates the Stripe Checkout Session, and attaches `stripeSessionId` inside one `prisma.$transaction({ timeout: 15000 })`. If Stripe fails, the transaction rolls back cleanly — leaving no orphaned slot hold.
2. **Server-Side Payment Verification:** `totalAmount` is always calculated from `turf.pricePerHour`. `/verify-payment` calls `stripe.checkout.sessions.retrieve(sessionId)`, verifies `payment_status === 'paid'`, confirms ownership, handles idempotent retries, and re-checks slot confirmation conflicts inside `$transaction`.
3. **Token Storage Trade-Off:** Accepts `Authorization: Bearer <token>` (primary for cross-origin Vercel deployments) with a fallback to `req.cookies.accessToken` (supports same-domain `httpOnly` cookie setups). Compensated with real-time DB block checks on every protected request, strict CORS allowlisting, Helmet headers, and Sliding Window rate limiting.
4. **Sliding Window vs Token Bucket:**
   - **Sliding Window Log** (`auth`: `10 req / 60s`, `booking`: `8 req / 60s`): Stores per-IP timestamps and rejects boundary bursts accurately.
   - **Token Bucket** (`/api/v1` global: `capacity: 60`, `refill: 2 tokens/sec`): Allows normal multi-request page loads while throttling sustained abuse.
   - Toggleable via `DISABLE_RATE_LIMIT="true"` for isolated load/debugging sessions.
5. **Cache-Aside Layer (`appCache`):** `GET /api/v1/turfs` (`turfs:{normalizedQuery}`) and `GET /api/v1/dashboard/stats` (`dashboard:{role}:{id}`) cache results for `30s`. Every Turf write invalidates `turfs:` + `dashboard:`; every Booking write invalidates `dashboard:`.
6. **Soft Deletes Everywhere Users/Turfs Have History:** Users (`isDeleted: true, status: 'BLOCKED'`) and Turfs (`isDeleted: true, isActive: false`) preserve booking foreign keys and analytics history.

### Production Scalability Architecture

```text
                           [ Users / Browsers / Mobile ]
                                         |
                                         v
                                 [ Route53 / DNS ]
                                         |
                                         v
                            [ CDN / Edge (CloudFront) ]
                                         |
                                         v
                +----------- AWS Custom VPC (10.0.0.0/16) -----------+
                |                                                    |
                |  [ Public Subnet ]                                 |
                |   ├── Application Load Balancer (ALB)              |
                |   ├── Next.js Frontend (or S3 + CloudFront)        |
                |   ├── NAT Gateway                                  |
                |   └── Bastion Host (restricted SSH)                |
                |                     |                              |
                |                     v                              |
                |  [ Private Subnet ]                                |
                |   ├── Auto-Scaled Express API Containers           |
                |   ├── Managed Redis (ElastiCache)                  |
                |   │     ├── Shared Cache-Aside store (TTLCache)    |
                |   │     └── Distributed Rate Limiter (Lua/ZSET)    |
                |   └── Amazon RDS PostgreSQL (Multi-AZ)             |
                |         └── Composite Indexes on User/Turf/Booking |
                +----------------------------------------------------+
```

- **Stateless Horizontal Scaling Path:**
  - Swap `TTLCache` in `src/app/utils/cache.ts` to `ioredis` (same `get/set/invalidate/invalidateByPrefix` contract).
  - Replace the in-memory `Map` stores in `src/app/middlewares/rateLimiter.ts` with Redis sorted sets (`ZADD`/`ZREMRANGEBYSCORE`) or atomic Lua token-bucket scripts so limits stay consistent across instances.

### Local Setup, Seed & Verification

#### Environment Variables (`.env`)

| Variable | Required | Example / Notes |
|---|:---:|---|
| `PORT` | Local only | `5000` (omit on Vercel) |
| `NODE_ENV` | Yes | `development` locally, `production` on Vercel |
| `DATABASE_URL` | Yes | PostgreSQL connection string (Neon direct URL for migrations) |
| `JWT_SECRET` | Yes | Strong 32+ char random secret (`crypto.randomBytes(32).toString('hex')`) |
| `JWT_EXPIRES_IN` | Optional | Defaults to `"7d"` |
| `GOOGLE_CLIENT_ID` | For Google OAuth | Public OAuth 2.0 Web Client ID (no client secret needed on backend) |
| `STRIPE_SECRET_KEY` | For payments | Sandbox key (`sk_test_...`) |
| `CLIENT_URL` | Yes | Frontend origin allowed by CORS & used for Stripe redirects |
| `DISABLE_RATE_LIMIT` | Optional | `"false"` (set `"true"` only to bypass limiters locally) |

#### Commands

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env

# 3. Generate Prisma client & apply migrations
npx prisma generate
npx prisma migrate dev

# 4. Seed sample data (idempotent — safe to run repeatedly)
npm run seed

# 5. Typecheck & production build
npm run typecheck
npm run build

# 6. Run locally & execute automated E2E verification
npm run dev
# In a second terminal:
npm run verify:system

# Verify directly against production:
VERIFY_BASE_URL=https://turfsync-server.vercel.app npm run verify:system
```

#### NPM Scripts Reference

| Script | Action |
|---|---|
| `npm run dev` | Hot-reloading dev server (`ts-node-dev`) |
| `npm run build` | `prisma generate && tsc` |
| `npm start` | Runs compiled `dist/server.js` |
| `npm run typecheck` | `tsc --noEmit` (must pass with 0 errors) |
| `npm run prisma:generate` | Regenerate Prisma Client |
| `npm run prisma:migrate` | Create/apply dev migrations |
| `npm run seed` | Run idempotent `prisma/seed.ts` |
| `npm run verify:system` | Run 8-check E2E verification suite |

### How to Add a New Feature Module

1. Create `src/app/modules/<feature>/` with:
   - `<feature>.validation.ts` — Zod schemas for `body`, `query`, `params`
   - `<feature>.service.ts` — Pure business logic, Prisma queries, ownership checks, `AppError` throws
   - `<feature>.controller.ts` — `catchAsync` handlers responding strictly via `sendResponse`
   - `<feature>.route.ts` — Route bindings with `authGuard`, rate limiters, and `validateRequest` (static paths before `/:id`)
2. Register `{ path: '/<features>', route: <Feature>Routes }` in `src/routes/index.ts`.
3. Invalidate affected cache prefixes (`appCache.invalidateByPrefix(...)`) on mutations.
4. Keep **zero `any`** types and run `npm run typecheck && npm run build && npm run verify:system`.

### Deployment Checklist (Vercel)

- Entrypoint: `api/index.ts` exports Express `app`; `vercel.json` rewrites `/(.*)` → `/api`.
- Local listener in `src/server.ts` is skipped automatically when `process.env.VERCEL` is set.
- Set all production env vars in Vercel (`NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `GOOGLE_CLIENT_ID`, `STRIPE_SECRET_KEY`, `CLIENT_URL`, `DISABLE_RATE_LIMIT=false`).
- Once your frontend is deployed:
  1. Update `CLIENT_URL` on Vercel to the production frontend URL and redeploy.
  2. Add that exact frontend origin to **Google Cloud Console → OAuth Client → Authorized JavaScript origins**.

---

## Verified System Status

Latest automated run (`VERIFY_BASE_URL=https://turfsync-server.vercel.app npm run verify:system`):

```text
PASS | 1. Health check (GET /) — status=200
PASS | 2a. Role logins (ADMIN/OWNER/OWNER2/PLAYER) — all 4 tokens issued
PASS | 2b. Protected route without token returns 401 — status=401
PASS | 2c. Wrong role (PLAYER -> GET /users) returns 403 — status=403
PASS | 3. Turf listing filter/sort/pagination — status=200, count=4, total=4
PASS | 4. Ownership check (Owner 2 -> Owner 1 turf) — status=403
PASS | 5. Dashboard stats & Cache-Aside (MISS -> HIT) — 1st=MISS, 2nd=HIT
PASS | 6. Sliding Window rate limiter returns 429 — hit429=true, lastStatus=429, policy=sliding-window, retryAfter=44

Summary: 8 passed, 0 failed
```

---

## Out of Scope (Intentional Hard Stops)

- Real-time WebSockets / Socket.io
- Email/SMS notification providers (Nodemailer / Twilio)
- Backend file/image uploads to Cloudinary/S3 (uses validated `imageUrl` strings)
- Multi-slot cart or coupon/discount engine
- Refresh-token rotation (uses single JWT `accessToken` + real-time DB revocation check)
