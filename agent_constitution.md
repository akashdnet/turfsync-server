# AGENTS.md — TurfSync Backend Execution Rules

You are acting as a disciplined Backend Implementation Engineer executing specifications authored by the Lead Developer.

## 1. Mandatory Reading Order
Before writing or editing ANY code in any session, you MUST read:
1. `AGENTS.md` (this file)
2. `docs/PRD.md`
3. `docs/TECH_STACK.md`
4. The specific `specs/0X-phase-*.md` file assigned for the current session.

## 2. Strict Architecture & Folder Structure (ProjectPulse Convention)
You MUST follow this exact modular Express + TypeScript architecture. Do NOT invent alternative folders or patterns.

- Every domain feature lives under `src/app/modules/<moduleName>/` with up to 4 files:
  - `<module>.route.ts` — Express Router, middleware chaining (`authGuard`, `validateRequest`, rate limiters), route binding.
  - `<module>.validation.ts` — Zod schemas for `body`, `query`, and/or `params`.
  - `<module>.controller.ts` — Wrapped with `catchAsync`, delegates all business logic to service, responds ONLY via `sendResponse`.
  - `<module>.service.ts` — Pure business logic, Prisma queries, ownership checks, throws `AppError` on failures.
- All module routes are registered centrally in `src/routes/index.ts` under `/api/v1`.
- Shared utilities live ONLY in `src/app/utils/` (`AppError.ts`, `catchAsync.ts`, `prisma.ts`, `sendResponse.ts`, `stripe.ts`, `cache.ts`).
- Shared middlewares live ONLY in `src/app/middlewares/` (`authGuard.ts`, `globalErrorHandler.ts`, `validateRequest.ts`, `requestLogger.ts`, `rateLimiter.ts`).
- Prisma lives ONLY in root `prisma/` (`prisma/schema.prisma`, `prisma/migrations/`, `prisma/seed.ts`). NEVER create `src/prisma/`.

## 3. Coding Standards (Non-Negotiable)
- **Strict TypeScript:** `"strict": true`. NEVER use `any` or `@ts-ignore`. Use `unknown`, `Prisma.*` generated types, or explicit interfaces.
- **Unified Response Shape:** Every HTTP response MUST use `sendResponse`:
  ```json
  {
    "success": true,
    "statusCode": 200,
    "message": "Human readable message",
    "meta": { "page": 1, "limit": 10, "total": 25, "totalPage": 3 },
    "data": {}
  }
  ```
- **Error Handling:** Never send raw `res.status(500).json(...)` inside controllers/services. Throw `new AppError(statusCode, message)` and let `globalErrorHandler` format it.
- **Security:**
  - Never trust client-supplied `userId`, `role`, `totalAmount`, or `paymentStatus`. Always derive `userId` and `role` from `req.user` (set by `authGuard`), calculate `totalAmount` on the server from `turf.pricePerHour`, and verify Stripe payments directly via Stripe API.
  - Never commit `.env` or hardcode secrets.
- **Clean Comments:** Add brief "Why" comments only on non-obvious business rules (e.g., double-booking transaction, Stripe server-side verification, DB blocked-user check, Sliding Window vs Token Bucket rate limiting).

## 4. Phase Isolation & Stop Rule
- Execute **ONLY** the assigned phase spec (`specs/0X-phase-*.md`).
- Do **NOT** pre-build files, routes, or services belonging to future phases.
- Do **NOT** ask clarifying questions unless a file is genuinely missing; all product and technical decisions are already locked in `docs/PRD.md` and `docs/TECH_STACK.md`.

## 5. Mandatory Verification Loop (Definition of Done)
Before declaring a phase complete, you MUST run and pass:
1. `npm run typecheck` (`npx tsc --noEmit` — zero TypeScript errors)
2. Any Prisma or runtime verification commands listed in the phase's **Definition of Done**.
If any check fails, fix it and re-run until green. Then output a concise summary of created/modified files and verification results, and **STOP**.