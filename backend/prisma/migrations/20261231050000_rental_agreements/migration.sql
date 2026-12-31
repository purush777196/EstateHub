-- CreateEnum
CREATE TYPE "RentalAgreementStatus" AS ENUM ('ACTIVE', 'EXPIRING_SOON', 'EXPIRED', 'RENEWAL_REQUESTED', 'TERMINATED');

-- CreateTable
CREATE TABLE "rental_agreements" (
    "id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "monthly_rent" DECIMAL(15,2) NOT NULL,
    "security_deposit" DECIMAL(15,2) NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "status" "RentalAgreementStatus" NOT NULL DEFAULT 'ACTIVE',
    "terms" TEXT NOT NULL,
    "document_url" VARCHAR(600),
    "document_name" VARCHAR(255),
    "document_content" BYTEA,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rental_agreements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "rental_agreements_tenant_id_status_idx" ON "rental_agreements"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "rental_agreements_owner_id_status_idx" ON "rental_agreements"("owner_id", "status");

-- CreateIndex
CREATE INDEX "rental_agreements_property_id_idx" ON "rental_agreements"("property_id");

-- AddForeignKey
ALTER TABLE "rental_agreements" ADD CONSTRAINT "rental_agreements_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_agreements" ADD CONSTRAINT "rental_agreements_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_agreements" ADD CONSTRAINT "rental_agreements_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
