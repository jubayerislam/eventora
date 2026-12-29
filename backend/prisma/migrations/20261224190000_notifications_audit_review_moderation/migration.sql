-- A5 notifications, B3 review moderation, C6 audit log. New tables only (safe for existing data).

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('EMAIL', 'SMS');

-- CreateEnum
CREATE TYPE "NotificationDeliveryStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "ModerationSuggestion" AS ENUM ('APPROVE', 'REVIEW', 'REJECT');

-- CreateTable
CREATE TABLE "audit_log" (
    "id" TEXT NOT NULL,
    "actor_id" TEXT,
    "actor_role" "Role",
    "actor_name" TEXT,
    "actor_email" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entity_id" TEXT,
    "before" JSONB,
    "after" JSONB,
    "ip" TEXT,
    "user_agent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "link" TEXT,
    "data" JSONB,
    "dedupe_key" TEXT,
    "read_at" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_delivery" (
    "id" TEXT NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "recipient" TEXT NOT NULL,
    "user_id" TEXT,
    "type" TEXT NOT NULL,
    "subject" TEXT,
    "body" TEXT NOT NULL,
    "payload" JSONB,
    "status" "NotificationDeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "provider" TEXT,
    "sent_at" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_delivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_analysis" (
    "id" TEXT NOT NULL,
    "review_id" TEXT NOT NULL,
    "suggestion" "ModerationSuggestion" NOT NULL,
    "reasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "reasons_bn" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "flags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sentiment" TEXT NOT NULL,
    "toxicity" DOUBLE PRECISION NOT NULL,
    "spam" BOOLEAN NOT NULL DEFAULT false,
    "language" TEXT NOT NULL,
    "topics" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "summary" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'rules',
    "decision" "ReviewStatus",
    "decided_by" TEXT,
    "decided_at" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "review_analysis_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "audit_log_created_index" ON "audit_log"("createdAt");

-- CreateIndex
CREATE INDEX "audit_log_action_index" ON "audit_log"("action", "createdAt");

-- CreateIndex
CREATE INDEX "audit_log_entity_index" ON "audit_log"("entity", "entity_id");

-- CreateIndex
CREATE INDEX "audit_log_actor_index" ON "audit_log"("actor_id", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "notification_dedupe_key_key" ON "notification"("dedupe_key");

-- CreateIndex
CREATE INDEX "notification_user_read_index" ON "notification"("user_id", "read_at");

-- CreateIndex
CREATE INDEX "notification_user_created_index" ON "notification"("user_id", "createdAt");

-- CreateIndex
CREATE INDEX "notification_delivery_status_index" ON "notification_delivery"("status", "attempts");

-- CreateIndex
CREATE INDEX "notification_delivery_created_index" ON "notification_delivery"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "review_analysis_review_id_key" ON "review_analysis"("review_id");

-- CreateIndex
CREATE INDEX "review_analysis_suggestion_index" ON "review_analysis"("suggestion");

-- AddForeignKey
ALTER TABLE "review_analysis" ADD CONSTRAINT "review_analysis_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "review"("id") ON DELETE CASCADE ON UPDATE CASCADE;
