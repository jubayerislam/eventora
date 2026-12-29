-- Security / integrity hardening (audit 2026-12-23)

-- ---------------------------------------------------------------------------
-- BookingStatus: drop the unused PROCESSING value (map any existing rows to PENDING)
-- ---------------------------------------------------------------------------
UPDATE "booking" SET "status" = 'PENDING' WHERE "status"::text = 'PROCESSING';

BEGIN;
CREATE TYPE "BookingStatus_new" AS ENUM ('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED');
ALTER TABLE "booking" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "booking" ALTER COLUMN "status" TYPE "BookingStatus_new" USING ("status"::text::"BookingStatus_new");
ALTER TYPE "BookingStatus" RENAME TO "BookingStatus_old";
ALTER TYPE "BookingStatus_new" RENAME TO "BookingStatus";
DROP TYPE "BookingStatus_old";
ALTER TABLE "booking" ALTER COLUMN "status" SET DEFAULT 'PENDING';
COMMIT;

-- ---------------------------------------------------------------------------
-- Booking / Payment history must never be cascade-deleted -> ON DELETE RESTRICT
-- ---------------------------------------------------------------------------
ALTER TABLE "booking" DROP CONSTRAINT "booking_event_id_fkey";
ALTER TABLE "booking" DROP CONSTRAINT "booking_customer_id_fkey";
ALTER TABLE "payment" DROP CONSTRAINT "payment_booking_id_fkey";

ALTER TABLE "booking" ADD CONSTRAINT "booking_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "booking" ADD CONSTRAINT "booking_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment" ADD CONSTRAINT "payment_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Indexes: remove duplicates of UNIQUE indexes, drop global unique event title,
-- add the indexes used by the public listing / owner queries
-- ---------------------------------------------------------------------------
DROP INDEX IF EXISTS "admin_email_index";
DROP INDEX IF EXISTS "customer_email_index";
DROP INDEX IF EXISTS "owner_email_index";
DROP INDEX IF EXISTS "event_title_key";

CREATE INDEX "event_owner_id_index" ON "event"("owner_id");
CREATE INDEX "event_public_listing_index" ON "event"("status", "isActive", "isDeleted");

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------
-- Owner.rating was never written by the application
ALTER TABLE "owner" DROP COLUMN "rating";

-- Unpaid booking expiry (seats are released after this time)
ALTER TABLE "booking" ADD COLUMN "expires_at" TIMESTAMP(3);
CREATE INDEX "booking_expiry_index" ON "booking"("status", "payment_status", "expires_at");

-- Stripe references, so a booking never gets more than one live checkout session
ALTER TABLE "payment" ADD COLUMN "stripe_payment_intent_id" TEXT,
ADD COLUMN "stripe_session_id" TEXT;
CREATE UNIQUE INDEX "payment_stripe_session_id_key" ON "payment"("stripe_session_id");
CREATE UNIQUE INDEX "payment_stripe_payment_intent_id_key" ON "payment"("stripe_payment_intent_id");

-- ---------------------------------------------------------------------------
-- CHECK constraints (Prisma cannot express these in the schema)
-- ---------------------------------------------------------------------------
-- Repair rows that an earlier overbooking race may have left negative
UPDATE "event" SET "remaining_seats" = 0 WHERE "remaining_seats" < 0;
ALTER TABLE "event" ADD CONSTRAINT "event_remaining_seats_nonnegative" CHECK ("remaining_seats" >= 0);
ALTER TABLE "event" ADD CONSTRAINT "event_capacity_nonnegative" CHECK ("capacity" >= 0);

UPDATE "review" SET "rating" = LEAST(GREATEST("rating", 1), 5) WHERE "rating" < 1 OR "rating" > 5;
ALTER TABLE "review" ADD CONSTRAINT "review_rating_range" CHECK ("rating" BETWEEN 1 AND 5);

-- Old bookings created through the unvalidated pay-later endpoint may hold seats <= 0.
-- NOT VALID: enforced for every new/updated row without failing on such legacy rows.
ALTER TABLE "booking" ADD CONSTRAINT "booking_seats_positive" CHECK ("seats" > 0) NOT VALID;
