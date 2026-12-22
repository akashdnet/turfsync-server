# PRD — TurfSync (Full-Stack Turf & Court Booking Platform)

## 1. Problem Statement
Amateur sports players struggle to find available football, cricket, badminton, and tennis turfs with transparent hourly pricing and instant booking confirmation, while turf owners manage bookings manually over phone calls leading to double bookings and payment disputes. TurfSync provides a role-based booking and online payment platform with real-time slot protection and production-grade system design safeguards.

## 2. Unified Glossary (Use These Exact Terms Everywhere)
- **`PLAYER`**: Standard user who browses turfs, books hourly slots, pays via Stripe, and manages their own bookings.
- **`OWNER`**: Turf provider who creates/manages their own turfs and approves/completes/cancels incoming bookings.
- **`ADMIN`**: Platform administrator who manages all users (role changes, blocking), views all bookings/payments, and oversees platform analytics.
- **`Turf`**: A bookable sports venue/court owned by an `OWNER`.
- **`Booking`**: A reservation of a specific `Turf` on a specific `bookingDate` (`YYYY-MM-DD`) and `timeSlot` (e.g., `"18:00-19:00"`) by a `PLAYER`.

> NEVER use synonyms like `Customer`, `Vendor`, `Provider`, `Court`, or `Order` in code, Prisma models, or API routes.

## 3. Roles & Permissions Matrix

| Capability | Public | `PLAYER` | `OWNER` | `ADMIN` |
|---|:---:|:---:|:---:|:---:|
| Browse / Search / Filter / Sort / Paginate Turfs | Yes | Yes | Yes | Yes |
| View Turf Details & Booked Slots | Yes | Yes | Yes | Yes |
| Register / Login (Email+Pass & Google) | Yes | Yes | Yes | Yes |
| Book a Slot & Pay via Stripe | No | Yes | No | No |
| View Own Bookings / Cancel Own `PENDING` or `PAID` Booking | No | Yes | No | No |
| Delete Own `PENDING` or `CANCELLED` Booking | No | Yes | No | Yes |
| Create Turf | No | No | Yes | Yes |
| Update / Delete Turf | No | No | Own Only | Any |
| View Incoming Bookings for Own Turfs | No | No | Own Only | All |
| Update Booking Status (`PAID -> APPROVED -> COMPLETED` / `CANCELLED`) | No | Cancel Own | Own Turfs | Any |
| View All Users, Change Role, Block/Unblock, Soft-Delete | No | No | No | Yes |
| View Role-Specific Dashboard Stats & Charts | No | Own Stats | Own Turf Stats | Platform Stats + All Payments |

## 4. Primary User Flows
1. **Auth Flow:** User signs up or logs in via Email/Password or Google OAuth → Express server verifies credentials/Google ID token → Server checks `status !== 'BLOCKED'` and `!isDeleted` → Server issues signed JWT (`accessToken`).
2. **Discovery Flow:** Anyone queries `GET /api/v1/turfs` with server-side `search`, `sportType`, `location`, `minPrice`, `maxPrice`, `sortBy`, `page`, `limit` → Opens `GET /api/v1/turfs/:id` → Checks unavailable slots via `GET /api/v1/bookings/slots?turfId=...&date=YYYY-MM-DD`.
3. **Booking & Payment Flow (Stripe Sandbox):**
   - `PLAYER` submits `POST /api/v1/bookings` with `{ turfId, bookingDate, timeSlot }`.
   - Server runs a Prisma `$transaction` to verify no active booking (`PAID`, `APPROVED`, `COMPLETED`, or non-expired `PENDING` within 15 minutes) exists for `(turfId, bookingDate, timeSlot)`. If conflict → `409 Conflict`.
   - Server calculates `totalAmount = turf.pricePerHour`, creates a Stripe Checkout Session, saves `Booking` with `status: 'PENDING'`, `paymentStatus: 'UNPAID'`, `stripeSessionId`, and returns `{ booking, checkoutUrl }`.
   - After Stripe Checkout redirects to frontend `/payment/success?session_id=...`, frontend calls `POST /api/v1/bookings/verify-payment` with `{ sessionId }`.
   - Server calls `stripe.checkout.sessions.retrieve(sessionId)`, verifies `payment_status === 'paid'`, re-checks double booking inside `$transaction`, and updates booking to `status: 'PAID'`, `paymentStatus: 'PAID'`, `paidAt: new Date()`.
4. **Booking Lifecycle Flow:**
   - `PENDING` → `PAID` (via server-side Stripe verification only)
   - `PAID` → `APPROVED` (by Turf `OWNER` or `ADMIN`)
   - `APPROVED` → `COMPLETED` (by Turf `OWNER` or `ADMIN`)
   - `PENDING` / `PAID` / `APPROVED` → `CANCELLED` (by `PLAYER` for own `PENDING`/`PAID`, Turf `OWNER` for own turf, or `ADMIN`)

## 5. Server-Side Business Rules & System Design Safeguards
1. **No Double Booking:** Enforced on the server inside `prisma.$transaction`.
2. **Ownership Enforcement:**
   - `OWNER` can only `PATCH`/`DELETE` a `Turf` where `turf.ownerId === req.user.id`.
   - `OWNER` can only update status of a `Booking` where `booking.turf.ownerId === req.user.id`.
   - `PLAYER` can only cancel/delete their own `Booking` where `booking.playerId === req.user.id`.
3. **Immediate Block Enforcement:** `authGuard` MUST query `prisma.user.findUnique` by `decoded.id` and reject with `403 Forbidden` if `user.status === 'BLOCKED'` or `user.isDeleted === true`.
4. **Custom Rate Limiting (Built from Scratch):**
   - **Sliding Window** on Auth (`/login`, `/signup`, `/google`) & Booking creation (`POST /bookings`) to prevent boundary bursts and brute-force attacks.
   - **Token Bucket** globally on `/api/v1` for smooth burst-friendly API protection.
5. **Cache-Aside TTL Layer:** Cached read responses for Turf listings and Dashboard stats with automatic prefix invalidation on mutations and `X-Cache: HIT | MISS` headers.
6. **Valid Time Slots:** Predefined 1-hour slots from `"06:00-07:00"` through `"22:00-23:00"`.

## 6. Hard Stops (Out of Scope — Do NOT Build)
- No real-time WebSockets / Socket.io.
- No email/SMS notification service (Nodemailer/Twilio).
- No image upload to Cloudinary/S3 on backend (use validated `imageUrl` string).
- No multi-slot cart or coupon/discount engine.
- No refresh token rotation (single JWT `accessToken` with configurable `JWT_EXPIRES_IN`).