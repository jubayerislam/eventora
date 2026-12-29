-- A2: bKash / Nagad / Rocket QR manual payments (payment settings, receiving accounts, TrxID submissions)
-- A6: cancellation policy per event + refund tracking on bookings.
-- Additive only: no existing data is changed except the backfills at the end.
-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('BKASH', 'NAGAD', 'ROCKET', 'STRIPE');

-- CreateEnum
CREATE TYPE "PaymentReceiver" AS ENUM ('OWNER', 'PLATFORM');

-- CreateEnum
CREATE TYPE "PaymentAccountType" AS ENUM ('PERSONAL', 'MERCHANT', 'AGENT');

-- CreateEnum
CREATE TYPE "PaymentAccountStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "PaymentSubmissionStatus" AS ENUM ('SUBMITTED', 'CONFIRMED', 'REJECTED');

-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('PENDING', 'REFUNDED');

-- CreateEnum
CREATE TYPE "CancellationPolicy" AS ENUM ('FLEXIBLE', 'MODERATE', 'STRICT');

-- AlterEnum
ALTER TYPE "BookingStatus" ADD VALUE 'PAYMENT_SUBMITTED';

-- AlterTable
ALTER TABLE "booking" ADD COLUMN     "cancelled_at" TIMESTAMP(3),
ADD COLUMN     "cancelled_by_role" "Role",
ADD COLUMN     "payment_reference" TEXT,
ADD COLUMN     "refund_amount" DOUBLE PRECISION,
ADD COLUMN     "refund_note" TEXT,
ADD COLUMN     "refund_percent" INTEGER,
ADD COLUMN     "refund_status" "RefundStatus",
ADD COLUMN     "refund_to_number" TEXT,
ADD COLUMN     "refund_trx_id" TEXT,
ADD COLUMN     "refunded_at" TIMESTAMP(3),
ADD COLUMN     "refunded_by" TEXT;

-- AlterTable
ALTER TABLE "event" ADD COLUMN     "cancellation_policy" "CancellationPolicy";

-- AlterTable
ALTER TABLE "payment" ADD COLUMN     "method" "PaymentMethod",
ADD COLUMN     "receiver" "PaymentReceiver";

-- CreateTable
CREATE TABLE "payment_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "enabled_methods" "PaymentMethod"[] DEFAULT ARRAY['BKASH', 'NAGAD', 'ROCKET', 'STRIPE']::"PaymentMethod"[],
    "allowed_account_types" "PaymentAccountType"[] DEFAULT ARRAY['PERSONAL', 'MERCHANT', 'AGENT']::"PaymentAccountType"[],
    "receiver_mode" "PaymentReceiver" NOT NULL DEFAULT 'OWNER',
    "hold_minutes" INTEGER NOT NULL DEFAULT 30,
    "verify_hours" INTEGER NOT NULL DEFAULT 2,
    "screenshot_required" BOOLEAN NOT NULL DEFAULT false,
    "instructions" TEXT,
    "default_cancellation_policy" "CancellationPolicy" NOT NULL DEFAULT 'MODERATE',
    "updated_by" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_account" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT,
    "method" "PaymentMethod" NOT NULL,
    "account_type" "PaymentAccountType" NOT NULL,
    "number" TEXT NOT NULL,
    "holder_name" TEXT NOT NULL,
    "qr_image_url" TEXT,
    "status" "PaymentAccountStatus" NOT NULL DEFAULT 'PENDING',
    "reject_reason" TEXT,
    "reviewed_by" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_submission" (
    "id" TEXT NOT NULL,
    "booking_id" TEXT NOT NULL,
    "account_id" TEXT,
    "method" "PaymentMethod" NOT NULL,
    "trx_id" TEXT NOT NULL,
    "sender_number" TEXT NOT NULL,
    "amount_claimed" DOUBLE PRECISION NOT NULL,
    "screenshot_url" TEXT,
    "status" "PaymentSubmissionStatus" NOT NULL DEFAULT 'SUBMITTED',
    "reject_reason" TEXT,
    "verified_by" TEXT,
    "verified_at" TIMESTAMP(3),
    "ai_check" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_submission_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payment_account_owner_method_status_index" ON "payment_account"("owner_id", "method", "status");

-- CreateIndex
CREATE INDEX "payment_account_status_index" ON "payment_account"("status");

-- CreateIndex
CREATE INDEX "payment_submission_booking_index" ON "payment_submission"("booking_id");

-- CreateIndex
CREATE INDEX "payment_submission_status_created_index" ON "payment_submission"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "payment_submission_method_trx_id_key" ON "payment_submission"("method", "trx_id");

-- CreateIndex
CREATE UNIQUE INDEX "booking_payment_reference_key" ON "booking"("payment_reference");

-- CreateIndex
CREATE INDEX "booking_refund_status_index" ON "booking"("refund_status");

-- AddForeignKey
ALTER TABLE "payment_account" ADD CONSTRAINT "payment_account_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_submission" ADD CONSTRAINT "payment_submission_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_submission" ADD CONSTRAINT "payment_submission_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "payment_account"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- CHECK constraints (Prisma cannot express these in the schema)
-- ---------------------------------------------------------------------------
ALTER TABLE "payment_settings" ADD CONSTRAINT "payment_settings_singleton" CHECK ("id" = 'default');
ALTER TABLE "payment_settings" ADD CONSTRAINT "payment_settings_hold_minutes_range" CHECK ("hold_minutes" BETWEEN 5 AND 1440);
ALTER TABLE "payment_settings" ADD CONSTRAINT "payment_settings_verify_hours_range" CHECK ("verify_hours" BETWEEN 1 AND 168);
ALTER TABLE "payment_submission" ADD CONSTRAINT "payment_submission_amount_nonnegative" CHECK ("amount_claimed" >= 0);
ALTER TABLE "booking" ADD CONSTRAINT "booking_refund_amount_nonnegative" CHECK ("refund_amount" IS NULL OR "refund_amount" >= 0);
ALTER TABLE "booking" ADD CONSTRAINT "booking_refund_percent_range" CHECK ("refund_percent" IS NULL OR "refund_percent" BETWEEN 0 AND 100);

-- ---------------------------------------------------------------------------
-- Backfills
-- ---------------------------------------------------------------------------
-- Default payment settings row (OWNER receiver mode, 30 min hold, screenshot optional)
INSERT INTO "payment_settings" ("id", "updatedAt") VALUES ('default', CURRENT_TIMESTAMP) ON CONFLICT ("id") DO NOTHING;

-- Existing card payments went through Stripe into the platform account
UPDATE "payment"
SET "method" = 'STRIPE', "receiver" = 'PLATFORM'
WHERE "method" IS NULL AND ("stripe_session_id" IS NOT NULL OR "stripe_payment_intent_id" IS NOT NULL);
