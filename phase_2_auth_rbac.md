# Phase 2: Authentication (Email/Password + Google OAuth), JWT & RBAC Guard

## Goal
Implement unified JWT authentication (Email/Password + Google OAuth), the `/auth/me` profile endpoint, and the `authGuard` middleware that enforces JWT validity, role permissions, and real-time DB `BLOCKED`/`isDeleted` status checks.

## Constraints
- Follow `AGENTS.md`, `docs/PRD.md`, and `docs/TECH_STACK.md` strictly.
- Create/update **ONLY** the files listed below. Do NOT build `user`, `turf`, `booking`, or `dashboard` modules in this phase.
- Never return `passwordHash` in any API response.
- Never allow public registration to assign `role: "ADMIN"`. Only `PLAYER` (default) or `OWNER` can be selected on signup.
- Zero `any` types.

## Exact Files to Create / Update

### 1. Auth Guard Middleware (`src/app/middlewares/authGuard.ts`)
- Export `authGuard = (...requiredRoles: UserRole[]) => catchAsync(async (req, _res, next) => { ... })`.
- Token extraction order:
  1. `req.headers.authorization` starting with `"Bearer "` (extract token after `"Bearer "`).
  2. Fallback to `req.cookies?.accessToken`.
  - If missing → throw `new AppError(401, "You are not authorized. Please login.")`.
- Verify JWT using `jsonwebtoken` with `process.env.JWT_SECRET`.
  - If expired or invalid → throw `new AppError(401, "Invalid or expired token.")`.
- **Real-time DB Security Check (Mandatory):**
  - Query `prisma.user.findUnique({ where: { id: decoded.id }, select: { id: true, name: true, email: true, role: true, status: true, isDeleted: true } })`.
  - If `!user || user.isDeleted` → throw `new AppError(401, "User account no longer exists.")`.
  - If `user.status === "BLOCKED"` → throw `new AppError(403, "Your account has been blocked by an administrator.")`.
- **Role Check:**
  - If `requiredRoles.length > 0 && !requiredRoles.includes(user.role)` → throw `new AppError(403, "You do not have permission to perform this action.")`.
- Attach `req.user = { id: user.id, name: user.name, email: user.email, role: user.role }` and call `next()`.

### 2. Auth Module (`src/app/modules/auth/`)
- **`auth.validation.ts`:**
  - `signupSchema`: `body` with `name` (string, min 2, max 80), `email` (valid email, trimmed & lowercased), `password` (string, min 6, max 64), `role` (optional enum `["PLAYER", "OWNER"]`, default `"PLAYER"`).
  - `loginSchema`: `body` with `email` (valid email, trimmed & lowercased), `password` (string, min 1).
  - `googleLoginSchema`: `body` with `idToken` (string, min 10).
- **`auth.service.ts`:**
  - Helper `signAccessToken(payload: { id: string; email: string; role: UserRole })`: signs JWT with `JWT_SECRET` and `JWT_EXPIRES_IN` (default `"7d"`).
  - Helper `sanitizeUser(user)`: returns `{ id, name, email, role, status, avatarUrl, createdAt }`.
  - `signup(payload)`:
    - Check if `email` already exists → if yes, throw `new AppError(409, "An account with this email already exists.")`.
    - Hash password with `bcryptjs.hash(payload.password, 10)`.
    - Create `User` in DB.
    - Return `{ accessToken, user: sanitizeUser(user) }`.
  - `login(payload)`:
    - Find user by `email`. If `!user || user.isDeleted || !user.passwordHash` → throw `new AppError(401, "Invalid email or password.")`.
    - If `user.status === "BLOCKED"` → throw `new AppError(403, "Your account has been blocked by an administrator.")`.
    - Compare password with `bcryptjs.compare`. If mismatch → throw `new AppError(401, "Invalid email or password.")`.
    - Return `{ accessToken, user: sanitizeUser(user) }`.
  - `googleLogin(idToken: string)`:
    - Use `OAuth2Client` from `google-auth-library` with `process.env.GOOGLE_CLIENT_ID`.
    - Call `client.verifyIdToken({ idToken, audience: process.env.GOOGLE_CLIENT_ID })`.
    - Extract `sub` (googleId), `email`, `name`, `picture`. If missing `email` → throw `new AppError(400, "Invalid Google token payload.")`.
    - Find existing user by `email`:
      - If found: check `isDeleted` (`401`) and `status === "BLOCKED"` (`403`). If `googleId` is null, link `googleId` and update `avatarUrl` if empty.
      - If not found: create new `User` with `role: "PLAYER"`, `googleId: sub`, `avatarUrl: picture`, `passwordHash: null`.
    - Issue the **exact same Express JWT** (`signAccessToken`) and return `{ accessToken, user: sanitizeUser(user) }`.
  - `getMe(userId: string)`:
    - Fetch user by `id` (excluding `passwordHash`) and return `sanitizeUser(user)`.
- **`auth.controller.ts`:**
  - `signup` (`201`), `login` (`200`), `googleLogin` (`200`), `getMe` (`200`) — all wrapped with `catchAsync` and using `sendResponse`.
- **`auth.route.ts`:**
  - `POST /signup` → `validateRequest(signupSchema)`, `AuthController.signup`
  - `POST /login` → `validateRequest(loginSchema)`, `AuthController.login`
  - `POST /google` → `validateRequest(googleLoginSchema)`, `AuthController.googleLogin`
  - `GET /me` → `authGuard("PLAYER", "OWNER", "ADMIN")`, `AuthController.getMe`

### 3. Route Registry (`src/routes/index.ts`)
- Register `{ path: "/auth", route: AuthRoutes }` in `moduleRoutes`.

## Definition of Done (Verification)
1. Run `npm run typecheck` — **0 errors**.
2. Verify against running server:
   - `POST /api/v1/auth/signup` with valid `PLAYER` data → `201` with `accessToken` and `user` (no `passwordHash`).
   - `POST /api/v1/auth/signup` with `role: "ADMIN"` → `400` Zod validation error.
   - `POST /api/v1/auth/login` with valid credentials → `200` with `accessToken`.
   - `GET /api/v1/auth/me` without token → `401`.
   - `GET /api/v1/auth/me` with `Bearer <accessToken>` → `200` with user profile.
3. **STOP** after verification. Do not proceed to Phase 3.