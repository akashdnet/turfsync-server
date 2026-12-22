# Phase 7: Custom Rate Limiting (Sliding Window & Token Bucket), Seed, Automated Verification & Deployment

## Goal
Add production-grade **System Design** safeguards (custom TypeScript **Sliding Window** & **Token Bucket** rate limiters built from scratch without third-party rate-limit packages), idempotent seed data, an automated end-to-end verification suite, Vercel serverless deployment config, and an Instructor-level `README.md`.

## Constraints
- Follow `AGENTS.md`, `docs/PRD.md`, and `docs/TECH_STACK.md` strictly.
- Create/update **ONLY** the files listed below.
- ZERO `any` types.
- Do NOT install `express-rate-limit`. Build both rate-limiting algorithms cleanly from scratch.
- Do NOT commit `.env` or real secret keys.

## Exact Files to Create / Update
- `src/app/middlewares/rateLimiter.ts` (CREATE)
- `src/app/modules/auth/auth.route.ts` (UPDATE — attach `authSlidingWindowLimiter` to `/login`, `/signup`, `/google`)
- `src/app/modules/booking/booking.route.ts` (UPDATE — attach `bookingSlidingWindowLimiter` to `POST /`)
- `src/app.ts` (UPDATE — attach `apiTokenBucketLimiter` to `/api/v1`)
- `prisma/seed.ts` (CREATE)
- `scripts/verify-system.ts` (CREATE)
- `api/index.ts` (CREATE)
- `vercel.json` (CREATE)
- `README.md` (CREATE)

## Implementation Contract

### 1. Custom Rate Limiter Engine (`src/app/middlewares/rateLimiter.ts`)
Support `process.env.DISABLE_RATE_LIMIT === "true"` bypass (defaults to enabled).

1. **`createSlidingWindowLimiter({ windowMs, maxRequests, keyPrefix })`:**
   - Solves the **Fixed Window Boundary Burst problem**.
   - Stores `Map<string, number[]>` (request timestamps per `${keyPrefix}:${ip}`).
   - Filters expired timestamps (`now - ts < windowMs`).
   - Sets headers: `X-RateLimit-Policy: sliding-window`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`.
   - If `validTimestamps.length >= maxRequests`: sets `Retry-After` (seconds) and returns `429 Too Many Requests` with `{ success: false, statusCode: 429, message: "Too many requests. Please try again later." }`.
   - Export:
     - `authSlidingWindowLimiter` (`windowMs: 60_000`, `maxRequests: 10`, `keyPrefix: "auth"`)
     - `bookingSlidingWindowLimiter` (`windowMs: 60_000`, `maxRequests: 8`, `keyPrefix: "booking"`)

2. **`createTokenBucketLimiter({ bucketCapacity, refillRatePerSec })`:**
   - Stores `Map<string, { tokens: number; lastRefillTime: number }>` per IP.
   - Refills lazily: `tokens = Math.min(bucketCapacity, tokens + elapsedSec * refillRatePerSec)`.
   - Sets headers: `X-RateLimit-Policy: token-bucket`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`.
   - If `tokens >= 1`: decrements `tokens -= 1` and calls `next()`.
   - Else sets `Retry-After: Math.ceil(1 / refillRatePerSec)` and returns `429 Too Many Requests`.
   - Export:
     - `apiTokenBucketLimiter` (`bucketCapacity: 60`, `refillRatePerSec: 2`)

### 2. Idempotent Seed Script (`prisma/seed.ts`)
Use `upsert` / existence checks so running `npm run seed` multiple times never duplicates data:
- **Admin:** `admin@turfsync.com` / `Admin@123` (`ADMIN`)
- **Owner 1:** `owner@turfsync.com` / `Owner@123` (`OWNER`)
- **Owner 2:** `owner2@turfsync.com` / `Owner@123` (`OWNER`)
- **Player 1:** `player@turfsync.com` / `Player@123` (`PLAYER`)
- **Player 2:** `player2@turfsync.com` / `Player@123` (`PLAYER`)
- **8 Realistic Turfs** across Dhaka, Chattogram, and Sylhet covering `FOOTBALL`, `CRICKET`, `BADMINTON`, and `TENNIS`, prices `1200`–`4500`, valid Unsplash sports turf image URLs, and descriptions.
- **6 Sample Bookings** across `PAID`, `APPROVED`, `COMPLETED`, and `CANCELLED` statuses so all 3 dashboards immediately show rich stats & charts.

### 3. Automated Verification Script (`scripts/verify-system.ts`)
Runnable via `npm run verify:system` against `http://localhost:5000`, printing clear PASS/FAIL results for:
1. Health check (`GET /`).
2. Auth login (`ADMIN`, `OWNER`, `PLAYER`), `401` without token, `403` wrong role.
3. Server-side search/filter/sort/pagination on `GET /api/v1/turfs`.
4. Ownership check (`Owner 2` attempting to edit `Owner 1`'s turf → `403`).
5. Dashboard stats + `X-Cache: MISS` then `X-Cache: HIT`.
6. **Sliding Window Rate Limiter proof:** Sends rapid requests to `/api/v1/auth/login` beyond `maxRequests` and asserts `429 Too Many Requests`.

### 4. Vercel Serverless Config
- `api/index.ts`: `import app from "../src/app"; export default app;`
- `vercel.json`:
  ```json
  {
    "version": 2,
    "rewrites": [{ "source": "/(.*)", "destination": "/api" }]
  }
  ```

### 5. `README.md`
Must clearly document:
1. Problem Statement & Solution (*TurfSync*).
2. Roles & Permissions Matrix (`PLAYER`, `OWNER`, `ADMIN`).
3. Key Features & API Endpoints Table.
4. Tech Stack & Modular Folder Structure.
5. Live Links (placeholders ready for final deploy URLs) & Test Login Credentials.
6. **Token Storage Decision & Security Rationale** (cross-origin Vercel deployment + Edge middleware + trade-off vs same-domain `httpOnly` cookie).
7. **Key Design Decision & Why** (Preventing Double Booking with Prisma `$transaction` + Server-Side Stripe Verification + Custom Sliding Window vs Token Bucket Rate Limiters).
8. **System Design & Production Scalability Architecture** (ASCII diagram showing DNS → CDN → Load Balancer → AWS Custom VPC with Public Subnet [Frontend/ALB/Bastion/NAT Gateway] & Private Subnet [Express API + RDS PostgreSQL + Redis], plus notes on DB Indexing, Cache-Aside Redis upgrade, and Distributed Rate Limiting).
9. Local Setup & Verification Commands (`npm install`, `npx prisma migrate dev`, `npm run seed`, `npm run verify:system`).

## Definition of Done (Verification)
1. `npm run seed` executes cleanly twice (proving idempotency).
2. `npm run typecheck` and `npm run build` succeed with **0 errors**.
3. `npm run verify:system` passes ALL checks (including `429` proof for Sliding Window rate limiter and `X-Cache: HIT` proof).
4. **STOP** and present a concise summary of all passing checks for final commit & Vercel deployment.