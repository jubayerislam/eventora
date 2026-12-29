-- B2: weather / sea-safety agent + AiLog. New tables only (safe for existing data).

-- CreateEnum
CREATE TYPE "SafetyLevel" AS ENUM ('SAFE', 'CAUTION', 'UNSAFE');

-- CreateEnum
CREATE TYPE "SafetyAlertStatus" AS ENUM ('OPEN', 'CANCELLED', 'IGNORED');

-- CreateTable
CREATE TABLE "weather_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "interval_minutes" INTEGER NOT NULL DEFAULT 180,
    "horizon_hours" INTEGER NOT NULL DEFAULT 48,
    "stale_after_minutes" INTEGER NOT NULL DEFAULT 360,
    "wave_caution_m" DOUBLE PRECISION NOT NULL DEFAULT 1.5,
    "wave_unsafe_m" DOUBLE PRECISION NOT NULL DEFAULT 2.5,
    "wind_caution_kmh" DOUBLE PRECISION NOT NULL DEFAULT 30,
    "wind_unsafe_kmh" DOUBLE PRECISION NOT NULL DEFAULT 45,
    "gust_caution_kmh" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "rain_prob_caution" INTEGER NOT NULL DEFAULT 60,
    "rain_mm_caution" DOUBLE PRECISION NOT NULL DEFAULT 7.5,
    "signal_unsafe_level" INTEGER NOT NULL DEFAULT 3,
    "signal_level" INTEGER NOT NULL DEFAULT 0,
    "signal_note" TEXT,
    "signal_updated_by" TEXT,
    "signal_updated_at" TIMESTAMP(3),
    "latitude" DOUBLE PRECISION NOT NULL DEFAULT 21.4272,
    "longitude" DOUBLE PRECISION NOT NULL DEFAULT 91.9798,
    "water_keywords" TEXT[] DEFAULT ARRAY['surf', 'boat', 'jet ski', 'jetski', 'parasail', 'kayak', 'snorkel', 'diving', 'scuba', 'cruise', 'island', 'sail', 'swim', 'fishing', 'speedboat', 'sea']::TEXT[],
    "assess_all_events" BOOLEAN NOT NULL DEFAULT false,
    "last_run_at" TIMESTAMP(3),
    "last_run_ok" BOOLEAN,
    "last_run_error" TEXT,
    "updated_by" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "weather_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "weather_snapshot" (
    "id" TEXT NOT NULL,
    "location_key" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "fetched_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "hourly" JSONB NOT NULL,
    "wave_available" BOOLEAN NOT NULL,
    "weather_available" BOOLEAN NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'open-meteo',

    CONSTRAINT "weather_snapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "safety_alert" (
    "id" TEXT NOT NULL,
    "slot_id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "level" "SafetyLevel" NOT NULL,
    "reasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "reasons_bn" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "message_en" TEXT NOT NULL,
    "message_bn" TEXT NOT NULL,
    "metrics" JSONB,
    "signal_level" INTEGER NOT NULL DEFAULT 0,
    "location_key" TEXT NOT NULL,
    "location_name" TEXT NOT NULL,
    "snapshot_id" TEXT,
    "forecast_at" TIMESTAMP(3),
    "assessed_at" TIMESTAMP(3) NOT NULL,
    "stale" BOOLEAN NOT NULL DEFAULT false,
    "stale_reason" TEXT,
    "status" "SafetyAlertStatus" NOT NULL DEFAULT 'OPEN',
    "decided_by" TEXT,
    "decided_at" TIMESTAMP(3),
    "decided_level" "SafetyLevel",
    "decision_note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "safety_alert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_log" (
    "id" TEXT NOT NULL,
    "agent" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT,
    "ref_type" TEXT,
    "ref_id" TEXT,
    "input" JSONB,
    "output" JSONB,
    "success" BOOLEAN NOT NULL DEFAULT true,
    "error" TEXT,
    "tokens_in" INTEGER,
    "tokens_out" INTEGER,
    "cost_usd" DOUBLE PRECISION,
    "duration_ms" INTEGER,
    "actor_id" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "weather_snapshot_location_fetched_index" ON "weather_snapshot"("location_key", "fetched_at");

-- CreateIndex
CREATE UNIQUE INDEX "safety_alert_slot_id_key" ON "safety_alert"("slot_id");

-- CreateIndex
CREATE INDEX "safety_alert_event_index" ON "safety_alert"("event_id");

-- CreateIndex
CREATE INDEX "safety_alert_level_status_index" ON "safety_alert"("level", "status");

-- CreateIndex
CREATE INDEX "ai_log_agent_created_index" ON "ai_log"("agent", "createdAt");

-- CreateIndex
CREATE INDEX "ai_log_ref_index" ON "ai_log"("ref_type", "ref_id");

-- AddForeignKey
ALTER TABLE "safety_alert" ADD CONSTRAINT "safety_alert_slot_id_fkey" FOREIGN KEY ("slot_id") REFERENCES "event_slot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "safety_alert" ADD CONSTRAINT "safety_alert_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "safety_alert" ADD CONSTRAINT "safety_alert_snapshot_id_fkey" FOREIGN KEY ("snapshot_id") REFERENCES "weather_snapshot"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Sanity checks for the admin-editable settings
ALTER TABLE "weather_settings" ADD CONSTRAINT "weather_settings_signal_range" CHECK ("signal_level" BETWEEN 0 AND 10 AND "signal_unsafe_level" BETWEEN 1 AND 10);
ALTER TABLE "weather_settings" ADD CONSTRAINT "weather_settings_wave_order" CHECK ("wave_caution_m" > 0 AND "wave_unsafe_m" >= "wave_caution_m");
ALTER TABLE "weather_settings" ADD CONSTRAINT "weather_settings_wind_order" CHECK ("wind_caution_kmh" > 0 AND "wind_unsafe_kmh" >= "wind_caution_kmh");
ALTER TABLE "weather_settings" ADD CONSTRAINT "weather_settings_intervals" CHECK ("interval_minutes" >= 15 AND "horizon_hours" BETWEEN 6 AND 168 AND "stale_after_minutes" >= 15);
