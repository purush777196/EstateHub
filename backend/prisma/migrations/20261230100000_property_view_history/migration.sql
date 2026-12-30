-- CreateTable
CREATE TABLE "property_view_history" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "viewed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "property_view_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "property_view_history_user_id_property_id_key" ON "property_view_history"("user_id", "property_id");

-- CreateIndex
CREATE INDEX "property_view_history_user_id_viewed_at_idx" ON "property_view_history"("user_id", "viewed_at" DESC);

-- CreateIndex
CREATE INDEX "property_view_history_property_id_idx" ON "property_view_history"("property_id");

-- AddForeignKey
ALTER TABLE "property_view_history" ADD CONSTRAINT "property_view_history_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_view_history" ADD CONSTRAINT "property_view_history_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;
