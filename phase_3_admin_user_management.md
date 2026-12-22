# Phase 3: Admin User Management Module

## Goal
Implement the `user` module so `ADMIN` users can view all users (with server-side search, role/status filter, and pagination), change a user's role, block/unblock a user, and soft-delete a user.

## Constraints
- Follow `AGENTS.md`, `docs/PRD.md`, and `docs/TECH_STACK.md` strictly.
- Create/update **ONLY** the files listed below.
- Every endpoint in this module MUST be protected by `authGuard("ADMIN")`.
- An `ADMIN` MUST NOT be allowed to block, soft-delete, or demote their own account (`targetUserId === req.user.id` → `400 Bad Request`).
- Never expose `passwordHash` in any query or response.
- Zero `any` types.

## Exact Files to Create / Update

### 1. User Module (`src/app/modules/user/`)
- **`user.validation.ts`:**
  - `getUsersQuerySchema`: `query` with optional `search` (string), `role` (`PLAYER | OWNER | ADMIN`), `status` (`ACTIVE | BLOCKED`), `page` (coerce number, default 1, min 1), `limit` (coerce number, default 10, min 1, max 50).
  - `updateUserRoleSchema`: `params` (`id`: uuid string), `body` (`role`: enum `PLAYER | OWNER | ADMIN`).
  - `updateUserStatusSchema`: `params` (`id`: uuid string), `body` (`status`: enum `ACTIVE | BLOCKED`).
  - `userIdParamSchema`: `params` (`id`: uuid string).
- **`user.service.ts`:**
  - `getAllUsers(query)`:
    - Build `Prisma.UserWhereInput` with `isDeleted: false`.
    - If `search`: case-insensitive `OR` match on `name` and `email`.
    - If `role`: filter by `role`.
    - If `status`: filter by `status`.
    - Run `prisma.user.findMany` (ordered by `createdAt: "desc"`, `skip`, `take`, selecting `id, name, email, role, status, avatarUrl, createdAt` + `_count: { select: { turfs: true, bookings: true } }`) and `prisma.user.count` in parallel (`Promise.all`).
    - Return `{ meta: { page, limit, total, totalPage: Math.ceil(total / limit) }, data }`.
  - `updateUserRole(adminId: string, targetUserId: string, role: UserRole)`:
    - If `adminId === targetUserId` → throw `new AppError(400, "You cannot change your own role.")`.
    - Ensure target user exists and `!isDeleted` → else `404`.
    - Update `role` and return sanitized user.
  - `updateUserStatus(adminId: string, targetUserId: string, status: UserStatus)`:
    - If `adminId === targetUserId` → throw `new AppError(400, "You cannot block or unblock your own account.")`.
    - Ensure target user exists and `!isDeleted` → else `404`.
    - Update `status` and return sanitized user.
  - `softDeleteUser(adminId: string, targetUserId: string)`:
    - If `adminId === targetUserId` → throw `new AppError(400, "You cannot delete your own account.")`.
    - Ensure target user exists and `!isDeleted` → else `404`.
    - Update `isDeleted: true, status: "BLOCKED"` and return `{ id: targetUserId }`.
- **`user.controller.ts`:**
  - `getAllUsers` (`200`, with `meta` and `data`), `updateUserRole` (`200`), `updateUserStatus` (`200`), `softDeleteUser` (`200`).
- **`user.route.ts`:**
  - `GET /` → `authGuard("ADMIN")`, `validateRequest(getUsersQuerySchema)`, `UserController.getAllUsers`
  - `PATCH /:id/role` → `authGuard("ADMIN")`, `validateRequest(updateUserRoleSchema)`, `UserController.updateUserRole`
  - `PATCH /:id/status` → `authGuard("ADMIN")`, `validateRequest(updateUserStatusSchema)`, `UserController.updateUserStatus`
  - `DELETE /:id` → `authGuard("ADMIN")`, `validateRequest(userIdParamSchema)`, `UserController.softDeleteUser`

### 2. Route Registry (`src/routes/index.ts`)
- Register `{ path: "/users", route: UserRoutes }` in `moduleRoutes`.

## Definition of Done (Verification)
1. Run `npm run typecheck` — **0 errors**.
2. Verify against running server:
   - `GET /api/v1/users` with a `PLAYER` token → `403 Forbidden`.
   - `GET /api/v1/users` with an `ADMIN` token → `200` with `meta` and `data` (no `passwordHash`).
   - `PATCH /api/v1/users/:id/status` with `{ "status": "BLOCKED" }` as `ADMIN` → `200`, and subsequent `GET /api/v1/auth/me` using that blocked user's existing JWT returns `403 Forbidden`.
3. **STOP** after verification. Do not proceed to Phase 4.