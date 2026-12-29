-- B4 price suggestions, B5/B8 insights (no new tables needed), B7 risk flags. New tables only (safe for existing data).
-- CreateEnum
CREATE TYPE "PriceSuggestionStatus" AS ENUM ('OPEN', 'ACCEPTED', 'IGNORED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "RiskRule" AS ENUM ('DUPLICATE_TRX', 'REPEATED_REJECTIONS', 'BOOKING_SPAM', 'MANY_CANCELLATIONS', 'SHARED_SENDER_NUMBER', 'SHARED_IP');

-- CreateEnum
CREATE TYPE "RiskSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "RiskFlagStatus" AS ENUM ('OPEN', 'REVIEWED', 'DISMISSED');

-- CreateTable
CREATE TABLE "event_pricing_setting" (
    "event_id" TEXT NOT NULL,
    "max_change_percent" INTEGER NOT NULL DEFAULT 20,
    "base_price" DOUBLE PRECISION,
    "updated_by" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_pricing_setting_pkey" PRIMARY KEY ("event_id")
);

-- CreateTable
CREATE TABLE "price_suggestion" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "status" "PriceSuggestionStatus" NOT NULL DEFAULT 'OPEN',
    "current_price" DOUBLE PRECISION NOT NULL,
    "suggested_price" DOUBLE PRECISION NOT NULL,
    "band_low" DOUBLE PRECISION NOT NULL,
    "band_high" DOUBLE PRECISION NOT NULL,
    "min_allowed" DOUBLE PRECISION NOT NULL,
    "max_allowed" DOUBLE PRECISION NOT NULL,
    "change_percent" DOUBLE PRECISION NOT NULL,
    "expected_revenue_change_percent" DOUBLE PRECISION NOT NULL,
    "confidence" TEXT NOT NULL,
    "reasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "reasons_bn" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "factors" JSONB,
    "generated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_by" TEXT,
    "decided_at" TIMESTAMP(3),
    "decision_note" TEXT,
    "applied_price" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "price_suggestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "risk_flag" (
    "id" TEXT NOT NULL,
    "rule" "RiskRule" NOT NULL,
    "severity" "RiskSeverity" NOT NULL,
    "status" "RiskFlagStatus" NOT NULL DEFAULT 'OPEN',
    "dedup_key" TEXT NOT NULL,
    "subject_type" TEXT NOT NULL,
    "subject_id" TEXT,
    "subject_label" TEXT,
    "user_id" TEXT,
    "title" TEXT NOT NULL,
    "details" JSONB,
    "auto_action" TEXT,
    "occurrences" INTEGER NOT NULL DEFAULT 1,
    "first_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_by" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "review_note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "risk_flag_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "price_suggestion_event_status_index" ON "price_suggestion"("event_id", "status");

-- CreateIndex
CREATE INDEX "price_suggestion_generated_index" ON "price_suggestion"("generated_at");

-- CreateIndex
CREATE INDEX "risk_flag_status_severity_index" ON "risk_flag"("status", "severity");

-- CreateIndex
CREATE INDEX "risk_flag_dedup_status_index" ON "risk_flag"("dedup_key", "status");

-- CreateIndex
CREATE INDEX "risk_flag_rule_created_index" ON "risk_flag"("rule", "createdAt");

-- AddForeignKey
ALTER TABLE "event_pricing_setting" ADD CONSTRAINT "event_pricing_setting_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_suggestion" ADD CONSTRAINT "price_suggestion_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

