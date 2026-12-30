# API Integration Plan (Node.js + Express + PostgreSQL + Prisma + FastAPI)

## Environment Configuration (`frontend/.env.example`)
- `VITE_API_BASE_URL=http://localhost:5000/api`
- `VITE_AI_API_BASE_URL=http://localhost:8000`
- `VITE_USE_MOCK_API=true`

## Adapter Strategy (`src/services/apiClient.ts`)
- `backendApiClient` exposes typed `get`, `post`, `put`, `patch`, `delete` methods with request timeouts and structured error reporting.
- `healthService` connects directly to `GET /api/health` and `GET /api/ready` via `backendApiClient`.
- When `VITE_USE_MOCK_API=true`, domain modules continue using Zustand/mock services while preserving real API error handling when `VITE_USE_MOCK_API=false`.

## Planned Express.js REST Modules (PR 001–120)
- `POST /api/auth/login`, `POST /api/auth/register`, `GET /api/users/me` (PR 112–113)
- `GET/POST /api/properties`, `PATCH /api/properties/:id/status`
- `GET/PUT /api/buyer/profile`, `GET/POST /api/enquiries`, `GET/POST /api/visits`, `GET/POST /api/offers`
- `GET/POST /api/rentals/applications`, `GET/POST /api/rentals/agreements`, `POST /api/rentals/payments`
- `GET/POST /api/maintenance`, `GET/POST /api/projects`, `GET/PATCH /api/verifications/:id`
- `GET/POST /api/finance/transactions`, `GET/PATCH /api/legal/documents/:id`
- `GET/POST /api/marketing/campaigns`, `GET /api/admin/audit-logs`

## Proposed FastAPI AI Endpoints
- `POST /v1/valuation/estimate`
- `POST /v1/recommendations/match`
- `GET /v1/forecasts/market-index`
