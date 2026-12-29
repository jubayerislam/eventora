-- A3: QR e-ticket & check-in. Additive, nullable columns only (safe for existing data).

-- AlterTable
ALTER TABLE "booking" ADD COLUMN     "checked_in_at" TIMESTAMP(3),
ADD COLUMN     "checked_in_by" TEXT,
ADD COLUMN     "no_show_at" TIMESTAMP(3),
ADD COLUMN     "no_show_by" TEXT,
ADD COLUMN     "ticket_code" TEXT,
ADD COLUMN     "ticket_issued_at" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "booking_ticket_code_key" ON "booking"("ticket_code");

-- A guest is either checked in or a no-show, never both
ALTER TABLE "booking" ADD CONSTRAINT "booking_check_in_xor_no_show" CHECK ("checked_in_at" IS NULL OR "no_show_at" IS NULL);
