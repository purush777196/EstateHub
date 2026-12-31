-- CreateEnum
CREATE TYPE "RentPaymentStatus" AS ENUM ('PENDING', 'SUCCESSFUL', 'FAILED');

-- CreateTable
CREATE TABLE "rent_payments" (
    "id" UUID NOT NULL,
    "agreement_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "amount" DECIMAL(15,2) NOT NULL,
    "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
    "billing_month" VARCHAR(7) NOT NULL,
    "due_date" DATE NOT NULL,
    "payment_method" VARCHAR(30) NOT NULL,
    "status" "RentPaymentStatus" NOT NULL DEFAULT 'PENDING',
    "idempotency_key" VARCHAR(120) NOT NULL,
    "transaction_ref" VARCHAR(100) NOT NULL,
    "razorpay_order_id" VARCHAR(100),
    "razorpay_payment_id" VARCHAR(100),
    "receipt_number" VARCHAR(80),
    "failure_reason" TEXT,
    "paid_at" TIMESTAMP(3),
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rent_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "rent_payments_transaction_ref_key" ON "rent_payments"("transaction_ref");

-- CreateIndex
CREATE UNIQUE INDEX "rent_payments_receipt_number_key" ON "rent_payments"("receipt_number");

-- CreateIndex
CREATE UNIQUE INDEX "rent_payments_tenant_id_idempotency_key_key" ON "rent_payments"("tenant_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "rent_payments_agreement_id_billing_month_status_idx" ON "rent_payments"("agreement_id", "billing_month", "status");

-- CreateIndex
CREATE INDEX "rent_payments_tenant_id_status_idx" ON "rent_payments"("tenant_id", "status");

-- AddForeignKey
ALTER TABLE "rent_payments" ADD CONSTRAINT "rent_payments_agreement_id_fkey" FOREIGN KEY ("agreement_id") REFERENCES "rental_agreements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rent_payments" ADD CONSTRAINT "rent_payments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rent_payments" ADD CONSTRAINT "rent_payments_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rent_payments" ADD CONSTRAINT "rent_payments_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;
