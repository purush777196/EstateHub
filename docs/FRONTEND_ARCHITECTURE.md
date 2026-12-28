# EstateHub Frontend Architecture

## 1. Directory Structure & Team Ownership

Each of the 12 dashboards lives in an isolated `src/features/<role>/` module to minimize merge conflicts across a 4-member engineering team:

- **Member 1 (PR 001–030):** `src/features/buyer`, `src/features/seller`, `src/features/tenant`
- **Member 2 (PR 031–060):** `src/features/owner`, `src/features/agent`, `src/features/builder`
- **Member 3 (PR 061–090):** `src/features/verification`, `src/features/finance`, `src/features/legal`
- **Member 4 (PR 091–120):** `src/features/marketing`, `src/features/analytics`, `src/features/admin`

## 2. State Management (Zustand)

- `useAuthStore` (`src/store/authStore.ts`): Simulated session, 12-role switching, demo registration, user status toggling.
- `usePropertyStore` (`src/store/propertyStore.ts`): Centralized reactive state for properties, projects, units, enquiries, visits, offers, rental applications, agreements, maintenance tickets, INR transactions, invoices, refunds, verification requests, legal documents, disputes, marketing campaigns, agent leads, complaints, and audit logs.
- `usePreferenceStore` (`src/store/preferenceStore.ts`): Saved favourites, comparison list (up to 4), and recently viewed history.
- `useNotificationStore` (`src/store/notificationStore.ts`): Real-time cross-dashboard notifications with read/unread toggles.
- `useThemeStore` (`src/store/themeStore.ts`): Light/Dark theme, English/Telugu foundation (`en`/`te`), and collapsible sidebar preference.

## 3. Routing & Lazy Loading

- `src/routes/AppRoutes.tsx` lazily loads every public, auth, and dashboard page via `React.lazy` + `Suspense`.
- `RoleProtectedRoute` simulates frontend role access guards and links to `/unauthorized` or `/role-select`.

## 4. Design System & Error Handling

- Palette: Primary `#0F172A`, Secondary `#059669`, Accent `#D4AF37`, Background `#F8FAFC`.
- Top-level `AppErrorBoundary` catches rendering errors; all data tables include search, sorting, pagination, CSV export, and empty states.
