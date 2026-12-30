# EstateHub Feature Inventory

## Implemented Working Demo Features
- **Public Marketplace:** Hero multi-tab search, 10-city filter, category pages, Grid/List/Map views, comparison (up to 4), property details gallery + floor plan + Leaflet map + EMI calculator, agent/builder/project directories, blog, FAQ, legal notices.
- **All 12 Role Dashboards & Subpages:** Buyer, Seller, Tenant, Property Owner, Real Estate Agent, Builder & Developer, Verification Officer, Finance Manager, Legal Officer, Marketing Manager, Analytics & AI Manager, Super Admin.
- **11 Cross-Dashboard Workflows:** Live Zustand state sync across enquiry->reply, visit->confirm, listing->verify->publish, rental app->approve, maintenance->assign->resolve, rent payment->finance ledger, offer->counteroffer, builder unit booking, legal document review, marketing featured showcase, admin moderation.

## Features Requiring Future Backend Integration
- Real session/JWT authentication & RBAC enforcement in Express.js (`PR 112–113`).
- PostgreSQL persistence via Prisma for domain listings, leases, invoices, and audit logs.
- Payment gateway settlement (Razorpay/UPI) & S3 media storage.
- Real RERA / government land registry integrations.

## Features Requiring Future AI Integration (FastAPI)
- Trained ML property valuation & price-per-sq.ft. forecasting models.
- Personalized collaborative filtering property recommendations.
