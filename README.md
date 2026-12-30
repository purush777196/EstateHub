# EstateHub – Smart Real Estate Marketplace & Property Management Platform

**Tagline:** *Discover. Invest. Live Better.*

EstateHub is an enterprise-grade real estate marketplace and property management platform powered by a **React + TypeScript + Vite** frontend (12 role-based dashboards) and a **Node.js + Express.js + TypeScript + PostgreSQL + Prisma ORM** backend.

---

## Technology Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, React Router DOM, Zustand, Recharts, Leaflet, Framer Motion, Zod, Sonner
- **Backend:** Node.js (LTS), Express.js, TypeScript, PostgreSQL, Prisma ORM, Prisma Migrate, Zod, Helmet, CORS, express-rate-limit, Pino structured logging, Swagger/OpenAPI
- **AI Services (Planned):** Python FastAPI
- **Testing & Quality:** Vitest, Supertest, Testing Library, ESLint

---

## Installation & Quick Start (Windows PowerShell)

### 1. Install dependencies (root, frontend, and backend)

```powershell
npm run install:all
```

### 2. Configure environment variables

```powershell
Copy-Item frontend\.env.example frontend\.env
Copy-Item backend\.env.example backend\.env
```

Edit `backend\.env` with your local PostgreSQL credentials for database `estatehub_db`.

### 3. Prepare PostgreSQL, Prisma Migration & Seed

```powershell
cd backend
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate -- --name init
npm run prisma:seed
cd ..
```

### 4. Run Frontend & Backend Together

```powershell
npm run dev
```

Or run individually:

```powershell
npm run dev:frontend
npm run dev:backend
```

### Development URLs

- **Frontend:** http://localhost:5173
- **Backend API:** http://localhost:5000
- **Health Check:** http://localhost:5000/api/health
- **Database Readiness:** http://localhost:5000/api/ready
- **Swagger API Docs:** http://localhost:5000/api/docs

---

## Root Scripts

- `npm run dev` – runs frontend and backend concurrently
- `npm run dev:frontend` / `npm run dev:backend`
- `npm run build:frontend` / `npm run build:backend`
- `npm run test:frontend` / `npm run test:backend`

---

## Documentation Index

- [Backend README](backend/README.md)
- [Backend Architecture](docs/BACKEND_ARCHITECTURE.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [API Integration Plan](docs/API_INTEGRATION_PLAN.md)
- [Frontend Architecture](docs/FRONTEND_ARCHITECTURE.md)
- [Dashboard Routes](docs/DASHBOARD_ROUTES.md)
- [Feature Inventory](docs/FEATURE_INVENTORY.md)
