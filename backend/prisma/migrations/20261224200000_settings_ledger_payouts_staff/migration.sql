-- C2 white-label settings, C3 site mode, C4 owner ledger + payouts, C5 staff role. Additive only.

-- CreateEnum
CREATE TYPE "LedgerEntryType" AS ENUM ('SALE', 'REFUND', 'PAYOUT', 'COMMISSION_PAYMENT', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "PayoutKind" AS ENUM ('PAYOUT', 'COMMISSION');

-- CreateEnum
CREATE TYPE "PayoutStatus" AS ENUM ('REQUESTED', 'PAID', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PayoutMethod" AS ENUM ('BKASH', 'NAGAD', 'ROCKET', 'BANK', 'CASH', 'OTHER');

-- CreateEnum
CREATE TYPE "SiteMode" AS ENUM ('MARKETPLACE', 'SINGLE_BUSINESS');

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'STAFF';


-- CreateTable
CREATE TABLE "ledger_entry" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "type" "LedgerEntryType" NOT NULL,
    "receiver" "PaymentReceiver",
    "booking_id" TEXT,
    "payout_id" TEXT,
    "gross" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "commission" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "net" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "balance_delta" DOUBLE PRECISION NOT NULL,
    "commission_rate" DOUBLE PRECISION,
    "description" TEXT,
    "created_by" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_entry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "kind" "PayoutKind" NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "method" "PayoutMethod" NOT NULL,
    "account_details" TEXT,
    "reference" TEXT,
    "status" "PayoutStatus" NOT NULL DEFAULT 'REQUESTED',
    "note" TEXT,
    "reject_reason" TEXT,
    "requested_by" TEXT,
    "processed_by" TEXT,
    "processed_at" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payout_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "site_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "site_name" TEXT NOT NULL DEFAULT 'CoxWave',
    "tagline" TEXT,
    "logo_url" TEXT,
    "favicon_url" TEXT,
    "primary_color" TEXT NOT NULL DEFAULT '#0284c7',
    "banner_title" TEXT,
    "banner_subtitle" TEXT,
    "banner_image_url" TEXT,
    "contact_phone" TEXT,
    "contact_email" TEXT,
    "contact_address" TEXT,
    "social_links" JSONB,
    "footer_text" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'BDT',
    "commission_percent" DOUBLE PRECISION NOT NULL DEFAULT 10,
    "mode" "SiteMode" NOT NULL DEFAULT 'MARKETPLACE',
    "single_owner_id" TEXT,
    "terms_text" TEXT,
    "privacy_text" TEXT,
    "refund_text" TEXT,
    "updated_by" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "site_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone_number" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "staff_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ledger_entry_payout_id_key" ON "ledger_entry"("payout_id");

-- CreateIndex
CREATE INDEX "ledger_entry_owner_created_index" ON "ledger_entry"("owner_id", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_entry_booking_id_type_key" ON "ledger_entry"("booking_id", "type");

-- CreateIndex
CREATE INDEX "payout_owner_status_index" ON "payout"("owner_id", "status");

-- CreateIndex
CREATE INDEX "payout_status_created_index" ON "payout"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "staff_user_id_key" ON "staff"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "staff_email_key" ON "staff"("email");

-- CreateIndex
CREATE INDEX "staff_owner_index" ON "staff"("owner_id");

-- AddForeignKey
ALTER TABLE "ledger_entry" ADD CONSTRAINT "ledger_entry_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "owner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entry" ADD CONSTRAINT "ledger_entry_payout_id_fkey" FOREIGN KEY ("payout_id") REFERENCES "payout"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout" ADD CONSTRAINT "payout_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "owner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff" ADD CONSTRAINT "staff_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff" ADD CONSTRAINT "staff_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Sanity checks
ALTER TABLE "payout" ADD CONSTRAINT "payout_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_commission_range" CHECK ("commission_percent" >= 0 AND "commission_percent" <= 100);
