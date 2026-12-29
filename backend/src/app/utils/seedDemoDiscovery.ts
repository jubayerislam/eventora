/**
 * A4 / B1 / C10 demo data, used by `pnpm seed:demo` (fresh data set) and `pnpm seed:demo --discovery`
 * (adds it to an existing demo data set; safe to run repeatedly).
 *
 * - gives every demo event a category (default categories from migration *_categories_search_recommendations_map),
 *   tags (some in Bangla, to demo Bangla search) and a map pin at the real beach / place around Cox's Bazar;
 * - rebuilds the pre-computed recommendations.
 */
import { prisma } from "../lib/prisma.js";
import { recommendationService } from "../module/recommendation/recommendation.service.js";

const DEMO_OWNER_EMAILS = [
    "tanvir@inanisurfclub.com",
    "nusrat@marinedriveadventures.com",
    "rafiq@stmartinseatours.com",
    "farhana@himchariparagliding.com",
    "mahmud@sonadiaecocamp.com",
    "sadia@laboniwatersports.com",
];

/** Approximate real coordinates (WGS84) */
const PLACES = {
    inani: { latitude: 21.2266, longitude: 92.0449 },
    inaniNorth: { latitude: 21.2392, longitude: 92.0392 },
    marineDrive: { latitude: 21.3905, longitude: 91.9948 },
    himchari: { latitude: 21.3552, longitude: 92.0228 },
    himchariHill: { latitude: 21.3601, longitude: 92.0262 },
    laboni: { latitude: 21.4337, longitude: 91.9707 },
    laboniSouth: { latitude: 21.4285, longitude: 91.9735 },
    stMartin: { latitude: 20.6273, longitude: 92.3222 },
    stMartinWest: { latitude: 20.6196, longitude: 92.3155 },
    sonadia: { latitude: 21.5067, longitude: 91.8935 },
} as const;

const DEMO_DISCOVERY: Record<string, { category: string; tags: string[]; place: keyof typeof PLACES }> = {
    "Beginner Surf Lesson at Inani": { category: "water-sports", tags: ["surf", "beginner", "beach", "lesson", "সার্ফিং"], place: "inani" },
    "Sunrise Surf Session": { category: "water-sports", tags: ["surf", "sunrise", "beach", "সমুদ্র"], place: "inaniNorth" },
    "Weekend Surf Camp (2 Days)": { category: "water-sports", tags: ["surf", "camp", "multi-day"], place: "inani" },
    "Marine Drive Sunset Cycling Tour": { category: "adventure", tags: ["cycling", "sunset", "marine drive"], place: "marineDrive" },
    "Himchari Waterfall Jeep Safari": { category: "nature-wildlife", tags: ["jeep", "waterfall", "hills", "ঝর্ণা"], place: "himchari" },
    "Beach Cleanup Volunteer Morning": { category: "family", tags: ["volunteer", "beach", "free", "kids"], place: "laboniSouth" },
    "St. Martin's Island Day Trip": { category: "island-tour", tags: ["island", "boat", "coral", "দ্বীপ"], place: "stMartin" },
    "Coral Snorkeling Experience": { category: "water-sports", tags: ["snorkeling", "coral", "island"], place: "stMartinWest" },
    "Overnight Island Stay Package": { category: "island-tour", tags: ["island", "overnight", "bonfire", "boat"], place: "stMartin" },
    "Tandem Paragliding Flight": { category: "adventure", tags: ["paragliding", "hills", "sea view"], place: "himchariHill" },
    "Paragliding Intro Course": { category: "adventure", tags: ["paragliding", "course"], place: "himchariHill" },
    "Mangrove Kayaking at Sonadia": { category: "nature-wildlife", tags: ["kayak", "mangrove", "birds"], place: "sonadia" },
    "Jet Ski Ride (15 min)": { category: "water-sports", tags: ["jet ski", "beach", "speed"], place: "laboni" },
    "Parasailing Over Laboni": { category: "water-sports", tags: ["parasailing", "beach", "sunset"], place: "laboni" },
};

export const seedDemoDiscovery = async (tag = "") => {
    const categories = await prisma.category.findMany({ select: { id: true, slug: true } });
    const categoryBySlug = new Map(categories.map((c) => [c.slug, c.id]));
    if (categoryBySlug.size === 0) {
        console.warn("[discovery] no categories found — run `prisma migrate deploy` first.");
        return;
    }

    let updated = 0;
    for (const [title, def] of Object.entries(DEMO_DISCOVERY)) {
        const result = await prisma.event.updateMany({
            where: { title, owner: { email: { in: DEMO_OWNER_EMAILS.map((e) => tag + e) } } },
            data: {
                category_id: categoryBySlug.get(def.category) ?? null,
                tags: def.tags,
                ...PLACES[def.place],
            },
        });
        updated += result.count;
    }

    const recs = await recommendationService.recomputeAll();
    console.log(
        `Discovery demo: ${updated} event(s) got a category, tags and a map pin; ` +
            `${recs.rows} recommendation row(s) computed for ${recs.events} event(s) / ${recs.customers} customer(s).`,
    );
};
