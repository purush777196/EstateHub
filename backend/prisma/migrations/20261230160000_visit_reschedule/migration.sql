BEGIN;

ALTER TABLE "property_visits"
  ADD COLUMN "requested_date" DATE,
  ADD COLUMN "requested_slot" VARCHAR(30),
  ADD COLUMN "requested_notes" TEXT,
  ADD COLUMN "original_status" "VisitStatus",
  ADD COLUMN "seller_decision" VARCHAR(40);

-- A pending move still occupies the original confirmed slot.
CREATE UNIQUE INDEX "visit_confirmed_host_slot" ON "property_visits" ("host_id", "scheduled_date", "time_slot")
  WHERE status = 'CONFIRMED' OR (status = 'RESCHEDULED' AND original_status = 'CONFIRMED');
CREATE UNIQUE INDEX "visit_confirmed_buyer_slot" ON "property_visits" ("buyer_id", "scheduled_date", "time_slot")
  WHERE status = 'CONFIRMED' OR (status = 'RESCHEDULED' AND original_status = 'CONFIRMED');
CREATE UNIQUE INDEX "visit_confirmed_property_slot" ON "property_visits" ("property_id", "scheduled_date", "time_slot")
  WHERE status = 'CONFIRMED' OR (status = 'RESCHEDULED' AND original_status = 'CONFIRMED');

COMMIT;
