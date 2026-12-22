# TECH_STACK.md — TurfSync Backend

## 1. Runtime & Core Frameworks
- **Runtime:** Node.js (v20+ LTS)
- **Language:** TypeScript (`strict: true`, `target: ES2020`, `module: commonjs`)
- **Framework:** Express.js (`^4.21.2`)
- **Database:** PostgreSQL (Neon / Supabase)
- **ORM:** Prisma (`^5.22.0` — use Prisma v5 for stable CommonJS + Vercel serverless compatibility)

## 2. Libraries & Packages
### Production Dependencies
- `express`, `cors`, `dotenv`, `cookie-parser`, `helmet`
- `@prisma/client`
- `zod` (`^3.24.0`) — Request validation
- `bcryptjs` — Password hashing (salt rounds = `10`)
- `jsonwebtoken` — JWT signing & verification
- `google-auth-library` — Server-side Google ID token verification
- `stripe` — Stripe Sandbox Checkout & server-side payment verification

> **Note:** Do NOT install `express-rate-limit`. We implement custom TypeScript **Sliding Window** and **Token Bucket** rate limiters from scratch in Phase 7.

### Dev Dependencies
- `typescript`, `ts-node-dev`, `tsx`
- `prisma`
- `@types/node`, `@types/express`, `@types/cors`, `@types/cookie-parser`, `@types/bcryptjs`, `@types/jsonwebtoken`

## 3. Environment Variables (`.env.example`)
```env
PORT=5000
NODE_ENV=development
DATABASE_URL="postgresql://user:password@host:5432/turfsync?sslmode=require"

JWT_SECRET="replace-with-strong-32-char-secret"
JWT_EXPIRES_IN="7d"

GOOGLE_CLIENT_ID="your-google-oauth-client-id.apps.googleusercontent.com"

STRIPE_SECRET_KEY="sk_test_your_stripe_sandbox_secret_key"

CLIENT_URL="http://localhost:3000"
DISABLE_RATE_LIMIT="false"
```

## 4. API & Middleware Conventions
- **Base Prefix:** `/api/v1`
- **Health Check:** `GET /` returns `200 OK` with `{ success: true, message: "TurfSync API is running" }`.
- **Auth Header:** `Authorization: Bearer <token>` (also fallback to `req.cookies?.accessToken` in `authGuard`).
- **Deployment Target:** Vercel Serverless (`api/index.ts` exporting `app` from `src/app.ts` + `vercel.json`).
- **CORS:** Allow `process.env.CLIENT_URL` and `http://localhost:3000` with `credentials: true`.