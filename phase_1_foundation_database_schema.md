# Phase 1: Project Foundation, Core Utilities, Middlewares & Prisma Schema

## Goal
Bootstrap the `turfsync-server` Express + TypeScript + Prisma project using the exact `ProjectPulse` folder structure, core utilities, global middlewares, and the complete indexed PostgreSQL database schema.

## Constraints
- Follow `AGENTS.md`, `docs/PRD.md`, and `docs/TECH_STACK.md` strictly.
- Create **ONLY** the files listed below. Do NOT create `authGuard.ts`, `rateLimiter.ts`, or any module under `src/app/modules/` in this phase.
- Zero `any` types anywhere in the codebase.

## Exact Files to Create

### 1. Root Configuration
- `package.json` — Install all dependencies from `docs/TECH_STACK.md`. Scripts:
  - `"dev": "ts-node-dev --respawn --transpile-only src/server.ts"`
  - `"build": "prisma generate && tsc"`
  - `"start": "node dist/server.js"`
  - `"typecheck": "tsc --noEmit"`
  - `"prisma:generate": "prisma generate"`
  - `"prisma:migrate": "prisma migrate dev"`
  - `"seed": "tsx prisma/seed.ts"`
  - `"verify:system": "tsx scripts/verify-system.ts"`
- `tsconfig.json` — `"target": "ES2020"`, `"module": "commonjs"`, `"rootDir": "./src"`, `"outDir": "./dist"`, `"strict": true`, `"esModuleInterop": true`, `"skipLibCheck": true`, `"forceConsistentCasingInFileNames": true`. Include `["src/**/*"]`.
- `.env.example` — Exact variables from `docs/TECH_STACK.md`.
- `.gitignore` — Ignore `node_modules`, `dist`, `.env`, `.vercel`.

### 2. Prisma Schema (`prisma/schema.prisma`)
Use this exact schema (with composite indexes ready for production):

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum UserRole {
  PLAYER
  OWNER
  ADMIN
}

enum UserStatus {
  ACTIVE
  BLOCKED
}

enum SportType {
  FOOTBALL
  CRICKET
  BADMINTON
  TENNIS
}

enum BookingStatus {
  PENDING
  PAID
  APPROVED
  COMPLETED
  CANCELLED
}

enum PaymentStatus {
  UNPAID
  PAID
  FAILED
}

model User {
  id           String     @id @default(uuid())
  name         String
  email        String     @unique
  passwordHash String?
  googleId     String?    @unique
  avatarUrl    String?
  role         UserRole   @default(PLAYER)
  status       UserStatus @default(ACTIVE)
  isDeleted    Boolean    @default(false)
  createdAt    DateTime   @default(now())
  updatedAt    DateTime   @updatedAt

  turfs        Turf[]
  bookings     Booking[]

  @@index([role, status])
}

model Turf {
  id           String    @id @default(uuid())
  name         String
  location     String
  sportType    SportType
  pricePerHour Int
  imageUrl     String
  description  String
  ownerId      String
  isActive     Boolean   @default(true)
  isDeleted    Boolean   @default(false)
  createdAt    DateTime  @default(now())
  updatedAt    DateTime  @updatedAt

  owner        User      @relation(fields: [ownerId], references: [id])
  bookings     Booking[]

  @@index([sportType, location])
  @@index([pricePerHour])
  @@index([ownerId])
}

model Booking {
  id              String        @id @default(uuid())
  turfId          String
  playerId        String
  bookingDate     String        // Format: YYYY-MM-DD
  timeSlot        String        // Format: HH:00-HH:00 (e.g., 18:00-19:00)
  totalAmount     Int
  status          BookingStatus @default(PENDING)
  paymentStatus   PaymentStatus @default(UNPAID)
  stripeSessionId String?       @unique
  paidAt          DateTime?
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  turf            Turf          @relation(fields: [turfId], references: [id])
  player          User          @relation(fields: [playerId], references: [id])

  @@index([turfId, bookingDate, timeSlot])
  @@index([playerId, status])
  @@index([status, createdAt])
}
```

### 3. Shared Types (`src/types/index.ts`)
- Export `AuthUser` interface: `{ id: string; email: string; role: UserRole; name: string }`.
- Export `VALID_TIME_SLOTS` readonly array from `"06:00-07:00"` to `"22:00-23:00"`.
- Augment Express `Request` via `declare global { namespace Express { interface Request { user?: AuthUser; } } }`.

### 4. Core Utilities (`src/app/utils/`)
- `prisma.ts` — Singleton `PrismaClient` instance (reused across hot-reloads in dev).
- `AppError.ts` — Custom `Error` subclass with `statusCode: number`, `isOperational: boolean`, and `Error.captureStackTrace`.
- `catchAsync.ts` — Wraps async Express `RequestHandler` and forwards rejected promises to `next`.
- `sendResponse.ts` — Generic typed helper `sendResponse<T>(res, { statusCode, success, message, meta?, data? })`.

### 5. Core Middlewares (`src/app/middlewares/`)
- `validateRequest.ts` — Accepts a `ZodTypeAny` schema, runs `schema.parseAsync({ body: req.body, query: req.query, params: req.params })`, forwards Zod errors to `next(err)`.
- `globalErrorHandler.ts` — Handles:
  - `ZodError` → `400` with formatted `errorSources: { path, message }[]`
  - `Prisma.PrismaClientKnownRequestError` (`P2002` → `409 Conflict`, `P2025` → `404 Not Found`, `P2003` → `400 Bad Request`)
  - `AppError` → uses `err.statusCode` and `err.message`
  - Fallback → `500 Internal Server Error` (include `stack` only when `NODE_ENV === 'development'`).
- `requestLogger.ts` — Logs `METHOD URL STATUS DURATIONms` on response `finish`.

### 6. App & Server Entrypoints
- `src/routes/index.ts` — Empty `moduleRoutes` registry mounted on Express `Router` (ready for Phase 2+).
- `src/app.ts` — Configures `app.set("trust proxy", 1)`, `helmet`, `cors` (whitelist `CLIENT_URL` + `http://localhost:3000`, `credentials: true`), `express.json()`, `cookieParser()`, `requestLogger`, health route `GET /`, mounts `/api/v1` router, 404 Not Found handler, and `globalErrorHandler`.
- `src/server.ts` — Loads `dotenv`, starts `app.listen(PORT)` ONLY when `!process.env.VERCEL`, handles `unhandledRejection` and `uncaughtException` gracefully.

## Definition of Done (Verification)
1. Run `npm install` and `npx prisma generate` — must succeed with exit code `0`.
2. Run `npm run typecheck` (`npx tsc --noEmit`) — must pass with **0 errors**.
3. If `DATABASE_URL` is configured in `.env`, run `npx prisma migrate dev --name init` (if `.env` is not yet configured, skip migration and note it in handover).
4. Start server briefly and verify `GET http://localhost:5000/` returns `200 OK` with `{ success: true, message: "TurfSync API is running" }` and `GET http://localhost:5000/api/v1/unknown` returns `404`.
5. **STOP** after verification. Do not proceed to Phase 2.