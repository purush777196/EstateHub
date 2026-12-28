# API Integration Plan (Spring Boot + PostgreSQL + FastAPI)

## Environment Configuration (`frontend/.env.example`)
- `VITE_API_BASE_URL=http://localhost:8080/api`
- `VITE_AI_API_BASE_URL=http://localhost:8000`
- `VITE_USE_MOCK_API=true`

## Adapter Strategy (`src/services/apiClient.ts`)
- When `VITE_USE_MOCK_API=true`, domain services return mock datasets from Zustand stores.
- When `VITE_USE_MOCK_API=false`, `springApiClient` and `aiApiClient` send real HTTP requests and return explicit unavailable/HTTP errors without silently falling back to mock data.

## Proposed REST Endpoints (Java Spring Boot)
- `POST /api/auth/login`, `POST /api/auth/register`, `GET /api/users/me`
- `GET/POST /api/properties`, `PATCH /api/properties/{id}/status`
- `GET/POST /api/enquiries`, `PATCH /api/enquiries/{id}/reply`
- `GET/POST /api/visits`, `PATCH /api/visits/{id}/status`
- `GET/POST /api/offers`, `PATCH /api/offers/{id}/decision`
- `GET/POST /api/rentals/applications`, `GET/POST /api/rentals/agreements`, `POST /api/rentals/payments`
- `GET/POST /api/maintenance`, `PATCH /api/maintenance/{id}/status`
- `GET/POST /api/projects`, `POST /api/projects/units/{unitId}/book`
- `GET/PATCH /api/verifications/{id}`, `GET/PATCH /api/legal/documents/{id}`
- `GET/POST /api/finance/transactions`, `GET/POST /api/finance/invoices`, `PATCH /api/finance/refunds/{id}`
- `GET/POST /api/marketing/campaigns`, `GET /api/admin/audit-logs`

## Proposed FastAPI AI Endpoints
- `POST /v1/valuation/estimate`
- `POST /v1/recommendations/match`
- `GET /v1/forecasts/market-index`
