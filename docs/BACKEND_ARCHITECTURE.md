# EstateHub Backend Architecture

## Overview

The EstateHub backend is built with **Node.js**, **Express.js**, **TypeScript**, **PostgreSQL**, and **Prisma ORM**. It exposes version-ready REST APIs under `/api` and is structured for parallel development across 4 engineers covering PR 001 to PR 120.

## Layered Architecture

1. **Routes (`src/routes/`) & Modules (`src/modules/`):** Route registration, middleware attachment, and Zod input validation.
2. **Controllers (`src/controllers/`):** HTTP request parsing and standardized response formatting via `sendSuccess`, `sendError`, and `sendPaginated`.
3. **Services (`src/services/`):** Business rules, workflow transitions, and transaction orchestration.
4. **Repositories (`src/repositories/`):** Typed data access using the shared Prisma Client singleton (`src/config/database.ts`).

## Security & Middleware Pipeline

- `attachRequestId` – attaches/propagates `X-Request-Id` UUID per request.
- `helmet()` – security headers.
- `cors(buildCorsOptions())` – configurable allowlist via `FRONTEND_URL`.
- `express.json({ limit: '1mb' })` – bounded request payloads.
- `requestLogger` – Pino HTTP structured logging with sensitive field redaction (`authorization`, `cookie`, `password`, `token`, `DATABASE_URL`).
- `apiRateLimiter` – Express rate limiting under `/api`.
- `notFoundHandler` & `errorHandler` – maps `ApiError`, `ZodError`, malformed JSON `SyntaxError`, and Prisma errors (`P2002`, `P2025`, `P2003`, `P2023`) cleanly without leaking stack traces in production.

## Team Ownership & Migration Coordination

- **Member 1 (PR 001–030):** `modules/buyer`, `modules/seller`, `modules/tenant`
- **Member 2 (PR 031–060):** `modules/owner`, `modules/agent`, `modules/builder`
- **Member 3 (PR 061–090):** `modules/verification`, `modules/finance`, `modules/legal`
- **Member 4 (PR 091–120):** `modules/marketing`, `modules/analytics`, `modules/admin` + Core Security (`auth`, `users`, `notifications`)

### Prisma Migration Workflow (4-Member Team)

1. Never edit previously committed migration files inside `prisma/migrations/`.
2. Pull the latest `main` / integration branch before running `npx prisma migrate dev --name <feature_slug>`.
3. Coordinate schema PRs in small, additive migrations (new tables or nullable columns first).
4. Never run destructive resets (`migrate reset`) on shared or production databases.

## Future Authentication & RBAC Integration

- **PR 112 (Authentication):** Will implement password hashing (`argon2`/`bcrypt`), HTTP-only cookie sessions, CSRF protection, and login/registration endpoints in `src/modules/auth/`.
- **PR 113 (RBAC):** Will add role guards (`UserRole` enum) and resource ownership middleware across all dashboard modules.
