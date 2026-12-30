# EstateHub Backend (Node.js + Express + TypeScript + PostgreSQL + Prisma)

## Requirements

- Node.js 20+ LTS (verified on v22.17.1)
- npm 10+
- PostgreSQL 15+ running locally on port `5432`

## Windows PostgreSQL Setup

1. Install PostgreSQL for Windows (via EnterpriseDB installer or `winget install PostgreSQL.PostgreSQL`).
2. Create the database:
   ```powershell
   psql -U postgres -c "CREATE DATABASE estatehub_db;"
   ```
3. Copy `.env.example` to `.env` and update `DATABASE_URL`:
   ```env
   DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/estatehub_db
   ```

## Commands (Windows PowerShell)

```powershell
npm install
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
npm run dev
```

### Verification & Build Scripts

```powershell
npm run typecheck
npm run lint
npm run test
npm run build
npm start
```

## Endpoints (PR 111)

- `GET /api/health` – service uptime check
- `GET /api/ready` – live PostgreSQL readiness (`SELECT 1` via Prisma)
- `GET /api/docs` – interactive Swagger/OpenAPI UI
