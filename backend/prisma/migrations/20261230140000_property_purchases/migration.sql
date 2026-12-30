-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('PENDING', 'CONFIRMED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PurchaseStatus" AS ENUM ('BOOKING_CONFIRMED', 'DOCUMENTATION_REVIEW', 'LOAN_SANCTIONED', 'REGISTRATION_PENDING', 'COMPLETED');

-- CreateEnum
CREATE TYPE "MilestoneStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED');

-- CreateTable
CREATE TABLE "property_purchases" (
    "id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "buyer_id" UUID NOT NULL,
    "seller_id" UUID NOT NULL,
    "agreed_amount" DECIMAL(15,2) NOT NULL,
    "booking_status" "BookingStatus" NOT NULL DEFAULT 'CONFIRMED',
    "purchase_status" "PurchaseStatus" NOT NULL DEFAULT 'BOOKING_CONFIRMED',
    "progress_percent" INTEGER NOT NULL DEFAULT 25,
    "documentation_checklist" JSONB NOT NULL,
    "purchased_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "property_purchases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_milestones" (
    "id" UUID NOT NULL,
    "purchase_id" UUID NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "description" TEXT,
    "amount" DECIMAL(15,2) NOT NULL,
    "due_date" DATE NOT NULL,
    "paid_at" TIMESTAMP(3),
    "status" "MilestoneStatus" NOT NULL DEFAULT 'PENDING',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchase_milestones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "property_purchases_buyer_id_purchase_status_idx" ON "property_purchases"("buyer_id", "purchase_status");

-- CreateIndex
CREATE INDEX "property_purchases_property_id_idx" ON "property_purchases"("property_id");

-- CreateIndex
CREATE INDEX "purchase_milestones_purchase_id_sort_order_idx" ON "purchase_milestones"("purchase_id", "sort_order");

-- AddForeignKey
ALTER TABLE "property_purchases" ADD CONSTRAINT "property_purchases_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_purchases" ADD CONSTRAINT "property_purchases_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_purchases" ADD CONSTRAINT "property_purchases_seller_id_fkey" FOREIGN KEY ("seller_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_milestones" ADD CONSTRAINT "purchase_milestones_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "property_purchases"("id") ON DELETE CASCADE ON UPDATE CASCADE;
