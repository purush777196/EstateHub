-- CreateEnum
CREATE TYPE "MoveRequestType" AS ENUM ('MOVE_IN', 'MOVE_OUT');

-- CreateEnum
CREATE TYPE "MoveStatus" AS ENUM ('SUBMITTED', 'REQUESTED', 'INSPECTION_PENDING', 'OWNER_APPROVED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "InspectionStatus" AS ENUM ('PENDING', 'SCHEDULED', 'PASSED', 'ISSUES_NOTED');

-- CreateEnum
CREATE TYPE "DepositRefundStatus" AS ENUM ('HELD_IN_ESCROW', 'PENDING_SETTLEMENT', 'PARTIAL_REFUND', 'REFUNDED');

-- CreateTable
CREATE TABLE "tenancy_move_records" (
    "id" UUID NOT NULL,
    "agreement_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "move_type" "MoveRequestType" NOT NULL,
    "move_date" DATE NOT NULL,
    "key_handover_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "electricity_meter_reading" DECIMAL(12,2),
    "water_meter_reading" DECIMAL(12,2),
    "checklist_items" JSONB,
    "reason" TEXT,
    "notes" TEXT,
    "inspection_status" "InspectionStatus" NOT NULL DEFAULT 'PENDING',
    "owner_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "owner_confirmed_at" TIMESTAMP(3),
    "deposit_amount" DECIMAL(15,2) NOT NULL,
    "refund_status" "DepositRefundStatus" NOT NULL DEFAULT 'HELD_IN_ESCROW',
    "refund_amount" DECIMAL(15,2),
    "refund_reference" VARCHAR(120),
    "status" "MoveStatus" NOT NULL DEFAULT 'REQUESTED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenancy_move_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tenancy_move_records_tenant_id_move_type_status_idx" ON "tenancy_move_records"("tenant_id", "move_type", "status");

-- CreateIndex
CREATE INDEX "tenancy_move_records_agreement_id_move_type_idx" ON "tenancy_move_records"("agreement_id", "move_type");

-- Partial unique index to atomically prevent duplicate active move-out requests
CREATE UNIQUE INDEX "tenancy_move_records_active_move_out_unique_idx"
ON "tenancy_move_records"("agreement_id", "tenant_id")
WHERE "move_type" = 'MOVE_OUT' AND "status" IN ('REQUESTED', 'INSPECTION_PENDING', 'OWNER_APPROVED');

-- AddForeignKey
ALTER TABLE "tenancy_move_records" ADD CONSTRAINT "tenancy_move_records_agreement_id_fkey" FOREIGN KEY ("agreement_id") REFERENCES "rental_agreements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenancy_move_records" ADD CONSTRAINT "tenancy_move_records_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenancy_move_records" ADD CONSTRAINT "tenancy_move_records_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenancy_move_records" ADD CONSTRAINT "tenancy_move_records_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
