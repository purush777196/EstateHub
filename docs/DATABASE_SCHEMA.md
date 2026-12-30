# EstateHub Database Schema (PostgreSQL + Prisma)

Database Name: `estatehub_db`
Schema File: `backend/prisma/schema.prisma`

## Enums

- `UserRole`: `BUYER`, `SELLER`, `TENANT`, `PROPERTY_OWNER`, `AGENT`, `BUILDER`, `VERIFICATION_OFFICER`, `FINANCE_MANAGER`, `LEGAL_OFFICER`, `MARKETING_MANAGER`, `ANALYTICS_MANAGER`, `SUPER_ADMIN`
- `AccountStatus`: `ACTIVE`, `INACTIVE`, `SUSPENDED`, `PENDING`
- `PropertyStatus`: `DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `REJECTED`, `PUBLISHED`, `SOLD`, `RENTED`, `ARCHIVED`
- `PropertyListingType`: `SALE`, `RENT`
- `PropertyCategory`: `APARTMENT`, `VILLA`, `INDEPENDENT_HOUSE`, `RESIDENTIAL_PLOT`, `AGRICULTURAL_LAND`, `COMMERCIAL`, `OFFICE`, `WAREHOUSE`
- `NotificationType`: `INFO`, `SUCCESS`, `WARNING`, `ALERT`

## Core Models

1. **User (`users`)**: UUID primary key, unique `email`, optional unique `phone`, `passwordHash`, `role`, `status`, `emailVerified`, timestamps, `archivedAt`.
2. **UserProfile (`user_profiles`)**: 1-to-1 relation with `User`, stores personal details, address, company/RERA metadata, and buyer search preferences (`budgetMin`/`budgetMax` as `Decimal(15,2)`).
3. **Location (`locations`)**: Normalized city, state, locality, pincode, and coordinates (`Decimal(9,6)`) with unique `[city, locality]`.
4. **Property (`properties`)**: Core asset record with `Decimal(15,2)` price, `Decimal(10,2)` areas, `listingType`, `category`, `status`, `locationId`, `ownerId`, optional `agentId`, composite indexes, and `archivedAt`.
5. **PropertyImage (`property_images`)**: Ordered media records linked to `Property` (`onDelete: Cascade`).
6. **Amenity (`amenities`) & PropertyAmenity (`property_amenities`)**: Normalized many-to-many amenity mapping.
7. **Notification (`notifications`)**: User alerts with `isRead` index.
8. **AuditLog (`audit_logs`)**: Actor, role, action, entity type/ID, request ID, IP, and JSON metadata.

## Seeding (`backend/prisma/seed.ts`)

Development seed script idempotently upserts 10 reference Indian cities and 12 property amenities. It refuses to execute when `NODE_ENV=production`.
