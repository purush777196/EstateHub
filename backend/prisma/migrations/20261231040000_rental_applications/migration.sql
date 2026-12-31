-- CreateEnum
CREATE TYPE "RentalApplicationStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'WITHDRAWN');

-- CreateTable
CREATE TABLE "rental_applications" (
    "id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "move_in_date" DATE NOT NULL,
    "lease_duration_months" INTEGER NOT NULL,
    "occupants_count" INTEGER NOT NULL,
    "monthly_rent" DECIMAL(15,2) NOT NULL,
    "employment_info" VARCHAR(300) NOT NULL,
    "applicant_name" VARCHAR(150) NOT NULL,
    "applicant_phone" VARCHAR(30) NOT NULL,
    "message" TEXT,
    "status" "RentalApplicationStatus" NOT NULL DEFAULT 'SUBMITTED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rental_applications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "rental_applications_tenant_id_status_idx" ON "rental_applications"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "rental_applications_owner_id_status_idx" ON "rental_applications"("owner_id", "status");

-- CreateIndex
CREATE INDEX "rental_applications_property_id_tenant_id_idx" ON "rental_applications"("property_id", "tenant_id");

-- Partial unique index to atomically prevent duplicate active applications per tenant and property
CREATE UNIQUE INDEX "rental_applications_active_unique_idx"
ON "rental_applications"("property_id", "tenant_id")
WHERE "status" IN ('SUBMITTED', 'UNDER_REVIEW', 'APPROVED');

-- AddForeignKey
ALTER TABLE "rental_applications" ADD CONSTRAINT "rental_applications_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_applications" ADD CONSTRAINT "rental_applications_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_applications" ADD CONSTRAINT "rental_applications_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
