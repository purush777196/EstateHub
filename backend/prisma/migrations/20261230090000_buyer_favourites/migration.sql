-- CreateTable
CREATE TABLE "buyer_favourites" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "buyer_favourites_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "buyer_favourites_user_id_property_id_key" ON "buyer_favourites"("user_id", "property_id");

-- CreateIndex
CREATE INDEX "buyer_favourites_user_id_idx" ON "buyer_favourites"("user_id");

-- CreateIndex
CREATE INDEX "buyer_favourites_property_id_idx" ON "buyer_favourites"("property_id");

-- AddForeignKey
ALTER TABLE "buyer_favourites" ADD CONSTRAINT "buyer_favourites_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buyer_favourites" ADD CONSTRAINT "buyer_favourites_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;
