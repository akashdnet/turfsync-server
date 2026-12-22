# Phase 5: Booking CRUD, Anti-Double-Booking Engine & Stripe Payment Verification

## Goal
Implement the complete `booking` module (Collection/Table #2) following the `ProjectPulse` modular pattern, including:
1. Available time-slot discovery (`GET /api/v1/bookings/slots`).
2. Full Booking CRUD with ownership checks and strict server-side **No Double Booking** enforcement inside a Prisma `$transaction`.
3. Online payment flow via **Stripe Checkout (Sandbox Mode)** with mandatory **server-side payment verification** before confirming any booking.
4. Role-based booking status lifecycle (`PENDING -> PAID -> APPROVED -> COMPLETED` or `CANCELLED`).

## Constraints
- Follow `AGENTS.md`, `docs/PRD.md`, and `docs/TECH_STACK.md` strictly.
- Create/update **ONLY** the files listed below.
- ZERO `any` types.
- NEVER accept `totalAmount` or `paymentStatus: "PAID"` from `req.body`. Always compute price from DB (`turf.pricePerHour`) and verify payment directly with Stripe API.
- Do NOT implement dashboard analytics or custom rate limiters in this phase.

## Exact Files to Create / Update
- `src/app/utils/stripe.ts` (CREATE)
- `src/app/modules/booking/booking.validation.ts` (CREATE)
- `src/app/modules/booking/booking.service.ts` (CREATE)
- `src/app/modules/booking/booking.controller.ts` (CREATE)
- `src/app/modules/booking/booking.route.ts` (CREATE)
- `src/routes/index.ts` (UPDATE — register `/bookings` route)

## Implementation Contract

### 1. `src/app/utils/stripe.ts`
- Initialize and export a lazy getter `getStripe()` returning a singleton `Stripe` instance using `process.env.STRIPE_SECRET_KEY`.
- If `STRIPE_SECRET_KEY` is missing when called, throw `new AppError(500, "STRIPE_SECRET_KEY is not configured.")`.

### 2. Validation Rules (`booking.validation.ts`)
- Validate `bookingDate` with regex `/^\d{4}-\d{2}-\d{2}$/` and reject past dates (earlier than today's UTC `YYYY-MM-DD`).
- Validate `timeSlot` against `VALID_TIME_SLOTS` from `src/types/index.ts`.
- `getSlotsQuerySchema`: `query` (`turfId`: uuid, `date`: `YYYY-MM-DD`).
- `createBookingSchema`: `body` (`turfId`: uuid, `bookingDate`, `timeSlot`).
- `verifyPaymentSchema`: `body` (`sessionId`: non-empty string).
- `updateBookingStatusSchema`: `params` (`id`: uuid), `body` (`status`: `APPROVED | COMPLETED | CANCELLED`).
- `getBookingsQuerySchema`: `query` (optional `status`, `paymentStatus`, `page` default 1, `limit` default 10).
- `bookingIdParamSchema`: `params` (`id`: uuid).

### 3. Endpoints & Exact Behavior (`/api/v1/bookings`)
| Method & Path | Guard (`authGuard`) | Behavior |
|---|---|---|
| `GET /slots` | Public | Returns `{ allSlots, bookedSlots, availableSlots }`. A slot is booked if an active booking exists with `status IN ['PAID', 'APPROVED', 'COMPLETED']` OR `status === 'PENDING'` created within the last 15 minutes. |
| `POST /` | `PLAYER` | Runs inside `prisma.$transaction`: (1) Verify `turf` exists (`isDeleted: false, isActive: true`, else `404`), (2) Check **No Double Booking**: if an active booking (`PAID`, `APPROVED`, `COMPLETED`, or non-expired `PENDING` within 15 min) exists for `(turfId, bookingDate, timeSlot)` → throw `new AppError(409, "This time slot is already booked or reserved.")`, (3) Calculate `totalAmount = turf.pricePerHour`, (4) Create Stripe Checkout Session (`mode: "payment"`, `currency: "usd"`, `unit_amount: totalAmount * 100`, `success_url: ${CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`, `cancel_url: ${CLIENT_URL}/payment/cancel?booking_id=${booking.id}`, `metadata: { bookingId, playerId, turfId }`), (5) Save `Booking` with `status: "PENDING"`, `paymentStatus: "UNPAID"`, `stripeSessionId: session.id`. Returns `201` with `{ booking, checkoutUrl: session.url }`. |
| `POST /verify-payment` | `PLAYER` | Calls `getStripe().checkout.sessions.retrieve(sessionId)`. Verifies `session.payment_status === "paid"` (`400` otherwise). Finds booking by `stripeSessionId` (`404` if missing). Verifies `booking.playerId === req.user.id` (`403` otherwise). Idempotent: if already `PAID`/`APPROVED`/`COMPLETED`, return booking with `200`. Inside `prisma.$transaction`, verifies no other `PAID`/`APPROVED`/`COMPLETED` booking took the slot (`409` if conflict), then updates `status: "PAID"`, `paymentStatus: "PAID"`, `paidAt: new Date()`. |
| `GET /my` | `PLAYER` | Paginated list of logged-in player's bookings (`playerId: req.user.id`) including turf (`id, name, location, sportType, imageUrl`). |
| `GET /owner` | `OWNER` | Paginated list of bookings for turfs owned by `req.user.id` (`turf: { ownerId: req.user.id }`) including player (`id, name, email`) and turf (`id, name, location`). |
| `GET /` | `ADMIN` | Paginated list of all bookings across the platform with player & turf info. |
| `PATCH /:id/status` | `PLAYER`, `OWNER`, `ADMIN` | Enforces strict role & ownership transitions: <br>- **PLAYER:** May ONLY set `CANCELLED` on their **own** booking when current status is `PENDING` or `PAID`.<br>- **OWNER:** May set `APPROVED` (only from `PAID`), `COMPLETED` (only from `APPROVED`), or `CANCELLED` (from `PENDING`/`PAID`/`APPROVED`) ONLY on bookings belonging to their **own** turf (`booking.turf.ownerId === req.user.id`).<br>- **ADMIN:** May perform valid transitions on any booking.<br>Throw `403` on ownership failure and `400` on invalid transition (e.g., approving an unpaid `PENDING` booking). |
| `DELETE /:id` | `PLAYER`, `ADMIN` | Ownership check: `PLAYER` can delete ONLY their own booking (`booking.playerId === req.user.id`) AND only when status is `PENDING` or `CANCELLED` (`400` if `PAID`/`APPROVED`/`COMPLETED`). `ADMIN` can delete any `PENDING`/`CANCELLED` booking. |

> Register static routes (`/slots`, `/verify-payment`, `/my`, `/owner`) BEFORE `/:id`.

## Definition of Done (Verification)
1. Run `npm run typecheck` — **0 errors**.
2. Verify against running server:
   - `POST /api/v1/bookings` creates a `PENDING` booking and returns a valid Stripe `checkoutUrl`.
   - A second `POST /api/v1/bookings` for the exact same `turfId + bookingDate + timeSlot` returns `409 Conflict`.
   - `PATCH /:id/status` by a non-owner `OWNER` returns `403 Forbidden`.
   - Approving an unpaid `PENDING` booking returns `400 Bad Request`.
   - `DELETE /:id` by another `PLAYER` returns `403 Forbidden`.
3. **STOP** after verification. Do not proceed to Phase 6.