import { describe, expect, it } from "vitest";
import {
    boundingBox,
    buildEventFilterConditions,
    buildPrefixTsQuery,
    escapeLike,
    normalizeTags,
    parseEventSearchFilters,
} from "../eventSearch.js";
import { createEventValidationSchema, updateEventValidationSchema } from "../event.validation.js";

const now = new Date("2026-12-24T06:00:00.000Z");

describe("A4 search: tsquery builder", () => {
    it("turns words into AND-ed prefix terms", () => {
        expect(buildPrefixTsQuery("Jet Ski")).toBe("jet:* & ski:*");
        expect(buildPrefixTsQuery("  inani   beach ")).toBe("inani:* & beach:*");
    });

    it("keeps Bangla words intact (vowel signs are combining marks)", () => {
        expect(buildPrefixTsQuery("সেন্ট মার্টিন")).toBe("সেন্ট:* & মার্টিন:*");
    });

    it("strips tsquery syntax so nothing can be injected", () => {
        expect(buildPrefixTsQuery("surf & !(boat) | 'x':*")).toBe("surf:* & boat:* & x:*");
        expect(buildPrefixTsQuery("&|!():*")).toBeNull();
        expect(buildPrefixTsQuery("")).toBeNull();
        expect(buildPrefixTsQuery(undefined)).toBeNull();
    });

    it("limits the number of words", () => {
        expect(buildPrefixTsQuery("a b c d e f g h i j")!.split(" & ")).toHaveLength(8);
    });

    it("escapes LIKE wildcards", () => {
        expect(escapeLike("50%_off\\")).toBe("50\\%\\_off\\\\");
    });
});

describe("A4 search: tags", () => {
    it("normalises, de-duplicates and limits tags", () => {
        expect(normalizeTags(" Surfing, surfing ,Sunset!!, x, জেট স্কি")).toEqual(["surfing", "sunset", "জেট স্কি"]);
        expect(normalizeTags(["Boat", "BOAT", 5, "  "])).toEqual(["boat"]);
        expect(normalizeTags(Array.from({ length: 20 }, (_, i) => `tag${i}`))).toHaveLength(10);
        expect(normalizeTags(undefined)).toEqual([]);
    });
});

describe("A4 search: query parsing", () => {
    it("parses every filter", () => {
        const filters = parseEventSearchFilters({
            searchTerm: " surf ",
            category: "Water-Sports,family,../etc",
            tags: "Sunset,boat",
            minPrice: "500",
            maxPrice: "3000",
            location: "Inani",
            minRating: "4",
            dateFrom: "2026-12-25",
            dateTo: "2026-12-31",
            available: "true",
            hasMap: "1",
            lat: "21.2",
            lng: "92.0",
            radiusKm: "10",
        });
        expect(filters).toEqual({
            searchTerm: "surf",
            category: ["water-sports", "family"],
            tags: ["sunset", "boat"],
            minPrice: 500,
            maxPrice: 3000,
            location: "Inani",
            minRating: 4,
            dateFrom: "2026-12-25",
            dateTo: "2026-12-31",
            available: true,
            hasMap: true,
            lat: 21.2,
            lng: 92,
            radiusKm: 10,
        });
    });

    it("ignores invalid values instead of failing (shared URLs never break)", () => {
        const filters = parseEventSearchFilters({
            minPrice: "abc",
            maxPrice: "-5",
            minRating: "9",
            dateFrom: "25/12/2026",
            dateTo: "2026-13-45",
            available: "yes",
            lat: "200",
        });
        expect(filters.minPrice).toBeUndefined();
        expect(filters.maxPrice).toBeUndefined();
        expect(filters.minRating).toBeUndefined();
        expect(filters.dateFrom).toBeUndefined();
        expect(filters.dateTo).toBeUndefined();
        expect(filters.available).toBeUndefined();
        expect(filters.lat).toBeUndefined();
    });

    it("returns no conditions for an empty query", () => {
        expect(buildEventFilterConditions(parseEventSearchFilters({}), now)).toEqual([]);
    });
});

describe("A4 search: Prisma conditions", () => {
    it("category: slugs and ids are OR-ed", () => {
        const id = "0194f5a2-1111-7000-8000-000000000001";
        expect(buildEventFilterConditions({ category: ["water-sports"] }, now)).toEqual([
            { category: { slug: { in: ["water-sports"] } } },
        ]);
        expect(buildEventFilterConditions({ category: [id, "family"] }, now)).toEqual([
            { OR: [{ category_id: { in: [id] } }, { category: { slug: { in: ["family"] } } }] },
        ]);
    });

    it("tags match any, price range and rating", () => {
        expect(
            buildEventFilterConditions({ tags: ["boat", "sunset"], minPrice: 500, maxPrice: 2000, minRating: 4 }, now),
        ).toEqual([
            { tags: { hasSome: ["boat", "sunset"] } },
            { per_person_price: { gte: 500, lte: 2000 } },
            { average_rating: { gte: 4 } },
        ]);
        expect(buildEventFilterConditions({ maxPrice: 1000 }, now)).toEqual([{ per_person_price: { lte: 1000 } }]);
        // rating 0 means "any"
        expect(buildEventFilterConditions({ minRating: 0 }, now)).toEqual([]);
    });

    it("location is a case-insensitive substring", () => {
        expect(buildEventFilterConditions({ location: "inani" }, now)).toEqual([
            { location: { contains: "inani", mode: "insensitive" } },
        ]);
    });

    it("available: a future open slot with seats", () => {
        expect(buildEventFilterConditions({ available: true }, now)).toEqual([
            { slots: { some: { status: "OPEN", start_at: { gt: now }, remaining_seats: { gt: 0 } } } },
        ]);
    });

    it("date range uses Asia/Dhaka day boundaries and never returns past slots", () => {
        const [condition] = buildEventFilterConditions({ dateFrom: "2026-12-26", dateTo: "2026-12-27" }, now);
        expect(condition).toEqual({
            slots: {
                some: {
                    status: "OPEN",
                    start_at: {
                        gt: new Date("2026-12-25T18:00:00.000Z"),
                        lte: new Date("2026-12-27T17:59:59.999Z"),
                    },
                },
            },
        });
        // from a past date → from now
        const [past] = buildEventFilterConditions({ dateFrom: "2026-01-01", available: true }, now);
        expect(past).toEqual({
            slots: { some: { status: "OPEN", start_at: { gt: now }, remaining_seats: { gt: 0 } } },
        });
    });

    it("map filters: pin required, bounding box around a point", () => {
        expect(buildEventFilterConditions({ hasMap: true }, now)).toEqual([
            { latitude: { not: null }, longitude: { not: null } },
        ]);
        const [box] = buildEventFilterConditions({ lat: 21.2, lng: 92, radiusKm: 11.1 }, now) as [
            { latitude: { gte: number; lte: number }; longitude: { gte: number; lte: number } },
        ];
        expect(box.latitude.gte).toBeCloseTo(21.1, 5);
        expect(box.latitude.lte).toBeCloseTo(21.3, 5);
        expect(box.longitude.lte - box.longitude.gte).toBeGreaterThan(0.2); // wider in longitude away from the equator
    });

    it("bounding box is clamped to valid coordinates", () => {
        const box = boundingBox(89.9, 179.9, 100);
        expect(box.maxLat).toBe(90);
        expect(box.maxLng).toBe(180);
    });
});

describe("A4/C10 event validation", () => {
    const base = { title: "Inani Beach Surfing", capacity: "10", per_person_price: "1500" };

    it("accepts category, tags and a map pin", () => {
        const result = createEventValidationSchema.parse({
            ...base,
            category_id: "0194f5a2-1111-7000-8000-000000000001",
            tags: "Surf, Beach",
            latitude: "21.2",
            longitude: "92.03",
        });
        expect(result).toMatchObject({ tags: ["surf", "beach"], latitude: 21.2, longitude: 92.03 });
    });

    it("requires latitude and longitude together and in range", () => {
        expect(createEventValidationSchema.safeParse({ ...base, latitude: "21.2" }).success).toBe(false);
        expect(createEventValidationSchema.safeParse({ ...base, latitude: "95", longitude: "92" }).success).toBe(false);
    });

    it("update: empty strings clear the category and the pin; absent fields stay untouched", () => {
        expect(updateEventValidationSchema.parse({ category_id: "", latitude: "", longitude: "" })).toEqual({
            category_id: null,
            latitude: null,
            longitude: null,
        });
        expect(updateEventValidationSchema.parse({ title: "Sunset cruise" })).toEqual({ title: "Sunset cruise" });
    });
});

describe("buildPrefixTsQuery: Saint Martin spellings", () => {
    it("treats St / St. / Saint as the same word", () => {
        const expected = "(st | saint) & martin:*";
        expect(buildPrefixTsQuery("Saint Martin")).toBe(expected);
        expect(buildPrefixTsQuery("St. Martin")).toBe(expected);
        expect(buildPrefixTsQuery("st martin")).toBe(expected);
    });
});
