# TurfSync Server — Backend API

**TurfSync** is a production-style, role-based sports turf & court booking backend built with **Express.js, TypeScript (`strict: true`), Prisma ORM v5, PostgreSQL (Neon), Google OAuth, and Stripe Sandbox Checkout**.

---

## 1. Problem Statement & Solution

Amateur sports players often struggle to find available football, cricket, badminton, and tennis turfs with transparent hourly pricing and instant booking confirmation, while turf owners manage bookings manually over phone calls—causing double bookings and payment disputes.

**TurfSync** solves this with:
- Unified server-side JWT & Google OAuth authentication with **immediate DB block enforcement**.
- Server-side turf search, filtering, sorting, and pagination.
- **Atomic Prisma `$transaction` anti-double-booking** protection with 15-minute `PENDING` slot holds.
- **Server-side Stripe Checkout verification** (never trusting client redirects or client-supplied amounts).
- Role-based real-time analytics dashboards with a **Cache-Aside TTL layer** (`X-Cache: HIT | MISS`).
- Custom TypeScript **Sliding Window** and **Token Bucket** rate limiters built from scratch.

---

## 2. Roles & Permissions Matrix

| Capability | Public | `PLAYER` | `OWNER` | `ADMIN` |
|---|:---:|:---:|:---:|:---:|
| Browse / Search / Filter / Sort / Paginate Turfs | Yes | Yes | Yes | Yes |
| View Turf Details & Available Slots | Yes | Yes | Yes | Yes |
| Signup / Login (Email+Pass & Google OAuth) | Yes | Yes | Yes | Yes |
| Book Slot & Pay via Stripe Checkout | No | Yes | No | No |
| View Own Bookings / Cancel Own `PENDING` or `PAID` | No | Yes | No | No |
| Delete Own `PENDING` or `CANCELLED` Booking | No | Yes | No | Yes |
| Create Turf | No | No | Yes | Yes |
| Update / Delete Turf | No | No | Own Only | Any |
| View Incoming Turf Bookings | No | No | Own Only | All |
| Approve / Complete / Cancel Bookings | No | Cancel Own | Own Turfs | Any |
| Manage Users (Role, Block/Unblock, Soft-Delete) | No | No | No | Yes |
| View Role Dashboard Stats & Charts | No | Own Stats | Own Turf Stats | Platform Stats + All Payments |

---

## 3. Key Features & API Endpoints (`/api/v1`)

| Module | Method & Path | Access | Description |
|---|---|---|---|
| **Health** | `GET /` | Public | API health check (`200 OK`) |
| **Auth** | `POST /api/v1/auth/signup` | Public (Sliding Window) | Register `PLAYER` or `OWNER` (`ADMIN` rejected `400`) |
| **Auth** | `POST /api/v1/auth/login` | Public (Sliding Window) | Login with email/password, returns JWT |
| **Auth** | `POST /api/v1/auth/google` | Public (Sliding Window) | Verify Google ID token server-side, issue Express JWT |
| **Auth** | `GET /api/v1/auth/me` | `PLAYER`, `OWNER`, `ADMIN` | Fetch current user profile (real-time DB block check) |
| **Users** | `GET /api/v1/users` | `ADMIN` | Search, filter (`role`, `status`), paginate users |
| **Users** | `PATCH /api/v1/users/:id/role` | `ADMIN` | Change user role (self-change blocked `400`) |
| **Users** | `PATCH /api/v1/users/:id/status` | `ADMIN` | Block/Unblock user (self-block blocked `400`) |
| **Users** | `DELETE /api/v1/users/:id` | `ADMIN` | Soft-delete user (`isDeleted: true, status: 'BLOCKED'`) |
| **Turfs** | `GET /api/v1/turfs` | Public (Cached) | Search, filter, sort (`newest`, `price_asc`, `price_desc`), paginate |
| **Turfs** | `GET /api/v1/turfs/my` | `OWNER`, `ADMIN` | List authenticated owner's active & inactive turfs |
| **Turfs** | `GET /api/v1/turfs/:id` | Public | Turf details (soft-deleted returns `404`) |
| **Turfs** | `POST /api/v1/turfs` | `OWNER`, `ADMIN` | Create turf (`ownerId` derived from `req.user.id`) |
| **Turfs** | `PATCH /api/v1/turfs/:id` | `OWNER` (own), `ADMIN` | Update turf & invalidate caches |
| **Turfs** | `DELETE /api/v1/turfs/:id` | `OWNER` (own), `ADMIN` | Soft-delete turf & invalidate caches |
| **Bookings** | `GET /api/v1/bookings/slots` | Public | Get `allSlots`, `bookedSlots`, `availableSlots` |
| **Bookings** | `POST /api/v1/bookings` | `PLAYER` (Sliding Window) | Atomic `$transaction` hold + Stripe Checkout URL |
| **Bookings** | `POST /api/v1/bookings/verify-payment` | `PLAYER` | Verify Stripe session server-side, mark `PAID` |
| **Bookings** | `GET /api/v1/bookings/my` | `PLAYER` | Paginated player bookings |
| **Bookings** | `GET /api/v1/bookings/owner` | `OWNER` | Paginated incoming bookings for owner's turfs |
| **Bookings** | `GET /api/v1/bookings` | `ADMIN` | Paginated platform-wide bookings |
| **Bookings** | `PATCH /api/v1/bookings/:id/status` | `PLAYER`, `OWNER`, `ADMIN` | Strict role & transition state machine |
| **Bookings** | `DELETE /api/v1/bookings/:id` | `PLAYER` (own), `ADMIN` | Delete `PENDING` or `CANCELLED` booking |
| **Dashboard** | `GET /api/v1/dashboard/stats` | `PLAYER`, `OWNER`, `ADMIN` | Cached real-time DB aggregations (`X-Cache: HIT \| MISS`) |
| **Dashboard** | `GET /api/v1/dashboard/payments` | `ADMIN` | Paginated payment ledger + paid revenue summary |

---

## 4. Tech Stack & Modular Folder Structure

- **Runtime & Language:** Node.js 20+, TypeScript (`strict: true`, zero `any`)
- **Framework:** Express.js v4.21
- **Database & ORM:** PostgreSQL (Neon) + Prisma ORM v5.22
- **Validation & Security:** Zod, Helmet, CORS whitelist, `bcryptjs`, `jsonwebtoken`, `google-auth-library`
- **Payments:** Stripe Checkout (Sandbox Mode)
- **Deployment:** Vercel Serverless (`api/index.ts` + `vercel.json`)

```text
turfsync-server/
├── api/
│   └── index.ts                 # Vercel serverless entrypoint exporting Express app
├── prisma/
│   ├── migrations/
│   ├── schema.prisma            # User, Turf, Booking models + composite indexes
│   └── seed.ts                  # Idempotent realistic seed data
├── scripts/
│   └── verify-system.ts         # Automated end-to-end verification suite
├── src/
│   ├── app/
│   │   ├── middlewares/         # authGuard, globalErrorHandler, rateLimiter, requestLogger, validateRequest
│   │   ├── modules/
│   │   │   ├── auth/            # route, validation, controller, service
│   │   │   ├── user/
│   │   │   ├── turf/
│   │   │   ├── booking/
│   │   │   └── dashboard/
│   │   └── utils/               # AppError, cache, catchAsync, prisma, sendResponse, stripe
│   ├── routes/index.ts          # Central /api/v1 module route registry
│   ├── types/index.ts           # AuthUser, VALID_TIME_SLOTS, Express Request augmentation
│   ├── app.ts                   # Express app assembly
│   └── server.ts                # Local listener (!process.env.VERCEL)
├── vercel.json
└── package.json
```

---

## 5. Live Links & Seed Test Credentials

- **Backend API (Vercel):** `https://<your-backend-deploy-url>.vercel.app` *(placeholder)*
- **Frontend App (Vercel):** `https://<your-frontend-deploy-url>.vercel.app` *(placeholder)*

| Role | Email | Password |
|---|---|---|
| `ADMIN` | `admin@turfsync.com` | `Admin@123` |
| `OWNER` | `owner@turfsync.com` | `Owner@123` |
| `OWNER` | `owner2@turfsync.com` | `Owner@123` |
| `PLAYER` | `player@turfsync.com` | `Player@123` |
| `PLAYER` | `player2@turfsync.com` | `Player@123` |

---

## 6. Token Storage Decision & Security Rationale

- TurfSync accepts JWTs via `Authorization: Bearer <token>` with a fallback to `req.cookies?.accessToken`.
- For cross-origin Vercel deployments (`frontend.vercel.app` ↔ `api.vercel.app`), Bearer tokens simplify Next.js API communication and avoid third-party cookie blocking issues across modern browsers, while keeping `httpOnly` cookie support available for same-domain deployments.
- **Mitigating trade-offs:**
  - Every protected route performs a **real-time DB check** in `authGuard` (`isDeleted` → `401`, `status === 'BLOCKED'` → `403`), so revoking a user takes effect immediately even before JWT expiry.
  - Strict CORS allowlist, Helmet security headers, and Sliding Window rate limiting protect auth endpoints against brute-force attacks.

---

## 7. Key Design Decisions & Why

1. **Preventing Double Booking with Atomic Prisma `$transaction`:**
   - Checking slot availability, creating the `PENDING` hold, and creating the Stripe Checkout Session all execute inside a single transaction (`timeout: 15000`). A slot is blocked if a confirmed booking (`PAID`/`APPROVED`/`COMPLETED`) or a non-expired `PENDING` booking (< 15 minutes) exists—eliminating concurrent race conditions and orphan holds when Stripe API calls fail.
2. **Server-Side Stripe Verification (Zero Client Trust):**
   - `totalAmount` is always computed from `turf.pricePerHour` in PostgreSQL.
   - `/verify-payment` retrieves the session directly via `stripe.checkout.sessions.retrieve(sessionId)`, checks `payment_status === 'paid'`, confirms ownership, handles idempotent retries, and re-checks slot conflicts before marking the booking `PAID`.
3. **Custom Rate Limiters (Sliding Window vs Token Bucket):**
   - Built cleanly in TypeScript without `express-rate-limit`.
   - **Sliding Window Log** (`/auth/*`, `POST /bookings`): Prevents boundary bursts on brute-force-sensitive endpoints (`10 req/min` on auth, `8 req/min` on booking creation).
   - **Token Bucket** (`/api/v1` global): Burst-friendly (`capacity: 60`, `refill: 2/sec`) so legitimate page loads stay snappy while sustained abuse receives `429 Too Many Requests` with `Retry-After`.
4. **Cache-Aside TTL Layer (`X-Cache: HIT | MISS`):**
   - `GET /api/v1/turfs` and `GET /api/v1/dashboard/stats` check `appCache` before hitting PostgreSQL, and any Turf or Booking mutation automatically invalidates matching key prefixes (`turfs:`, `dashboard:`).

---

## 8. System Design & Production Scalability Architecture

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
                 +--------- AWS Custom VPC (10.0.0.0/16) ---------+
                 |                                                |
                 |  [ Public Subnet ]                             |
                 |   ├── Application Load Balancer (ALB)          |
                 |   ├── Next.js Frontend (or S3/CloudFront)      |
                 |   ├── NAT Gateway                              |
                 |   └── Bastion Host (restricted SSH)            |
                 |                   |                            |
                 |                   v                            |
                 |  [ Private Subnet ]                            |
                 |   ├── Auto-Scaled Express API Containers       |
                 |   ├── Managed Redis (ElastiCache)              |
                 |   │     ├── Shared Cache-Aside store           |
                 |   │     └── Distributed Rate Limiter counters  |
                 |   └── Amazon RDS PostgreSQL (Multi-AZ)         |
                 |         └── Composite Indexes on Turf/Booking  |
                 +------------------------------------------------+
```

- **DB Indexing:** Composite indexes on `User(role, status)`, `Turf(sportType, location)`, `Turf(pricePerHour)`, `Turf(ownerId)`, `Booking(turfId, bookingDate, timeSlot)`, `Booking(playerId, status)`, and `Booking(status, createdAt)`.
- **Redis Upgrade Path:** `TTLCache` in `src/app/utils/cache.ts` exposes the exact `get/set/invalidate/invalidateByPrefix` interface needed to drop in `ioredis` across multiple stateless API instances.
- **Distributed Rate Limiting:** Replacing the in-memory `Map` stores in `src/app/middlewares/rateLimiter.ts` with Redis atomic Lua scripts / sorted sets enables consistent global limits behind an ALB.

---

## 9. Local Setup & Verification

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env
# Fill DATABASE_URL, JWT_SECRET, GOOGLE_CLIENT_ID, STRIPE_SECRET_KEY, CLIENT_URL

# 3. Generate Prisma client & run migrations
npx prisma generate
npx prisma migrate dev

# 4. Seed realistic sample data (idempotent — safe to run repeatedly)
npm run seed

# 5. Typecheck & build
npm run typecheck
npm run build

# 6. Start dev server & run end-to-end verification suite
npm run dev
# In another terminal:
npm run verify:system
```
