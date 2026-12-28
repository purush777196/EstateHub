# EstateHub Routes & Role Ownership

## Public Routes (`PublicLayout`)
- `/` – Home Page
- `/buy`, `/rent`, `/commercial`, `/residential` – Intent Marketplaces
- `/apartments`, `/houses`, `/villas`, `/plots`, `/agricultural-land`, `/warehouses`, `/featured` – Category & Featured Pages
- `/properties/:id` – Property Details, Gallery, EMI Calculator, Map, Enquiry & Visit Forms
- `/compare`, `/map`, `/sell`, `/list-property`
- `/projects`, `/projects/:id`, `/agents`, `/agents/:id`, `/builders`, `/builders/:id`
- `/about`, `/contact`, `/help`, `/faq`, `/blog`, `/blog/:slug`, `/privacy`, `/terms`, `/unauthorized`, `/404`

## Authentication Routes (`AuthLayout`)
- `/login`, `/register`, `/role-select`, `/forgot-password`, `/reset-password`, `/verify-email`, `/verify-otp`, `/profile`

## 12 Dashboards (`DashboardLayout`)
1. **BUYER** (`Member 1`): `/buyer` + `discover`, `saved`, `compare`, `enquiries`, `visits`, `offers`, `purchases`, `financial-tools`, `settings`
2. **SELLER** (`Member 1`): `/seller` + `listings`, `media-pricing`, `enquiries`, `offers`, `appointments`, `sales`, `analytics`, `settings`
3. **TENANT** (`Member 1`): `/tenant` + `discover`, `applications`, `rental`, `payments`, `maintenance`, `move`, `settings`
4. **PROPERTY_OWNER** (`Member 2`): `/owner` + `portfolio`, `tenants`, `rent`, `leases`, `maintenance`, `analytics`, `settings`
5. **AGENT** (`Member 2`): `/agent` + `leads`, `clients`, `properties`, `appointments`, `deals`, `analytics`, `settings`
6. **BUILDER** (`Member 2`): `/builder` + `projects`, `units`, `construction`, `bookings`, `analytics`, `settings`
7. **VERIFICATION_OFFICER** (`Member 3`): `/verification` + `requests`, `documents`, `inspections`, `reports`, `settings`
8. **FINANCE_MANAGER** (`Member 3`): `/finance` + `transactions`, `invoices`, `commissions`, `reconciliation`, `reports`, `settings`
9. **LEGAL_OFFICER** (`Member 3`): `/legal` + `documents`, `agreements`, `reviews`, `compliance`, `disputes`, `settings`
10. **MARKETING_MANAGER** (`Member 4`): `/marketing` + `campaigns`, `featured`, `audience`, `analytics`, `settings`
11. **ANALYTICS_MANAGER** (`Member 4`): `/analytics` + `prices`, `valuation`, `geo`, `forecasts`, `settings`
12. **SUPER_ADMIN** (`Member 4`): `/admin` + `users`, `properties`, `partners`, `complaints`, `config`, `audit`, `settings`
