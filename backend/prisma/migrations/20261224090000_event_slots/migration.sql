-- A1: event dates & time slots. Seat accounting moves from "event" to "event_slot".
-- Safe for existing data: every existing event gets one slot and every existing booking is attached to it.

-- CreateEnum
CREATE TYPE "SlotStatus" AS ENUM ('OPEN', 'CANCELLED');

-- CreateTable
CREATE TABLE "event_slot" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "start_at" TIMESTAMP(3) NOT NULL,
    "end_at" TIMESTAMP(3) NOT NULL,
    "capacity" INTEGER NOT NULL,
    "remaining_seats" INTEGER NOT NULL,
    "status" "SlotStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_slot_pkey" PRIMARY KEY ("id")
);

-- CHECK constraints (Prisma cannot express these in the schema)
ALTER TABLE "event_slot" ADD CONSTRAINT "event_slot_capacity_nonnegative" CHECK ("capacity" >= 0);
ALTER TABLE "event_slot" ADD CONSTRAINT "event_slot_remaining_seats_range" CHECK ("remaining_seats" >= 0 AND "remaining_seats" <= "capacity");
ALTER TABLE "event_slot" ADD CONSTRAINT "event_slot_end_after_start" CHECK ("end_at" > "start_at");

-- CreateIndex
CREATE INDEX "event_slot_event_start_index" ON "event_slot"("event_id", "start_at");
CREATE INDEX "event_slot_status_start_index" ON "event_slot"("status", "start_at");

-- AddForeignKey
ALTER TABLE "event_slot" ADD CONSTRAINT "event_slot_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Backfill: one "legacy" slot per existing event.
-- Start = 09:00 Asia/Dhaka on (later of event.createdAt and the migration time) + 7 days, 2 hours long,
-- so existing events stay bookable after the upgrade. Seats are copied from the event.
-- ---------------------------------------------------------------------------
INSERT INTO "event_slot" ("id", "event_id", "start_at", "end_at", "capacity", "remaining_seats", "status", "createdAt", "updatedAt")
SELECT
    gen_random_uuid()::text,
    e."id",
    s.start_at,
    s.start_at + INTERVAL '2 hours',
    GREATEST(e."capacity", 0),
    LEAST(GREATEST(e."remaining_seats", 0), GREATEST(e."capacity", 0)),
    'OPEN',
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "event" e
-- Asia/Dhaka is a fixed UTC+06:00 offset (no DST), so plain arithmetic is session-timezone independent:
-- local midnight = date_trunc('day', utc + 6h) - 6h; 09:00 local = local midnight + 9h.
CROSS JOIN LATERAL (
    SELECT (
        date_trunc('day', GREATEST(e."createdAt", (now() AT TIME ZONE 'UTC')::timestamp(3)) + INTERVAL '6 hours')
        + INTERVAL '7 days' + INTERVAL '3 hours'
    )::timestamp(3) AS start_at
) s;

-- Booking.slot_id: add nullable, backfill from the event's legacy slot, then make it required
ALTER TABLE "booking" ADD COLUMN "slot_id" TEXT;

UPDATE "booking" b
SET "slot_id" = s."id"
FROM "event_slot" s
WHERE s."event_id" = b."event_id" AND b."slot_id" IS NULL;

ALTER TABLE "booking" ALTER COLUMN "slot_id" SET NOT NULL;

CREATE INDEX "booking_slot_status_index" ON "booking"("slot_id", "status");

ALTER TABLE "booking" ADD CONSTRAINT "booking_slot_id_fkey" FOREIGN KEY ("slot_id") REFERENCES "event_slot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
