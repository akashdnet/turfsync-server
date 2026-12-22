# Phase 6: Role-Based Dashboard Analytics, Admin Payments & Cache-Aside Layer

## Goal
Implement real-time database analytics for all 3 roles (`PLAYER`, `OWNER`, `ADMIN`), an Admin payments ledger endpoint, and a lightweight **Cache-Aside TTL Layer** (System Design pattern with automatic mutation invalidation and `X-Cache: HIT | MISS` observability headers).

## Constraints
- Follow `AGENTS.md`, `docs/PRD.md`, and `docs/TECH_STACK.md` strictly.
- Create/update **ONLY** the files listed below.
- ZERO `any` types.
- All counts, sums, and chart arrays MUST come from real PostgreSQL queries (no hardcoded mock metrics).
- Cache MUST be invalidated on any Turf or Booking mutation so dashboards and listings never show stale data.

## Exact Files to Create / Update
- `src/app/utils/cache.ts` (CREATE)
- `src/app/modules/dashboard/dashboard.service.ts` (CREATE)
- `src/app/modules/dashboard/dashboard.controller.ts` (CREATE)
- `src/app/modules/dashboard/dashboard.route.ts` (CREATE)
- `src/routes/index.ts` (UPDATE — register `/dashboard` route)
- `src/app/modules/turf/turf.service.ts` (UPDATE — cache read on `getAllTurfs` + invalidate `turfs:` & `dashboard:` on create/update/delete)
- `src/app/modules/turf/turf.controller.ts` (UPDATE — set `X-Cache: HIT | MISS` header on `getAllTurfs`)
- `src/app/modules/booking/booking.service.ts` (UPDATE — invalidate `dashboard:` on create/verify-payment/status-update/delete)

## Implementation Contract

### 1. `src/app/utils/cache.ts` (System Design: Cache-Aside Pattern)
Implement a typed `TTLCache` class backed by `Map<string, { value: unknown; expiresAt: number }>`:
- `get<T>(key: string): T | null` (returns `null` and deletes entry if `Date.now() > expiresAt`).
- `set<T>(key: string, value: T, ttlMs = 30_000): void`
- `invalidate(key: string): void`
- `invalidateByPrefix(prefix: string): void`
- `clear(): void`
- Export singleton `appCache = new TTLCache()`.
- Add brief JSDoc explaining the Cache-Aside pattern and how the same interface swaps cleanly to **Redis (`ioredis`)** in multi-instance production.

### 2. Endpoints (`/api/v1/dashboard`)
| Method & Path | Guard (`authGuard`) | Behavior |
|---|---|---|
| `GET /stats` | `PLAYER`, `OWNER`, `ADMIN` | Checks `appCache` using key `dashboard:${req.user.role}:${req.user.id}` and sets `X-Cache: HIT | MISS`. Computes real PostgreSQL aggregations (`Promise.all`, `count`, `aggregate`, `groupBy`): <br>- **`PLAYER`:** `{ totalBookings, activeBookings, completedBookings, totalSpent, bookingsByStatus: [{ status, count }], recentBookings (top 5) }`.<br>- **`OWNER`:** `{ totalTurfs, totalBookings, pendingApprovals (status='PAID'), totalRevenue (sum of PAID/APPROVED/COMPLETED on owner's turfs), bookingsByStatus: [{ status, count }], revenueByTurf: [{ turfName, revenue, bookings }] }`.<br>- **`ADMIN`:** `{ totalUsers, usersByRole: [{ role, count }], totalTurfs, totalBookings, totalRevenue (sum of all PAID payments), bookingsByStatus: [{ status, count }], revenueByDate: [{ date, revenue, count }] (grouped for frontend chart) }`. |
| `GET /payments` | `ADMIN` | Paginated list of all payment records (bookings where `stripeSessionId` is not null OR `paymentStatus === 'PAID'`). Supports optional `paymentStatus`, `search` (player name/email or turf name), `page` (default 1), `limit` (default 10). Returns `meta` (`page, limit, total, totalPage`) + `data: { summary: { totalPaidAmount, totalTransactions }, payments: [...] }`. |

## Definition of Done (Verification)
1. Run `npm run typecheck` — **0 errors**.
2. Hit `GET /api/v1/dashboard/stats` with `PLAYER`, `OWNER`, and `ADMIN` tokens — verify each returns real DB stats and sets `X-Cache: MISS` on 1st call and `X-Cache: HIT` on 2nd call.
3. Hit `GET /api/v1/dashboard/payments` with `PLAYER` token → `403 Forbidden`; with `ADMIN` token → `200 OK` with `meta` and `summary`.
4. **STOP** after verification. Do not proceed to Phase 7.