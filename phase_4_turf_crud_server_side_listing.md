# Phase 4: Turf CRUD, Ownership Enforcement & Server-Side Listing

## Goal
Implement the complete `turf` module (Collection/Table #1) supporting public server-side search, filter, sort, and pagination, plus authenticated `OWNER`/`ADMIN` CRUD with strict server-side ownership checks.

## Constraints
- Follow `AGENTS.md`, `docs/PRD.md`, and `docs/TECH_STACK.md` strictly.
- Create/update **ONLY** the files listed below.
- `OWNER` can ONLY update or delete turfs where `turf.ownerId === req.user.id`. `ADMIN` can update or delete any turf.
- Soft-delete turfs (`isDeleted: true, isActive: false`) so historical booking records remain intact.
- Zero `any` types.

## Exact Files to Create / Update

### 1. Turf Module (`src/app/modules/turf/`)
- **`turf.validation.ts`:**
  - `getTurfsQuerySchema`: `query` with optional:
    - `search` (string — searches `name`, `location`, `description`)
    - `sportType` (`FOOTBALL | CRICKET | BADMINTON | TENNIS`)
    - `location` (string — case-insensitive `contains`)
    - `minPrice` (coerce number, min 0)
    - `maxPrice` (coerce number, min 0)
    - `sortBy` (enum `"newest" | "price_asc" | "price_desc"`, default `"newest"`)
    - `page` (coerce number, default 1, min 1)
    - `limit` (coerce number, default 6, min 1, max 50)
  - `createTurfSchema`: `body` with:
    - `name` (string, min 3, max 120)
    - `location` (string, min 2, max 150)
    - `sportType` (`FOOTBALL | CRICKET | BADMINTON | TENNIS`)
    - `pricePerHour` (number, int, min 100, max 100000)
    - `imageUrl` (valid URL string)
    - `description` (string, min 10, max 2000)
  - `updateTurfSchema`: `params` (`id`: uuid), `body` (partial of `createTurfSchema.shape` + optional `isActive`: boolean).
  - `turfIdParamSchema`: `params` (`id`: uuid).
- **`turf.service.ts`:**
  - `getAllTurfs(query)`:
    - Build `Prisma.TurfWhereInput` with `isDeleted: false, isActive: true`.
    - Apply `search` (`OR` case-insensitive on `name`, `location`, `description`), `sportType`, `location`, and `pricePerHour` (`gte`/`lte` for `minPrice`/`maxPrice`).
    - Map `sortBy` to `Prisma.TurfOrderByWithRelationInput`:
      - `"price_asc"` → `{ pricePerHour: "asc" }`
      - `"price_desc"` → `{ pricePerHour: "desc" }`
      - `"newest"` → `{ createdAt: "desc" }`
    - Run `findMany` (include `owner: { select: { id: true, name: true, email: true } }`) and `count` in parallel.
    - Return `{ meta: { page, limit, total, totalPage: Math.ceil(total / limit) }, data }`.
  - `getMyTurfs(ownerId: string, query)`:
    - Same pagination support, filtered by `ownerId` and `isDeleted: false` (includes both active and inactive turfs so owner can toggle them).
  - `getTurfById(id: string)`:
    - Find turf where `id` and `isDeleted: false`, include `owner: { select: { id: true, name: true, email: true } }`.
    - If not found → throw `new AppError(404, "Turf not found.")`.
  - `createTurf(ownerId: string, payload)`:
    - Create turf with `ownerId` derived strictly from `req.user.id` (never from `req.body`).
  - `updateTurf(id: string, user: AuthUser, payload)`:
    - Fetch turf (`isDeleted: false`). If not found → `404`.
    - **Ownership Check:** If `user.role !== "ADMIN" && turf.ownerId !== user.id` → throw `new AppError(403, "You can only edit your own turfs.")`.
    - Update and return updated turf.
  - `deleteTurf(id: string, user: AuthUser)`:
    - Fetch turf (`isDeleted: false`). If not found → `404`.
    - **Ownership Check:** If `user.role !== "ADMIN" && turf.ownerId !== user.id` → throw `new AppError(403, "You can only delete your own turfs.")`.
    - Soft delete (`isDeleted: true, isActive: false`) and return `{ id }`.
- **`turf.controller.ts`:**
  - `getAllTurfs` (`200`, with `meta` and `data`)
  - `getMyTurfs` (`200`, with `meta` and `data`)
  - `getTurfById` (`200`)
  - `createTurf` (`201`)
  - `updateTurf` (`200`)
  - `deleteTurf` (`200`)
- **`turf.route.ts`:**
  - `GET /` → `validateRequest(getTurfsQuerySchema)`, `TurfController.getAllTurfs`
  - `GET /my` → `authGuard("OWNER", "ADMIN")`, `validateRequest(getTurfsQuerySchema)`, `TurfController.getMyTurfs` *(Register `/my` BEFORE `/:id`)*
  - `GET /:id` → `validateRequest(turfIdParamSchema)`, `TurfController.getTurfById`
  - `POST /` → `authGuard("OWNER", "ADMIN")`, `validateRequest(createTurfSchema)`, `TurfController.createTurf`
  - `PATCH /:id` → `authGuard("OWNER", "ADMIN")`, `validateRequest(updateTurfSchema)`, `TurfController.updateTurf`
  - `DELETE /:id` → `authGuard("OWNER", "ADMIN")`, `validateRequest(turfIdParamSchema)`, `TurfController.deleteTurf`

### 2. Route Registry (`src/routes/index.ts`)
- Register `{ path: "/turfs", route: TurfRoutes }` in `moduleRoutes`.

## Definition of Done (Verification)
1. Run `npm run typecheck` — **0 errors**.
2. Verify against running server:
   - `POST /api/v1/turfs` as `PLAYER` → `403 Forbidden`.
   - `POST /api/v1/turfs` as `OWNER` → `201 Created`.
   - `GET /api/v1/turfs?search=...&sportType=FOOTBALL&sortBy=price_asc&page=1&limit=6` → `200` with accurate `meta` and filtered/sorted `data`.
   - `PATCH /api/v1/turfs/:id` by a **different** `OWNER` → `403 Forbidden`.
   - `DELETE /api/v1/turfs/:id` by the owning `OWNER` → `200` (and subsequent `GET /api/v1/turfs/:id` returns `404`).
3. **STOP** after verification. Do not proceed to Phase 5.