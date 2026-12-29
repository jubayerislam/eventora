-- A4: categories + tags + full-text search, B1: pre-computed recommendations, C10: event map pin.
-- Additive only (new nullable columns / new tables): safe for existing data.

-- CreateEnum
CREATE TYPE "RecommendationKind" AS ENUM ('USER', 'SIMILAR', 'POPULAR');

-- CreateTable
CREATE TABLE "category" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_bn" TEXT,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "icon" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "category_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "category_name_key" ON "category"("name");
CREATE UNIQUE INDEX "category_slug_key" ON "category"("slug");
CREATE INDEX "category_active_sort_index" ON "category"("isActive", "sort_order");

-- Default categories (admins can rename / add / deactivate them)
INSERT INTO "category" ("id", "name", "name_bn", "slug", "description", "icon", "sort_order", "updatedAt") VALUES
    (gen_random_uuid()::text, 'Water Sports', 'ওয়াটার স্পোর্টস', 'water-sports', 'Surfing, jet ski, parasailing, kayaking and more', 'waves', 1, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'Island Tour', 'দ্বীপ ভ্রমণ', 'island-tour', 'Saint Martin, Sonadia, Maheshkhali and other island trips', 'sailboat', 2, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'Adventure', 'অ্যাডভেঞ্চার', 'adventure', 'Hiking, trekking, camping and adrenaline activities', 'mountain', 3, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'Cultural', 'সাংস্কৃতিক', 'cultural', 'Heritage, temples, local crafts and festivals', 'landmark', 4, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'Family', 'পারিবারিক', 'family', 'Easy, kid-friendly experiences for the whole family', 'users', 5, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'Food & Nightlife', 'খাবার ও রাত', 'food-nightlife', 'Seafood, beach barbecues, sunset dinners and night events', 'utensils', 6, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'Nature & Wildlife', 'প্রকৃতি ও বন্যপ্রাণী', 'nature-wildlife', 'Forests, waterfalls, birding and eco tours', 'trees', 7, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'Wellness', 'ওয়েলনেস', 'wellness', 'Beach yoga, spa and relaxation', 'heart', 8, CURRENT_TIMESTAMP);

-- AlterTable: category, tags, map pin
ALTER TABLE "event" ADD COLUMN "category_id" TEXT,
ADD COLUMN "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "latitude" DOUBLE PRECISION,
ADD COLUMN "longitude" DOUBLE PRECISION;

ALTER TABLE "event" ADD CONSTRAINT "event_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Map pin: both or neither, and inside the WGS84 range
ALTER TABLE "event" ADD CONSTRAINT "event_lat_lng_pair" CHECK (("latitude" IS NULL) = ("longitude" IS NULL));
ALTER TABLE "event" ADD CONSTRAINT "event_lat_lng_range" CHECK (
    ("latitude" IS NULL OR "latitude" BETWEEN -90 AND 90) AND ("longitude" IS NULL OR "longitude" BETWEEN -180 AND 180)
);

CREATE INDEX "event_category_id_index" ON "event"("category_id");
CREATE INDEX "event_tags_index" ON "event" USING GIN ("tags");

-- A4 full-text search. The 'simple' configuration does not stem, so it works for Bangla and English alike
-- (an English stemmer would mangle Bangla words). array_to_string is only STABLE, so a tiny IMMUTABLE
-- wrapper is needed to use the tags inside a GENERATED column (safe for text[]).
CREATE OR REPLACE FUNCTION "cw_tags_to_text"(text[]) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $$ SELECT coalesce(array_to_string($1, ' '), '') $$;

ALTER TABLE "event" ADD COLUMN "search_vector" tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('simple'::regconfig, coalesce("title", '')), 'A') ||
    setweight(to_tsvector('simple'::regconfig, "cw_tags_to_text"("tags")), 'B') ||
    setweight(to_tsvector('simple'::regconfig, coalesce("location", '')), 'B') ||
    setweight(to_tsvector('simple'::regconfig, coalesce("description", '')), 'C')
) STORED;

CREATE INDEX "event_search_vector_index" ON "event" USING GIN ("search_vector");

-- B1: pre-computed recommendations
CREATE TABLE "recommendation" (
    "id" TEXT NOT NULL,
    "kind" "RecommendationKind" NOT NULL,
    "subject_id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "rank" INTEGER NOT NULL,
    "components" JSONB,
    "reasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "computed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recommendation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "recommendation_kind_subject_rank_index" ON "recommendation"("kind", "subject_id", "rank");
CREATE UNIQUE INDEX "recommendation_kind_subject_id_event_id_key" ON "recommendation"("kind", "subject_id", "event_id");

ALTER TABLE "recommendation" ADD CONSTRAINT "recommendation_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
