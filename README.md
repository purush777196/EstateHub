# EstateHub – Smart Real Estate Marketplace & Property Management Platform

**Tagline:** *Discover. Invest. Live Better.*

EstateHub is an enterprise-grade real estate marketplace and property management frontend platform engineered with React, TypeScript, Vite, Tailwind CSS, Zustand, Recharts, and Leaflet.

> **Important Scope Notice:** This repository implements the **complete frontend application** using centralized fictional demo datasets and simulated client-side workflows. No Spring Boot backend, PostgreSQL database, real payment gateway, government verification API, or ML model training is active in this phase.

---

## Core Objectives

- Connect 12 distinct real estate stakeholders in one unified platform:
  1. Property Buyers (`/buyer`)
  2. Property Sellers (`/seller`)
  3. Tenants (`/tenant`)
  4. Property Owners (`/owner`)
  5. Real Estate Agents (`/agent`)
  6. Builders & Developers (`/builder`)
  7. Property Verification Officers (`/verification`)
  8. Finance Managers (`/finance`)
  9. Legal Officers (`/legal`)
  10. Marketing Managers (`/marketing`)
  11. Analytics & AI Managers (`/analytics`)
  12. Super Administrators (`/admin`)
- Support Buy, Rent, Commercial, Residential, Apartments, Independent Houses, Villas, Residential Plots, Agricultural Land, Office Spaces, Warehouses, and Construction Projects across 10 Indian cities.

---

## Technology Stack

- **Core:** React 18, TypeScript, Vite
- **Styling & Animation:** Tailwind CSS (Light & Dark modes), Framer Motion, Lucide React
- **Routing & State:** React Router DOM, Zustand (shared cross-dashboard stores)
- **Forms & Validation:** React Hook Form, Zod
- **Charts & Maps:** Recharts, Leaflet, React Leaflet
- **Notifications & Dates:** Sonner, date-fns
- **Testing & Quality:** Vitest, Testing Library, ESLint, TypeScript (`tsc --noEmit`)

---

## Quick Start

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

### Validation Commands

```bash
cd frontend
npm run lint
npm run typecheck
npm run test
npm run build
```

---

## Demo Role Preview Instructions

- Open `/login` or `/role-select`, or use the **Quick 12-Role Switcher** in the header/sidebar.
- Switch instantly between all 12 roles to test cross-dashboard workflows (e.g., Buyer creates an enquiry -> Seller replies; Tenant pays simulated rent -> Owner & Finance reflect it; Seller submits listing -> Verification Officer & Super Admin approve & publish).

---

## Documentation Index

- [Frontend Architecture](docs/FRONTEND_ARCHITECTURE.md)
- [Dashboard & Public Routes](docs/DASHBOARD_ROUTES.md)
- [Future Backend API Integration Plan](docs/API_INTEGRATION_PLAN.md)
- [Feature Inventory](docs/FEATURE_INVENTORY.md)
