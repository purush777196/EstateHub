-- CreateEnum
CREATE TYPE "CampaignObjective" AS ENUM ('LEAD_GENERATION', 'BRAND_AWARENESS', 'LUXURY_SHOWCASE', 'PROJECT_LAUNCH', 'CONVERSION');

-- CreateEnum
CREATE TYPE "CampaignChannel" AS ENUM ('SEARCH', 'SOCIAL', 'EMAIL', 'FEATURED_BANNER');

-- CreateEnum
CREATE TYPE "CampaignStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "marketing_campaigns" (
    "id" UUID NOT NULL,
    "manager_id" UUID NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "description" TEXT NOT NULL,
    "objective" "CampaignObjective" NOT NULL,
    "target_audience" VARCHAR(200) NOT NULL,
    "target_city" VARCHAR(100) NOT NULL,
    "channel" "CampaignChannel" NOT NULL DEFAULT 'FEATURED_BANNER',
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "budget" DECIMAL(15,2) NOT NULL,
    "spent" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "leads_generated" INTEGER NOT NULL DEFAULT 0,
    "status" "CampaignStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "marketing_campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "marketing_campaigns_manager_id_status_idx" ON "marketing_campaigns"("manager_id", "status");

-- CreateIndex
CREATE INDEX "marketing_campaigns_status_start_date_idx" ON "marketing_campaigns"("status", "start_date");

-- AddForeignKey
ALTER TABLE "marketing_campaigns" ADD CONSTRAINT "marketing_campaigns_manager_id_fkey" FOREIGN KEY ("manager_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
