-- CreateEnum
CREATE TYPE "OfferStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'COUNTERED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN');

-- CreateTable
CREATE TABLE "purchase_offers" (
    "id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "buyer_id" UUID NOT NULL,
    "seller_id" UUID NOT NULL,
    "asking_price" DECIMAL(15,2) NOT NULL,
    "offer_amount" DECIMAL(15,2) NOT NULL,
    "counter_amount" DECIMAL(15,2),
    "status" "OfferStatus" NOT NULL DEFAULT 'SUBMITTED',
    "message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "purchase_offers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "offer_timeline_events" (
    "id" UUID NOT NULL,
    "offer_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "actor_name" VARCHAR(150) NOT NULL,
    "action" VARCHAR(250) NOT NULL,
    "amount" DECIMAL(15,2),
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "offer_timeline_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "purchase_offers_buyer_id_status_idx" ON "purchase_offers"("buyer_id", "status");

-- CreateIndex
CREATE INDEX "purchase_offers_property_id_buyer_id_idx" ON "purchase_offers"("property_id", "buyer_id");

-- CreateIndex
CREATE INDEX "purchase_offers_seller_id_idx" ON "purchase_offers"("seller_id");

-- CreateIndex
CREATE INDEX "offer_timeline_events_offer_id_created_at_idx" ON "offer_timeline_events"("offer_id", "created_at");

-- AddForeignKey
ALTER TABLE "purchase_offers" ADD CONSTRAINT "purchase_offers_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_offers" ADD CONSTRAINT "purchase_offers_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_offers" ADD CONSTRAINT "purchase_offers_seller_id_fkey" FOREIGN KEY ("seller_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_timeline_events" ADD CONSTRAINT "offer_timeline_events_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "purchase_offers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_timeline_events" ADD CONSTRAINT "offer_timeline_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
