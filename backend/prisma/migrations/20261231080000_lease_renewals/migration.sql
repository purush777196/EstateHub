-- CreateEnum
CREATE TYPE "LeaseRenewalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN');

-- CreateTable
CREATE TABLE "lease_renewal_requests" (
    "id" UUID NOT NULL,
    "agreement_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "proposed_duration_months" INTEGER NOT NULL,
    "proposed_start_date" DATE NOT NULL,
    "proposed_end_date" DATE NOT NULL,
    "message" TEXT,
    "owner_decision_note" TEXT,
    "status" "LeaseRenewalStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lease_renewal_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lease_renewal_requests_tenant_id_status_idx" ON "lease_renewal_requests"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "lease_renewal_requests_owner_id_status_idx" ON "lease_renewal_requests"("owner_id", "status");

-- CreateIndex
CREATE INDEX "lease_renewal_requests_agreement_id_status_idx" ON "lease_renewal_requests"("agreement_id", "status");

-- Partial unique index to atomically prevent duplicate pending lease renewal requests
CREATE UNIQUE INDEX "lease_renewal_requests_pending_unique_idx"
ON "lease_renewal_requests"("agreement_id", "tenant_id")
WHERE "status" = 'PENDING';

-- AddForeignKey
ALTER TABLE "lease_renewal_requests" ADD CONSTRAINT "lease_renewal_requests_agreement_id_fkey" FOREIGN KEY ("agreement_id") REFERENCES "rental_agreements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lease_renewal_requests" ADD CONSTRAINT "lease_renewal_requests_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lease_renewal_requests" ADD CONSTRAINT "lease_renewal_requests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lease_renewal_requests" ADD CONSTRAINT "lease_renewal_requests_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
