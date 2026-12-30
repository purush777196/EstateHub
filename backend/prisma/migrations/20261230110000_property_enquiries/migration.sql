-- CreateEnum
CREATE TYPE "EnquiryStatus" AS ENUM ('PENDING', 'RESPONDED', 'CLOSED');

-- CreateTable
CREATE TABLE "property_enquiries" (
    "id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "buyer_id" UUID NOT NULL,
    "recipient_id" UUID NOT NULL,
    "subject" VARCHAR(180) NOT NULL,
    "message" TEXT NOT NULL,
    "status" "EnquiryStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "property_enquiries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enquiry_responses" (
    "id" UUID NOT NULL,
    "enquiry_id" UUID NOT NULL,
    "sender_id" UUID NOT NULL,
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enquiry_responses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "property_enquiries_buyer_id_status_idx" ON "property_enquiries"("buyer_id", "status");

-- CreateIndex
CREATE INDEX "property_enquiries_recipient_id_idx" ON "property_enquiries"("recipient_id");

-- CreateIndex
CREATE INDEX "property_enquiries_property_id_idx" ON "property_enquiries"("property_id");

-- CreateIndex
CREATE INDEX "enquiry_responses_enquiry_id_created_at_idx" ON "enquiry_responses"("enquiry_id", "created_at");

-- AddForeignKey
ALTER TABLE "property_enquiries" ADD CONSTRAINT "property_enquiries_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_enquiries" ADD CONSTRAINT "property_enquiries_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_enquiries" ADD CONSTRAINT "property_enquiries_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiry_responses" ADD CONSTRAINT "enquiry_responses_enquiry_id_fkey" FOREIGN KEY ("enquiry_id") REFERENCES "property_enquiries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiry_responses" ADD CONSTRAINT "enquiry_responses_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
