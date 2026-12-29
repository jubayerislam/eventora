/**
 * A4: advanced search & filters for the public event listing (pure helpers, unit-tested).
 *
 * Query params (all optional, invalid values are ignored rather than rejected so shared URLs never break):
 *   searchTerm   full-text (title + tags + location + description), Bangla & English
 *   category     category slug or id; several separated by commas (OR)
 *   tags         comma-separated tags (matches any)
 *   minPrice / maxPrice   per-person price range (BDT)
 *   location     substring of the location text
 *   minRating    average rating >= value (0-5)
 *   dateFrom / dateTo     YYYY-MM-DD (Asia/Dhaka) — the event has an open slot starting in that range
 *   available    "true" → only events with a future open slot that still has seats
 *   hasMap       "true" → only events with a map pin
 *   lat, lng, radiusKm    only events whose pin is inside the box around the point (map view)
 */
import { z } from "zod";
import { Prisma } from "../../../generated/prisma/client.js";
import { SlotStatus } from "../../../generated/prisma/enums.js";

export const MAX_TAGS_PER_EVENT = 10;
export const MAX_FILTER_TAGS = 10;
export const MAX_SEARCH_TOKENS = 8;
/** Bangladesh is UTC+6 all year (no DST) */
const DHAKA_OFFSET = "+06:00";

/** Lower-case, trimmed, de-duplicated tags (letters / digits / marks / spaces / "-" only, 2-30 chars). */
export const normalizeTags = (input: unknown, max = MAX_TAGS_PER_EVENT): string[] => {
    const raw: unknown[] = Array.isArray(input)
        ? input
        : typeof input === "string"
          ? input.split(",")
          : [];
    const out: string[] = [];
    for (const value of raw) {
        if (typeof value !== "string") continue;
        const tag = value
            .normalize("NFC")
            .toLowerCase()
            .replace(/[^\p{L}\p{N}\p{M}\s-]+/gu, "")
            .replace(/\s+/g, " ")
            .trim();
        if (tag.length < 2 || tag.length > 30 || out.includes(tag)) continue;
        out.push(tag);
        if (out.length >= max) break;
    }
    return out;
};

/** "Saint Martin", "St Martin" and "St. Martin's" are the same island. */
const SAINT_WORDS = new Set(["st", "saint"]);
const SAINT_QUERY = "(st | saint)";

/**
 * Builds a prefix tsquery for the 'simple' configuration: every word must match, as a prefix
 * ("jet sk" → "jet:* & sk:*"). Only letters, digits and combining marks survive, so no tsquery syntax can be
 * injected. Returns null when nothing searchable is left.
 */
export const buildPrefixTsQuery = (term: string | undefined | null): string | null => {
    if (!term) return null;
    const tokens = term
        .normalize("NFC")
        .toLowerCase()
        .split(/[^\p{L}\p{N}\p{M}]+/u)
        .filter(Boolean)
        .slice(0, MAX_SEARCH_TOKENS);
    if (tokens.length === 0) return null;
    return tokens.map((token) => (SAINT_WORDS.has(token) ? SAINT_QUERY : `${token}:*`)).join(" & ");
};

/** Escapes % _ \ for a LIKE / ILIKE pattern. */
export const escapeLike = (value: string) => value.replace(/[\\%_]/g, (c) => `\\${c}`);

const optionalNumber = (min: number, max: number) =>
    z.preprocess(
        (v) => (v === "" || v === undefined || v === null ? undefined : Number(v)),
        z.number().min(min).max(max).optional(),
    ).catch(undefined);

const optionalDate = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((v) => !Number.isNaN(new Date(`${v}T00:00:00${DHAKA_OFFSET}`).getTime()))
    .optional()
    .catch(undefined);

const optionalFlag = z
    .preprocess((v) => (v === "true" || v === "1" || v === true ? true : undefined), z.literal(true).optional())
    .catch(undefined);

const firstString = (v: unknown) => (Array.isArray(v) ? v[0] : v);

export const eventFilterQuerySchema = z.object({
    searchTerm: z.preprocess(firstString, z.string().trim().max(100).optional()).catch(undefined),
    category: z
        .preprocess(
            firstString,
            z
                .string()
                .optional()
                .transform((v) =>
                    v
                        ? v
                              .split(",")
                              .map((s) => s.trim().toLowerCase())
                              .filter((s) => /^[a-z0-9-]{1,60}$/.test(s))
                              .slice(0, 10)
                        : undefined,
                ),
        )
        .catch(undefined),
    tags: z
        .preprocess((v) => (Array.isArray(v) ? v.join(",") : v), z.string().optional())
        .transform((v) => (v ? normalizeTags(v, MAX_FILTER_TAGS) : undefined))
        .catch(undefined),
    minPrice: optionalNumber(0, 10_000_000),
    maxPrice: optionalNumber(0, 10_000_000),
    location: z.preprocess(firstString, z.string().trim().min(1).max(100).optional()).catch(undefined),
    minRating: optionalNumber(0, 5),
    dateFrom: z.preprocess(firstString, optionalDate).catch(undefined),
    dateTo: z.preprocess(firstString, optionalDate).catch(undefined),
    available: z.preprocess(firstString, optionalFlag).catch(undefined),
    hasMap: z.preprocess(firstString, optionalFlag).catch(undefined),
    lat: optionalNumber(-90, 90),
    lng: optionalNumber(-180, 180),
    radiusKm: optionalNumber(0.1, 500),
});

export type IEventSearchFilters = Partial<z.infer<typeof eventFilterQuerySchema>>;

/** Never throws: unknown / invalid params are dropped. */
export const parseEventSearchFilters = (query: Record<string, unknown>): IEventSearchFilters => {
    const result = eventFilterQuerySchema.safeParse(query ?? {});
    return result.success ? result.data : {};
};

const dhakaStartOfDay = (date: string) => new Date(`${date}T00:00:00.000${DHAKA_OFFSET}`);
const dhakaEndOfDay = (date: string) => new Date(`${date}T23:59:59.999${DHAKA_OFFSET}`);

/** Axis-aligned box around a point (good enough for a map view; 1° latitude ≈ 111 km). */
export const boundingBox = (lat: number, lng: number, radiusKm: number) => {
    const dLat = radiusKm / 111;
    const cos = Math.max(Math.cos((lat * Math.PI) / 180), 0.01);
    const dLng = radiusKm / (111 * cos);
    return {
        minLat: Math.max(lat - dLat, -90),
        maxLat: Math.min(lat + dLat, 90),
        minLng: Math.max(lng - dLng, -180),
        maxLng: Math.min(lng + dLng, 180),
    };
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Prisma conditions for every filter except `searchTerm` (full-text search needs raw SQL; the service turns it
 * into an `id IN (...)` condition).
 */
export const buildEventFilterConditions = (
    filters: IEventSearchFilters,
    now: Date = new Date(),
): Prisma.EventWhereInput[] => {
    const and: Prisma.EventWhereInput[] = [];

    if (filters.category && filters.category.length > 0) {
        const ids = filters.category.filter((c) => UUID_RE.test(c));
        const slugs = filters.category.filter((c) => !UUID_RE.test(c));
        const or: Prisma.EventWhereInput[] = [];
        if (ids.length) or.push({ category_id: { in: ids } });
        if (slugs.length) or.push({ category: { slug: { in: slugs } } });
        and.push(or.length === 1 ? or[0]! : { OR: or });
    }

    if (filters.tags && filters.tags.length > 0) {
        and.push({ tags: { hasSome: filters.tags } });
    }

    if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
        const price: Prisma.FloatFilter<"Event"> = {};
        if (filters.minPrice !== undefined) price.gte = filters.minPrice;
        if (filters.maxPrice !== undefined) price.lte = filters.maxPrice;
        and.push({ per_person_price: price });
    }

    if (filters.location) {
        and.push({ location: { contains: filters.location, mode: "insensitive" } });
    }

    if (filters.minRating !== undefined && filters.minRating > 0) {
        and.push({ average_rating: { gte: filters.minRating } });
    }

    if (filters.dateFrom || filters.dateTo || filters.available) {
        const from = filters.dateFrom ? dhakaStartOfDay(filters.dateFrom) : null;
        const startAt: Prisma.DateTimeFilter<"EventSlot"> = { gt: from && from > now ? from : now };
        if (filters.dateTo) startAt.lte = dhakaEndOfDay(filters.dateTo);

        const slot: Prisma.EventSlotWhereInput = { status: SlotStatus.OPEN, start_at: startAt };
        if (filters.available) slot.remaining_seats = { gt: 0 };
        and.push({ slots: { some: slot } });
    }

    if (filters.hasMap) {
        and.push({ latitude: { not: null }, longitude: { not: null } });
    }

    if (filters.lat !== undefined && filters.lng !== undefined) {
        const box = boundingBox(filters.lat, filters.lng, filters.radiusKm ?? 25);
        and.push({
            latitude: { gte: box.minLat, lte: box.maxLat },
            longitude: { gte: box.minLng, lte: box.maxLng },
        });
    }

    return and;
};
