import { describe, expect, it } from "vitest";
import {
    applyLiveAdjustments,
    buildEngine,
    buildProfile,
    coOccurrenceSimilarity,
    collaborativeScores,
    combineScores,
    cosineSimilarity,
    evaluateHoldout,
    featureVector,
    holdoutSplit,
    popularityScores,
    precisionAtK,
    priceBand,
    recallAtK,
    recencyWeight,
    recommendForCustomer,
    recommendPopular,
    recommendSimilar,
    weightsFor,
    WEIGHTS_ANONYMOUS,
    WEIGHTS_ESTABLISHED,
    WEIGHTS_NEW_USER,
    type RecBooking,
    type RecEvent,
} from "../recommendation.engine.js";

const now = new Date("2026-12-24T06:00:00.000Z");
const day = (n: number) => new Date(now.getTime() - n * 86_400_000);

const ev = (id: string, over: Partial<RecEvent> = {}): RecEvent => ({
    id,
    category_id: null,
    tags: [],
    per_person_price: 1500,
    latitude: null,
    longitude: null,
    location: null,
    average_rating: 0,
    total_reviews: 0,
    ...over,
});

const bk = (customer_id: string, event_id: string, ago = 10): RecBooking => ({ customer_id, event_id, createdAt: day(ago) });

// Water sports around Inani / Himchari, culture in town, an island trip
const events: RecEvent[] = [
    ev("surf", { category_id: "water", tags: ["surf", "beach"], latitude: 21.22, longitude: 92.04, location: "Inani Beach" }),
    ev("jetski", { category_id: "water", tags: ["jet ski", "beach"], latitude: 21.21, longitude: 92.04, location: "Inani Beach" }),
    ev("kayak", { category_id: "water", tags: ["kayak"], latitude: 21.37, longitude: 92.02, location: "Himchari" }),
    ev("temple", { category_id: "culture", tags: ["heritage"], per_person_price: 400, location: "Ramu" }),
    ev("island", { category_id: "island", tags: ["boat", "island"], per_person_price: 4500, location: "Saint Martin" }),
];

describe("B1 content-based features", () => {
    it("price bands", () => {
        expect(priceBand(300)).toBe(0);
        expect(priceBand(1500)).toBe(2);
        expect(priceBand(50_000)).toBe(6);
    });

    it("cosine similarity: same category + place > different everything", () => {
        const [surf, jetski, , temple] = events.map(featureVector);
        const close = cosineSimilarity(surf!, jetski!);
        const far = cosineSimilarity(surf!, temple!);
        expect(close).toBeGreaterThan(0.6);
        expect(far).toBeLessThan(0.1);
        expect(cosineSimilarity(surf!, surf!)).toBeCloseTo(1, 10);
        expect(cosineSimilarity(new Map(), surf!)).toBe(0);
    });

    it("location stop-words (Cox's Bazar) do not make every event similar", () => {
        const a = featureVector(ev("a", { location: "Cox's Bazar", per_person_price: 100 }));
        const b = featureVector(ev("b", { location: "Cox's Bazar", per_person_price: 50_000 }));
        expect(cosineSimilarity(a, b)).toBe(0);
    });

    it("profile weights recent bookings more", () => {
        expect(recencyWeight(now, now)).toBe(1);
        expect(recencyWeight(day(180), now)).toBeCloseTo(0.5, 5);
        const profile = buildProfile([
            { vector: new Map([["cat:water", 1]]), weight: 1 },
            { vector: new Map([["cat:culture", 2]]), weight: 0.25 },
        ]);
        expect(profile.get("cat:water")).toBe(1);
        expect(profile.get("cat:culture")).toBe(0.25); // unit-length first, then weighted
    });
});

describe("B1 collaborative (item-item co-occurrence)", () => {
    it("sim(i,j) = co / sqrt(n_i * n_j), symmetric", () => {
        const sim = coOccurrenceSimilarity([bk("u1", "surf"), bk("u1", "jetski"), bk("u2", "surf"), bk("u2", "jetski"), bk("u3", "surf"), bk("u3", "temple")]);
        // surf: 3 customers, jetski: 2, both: 2 → 2 / sqrt(6)
        expect(sim.get("surf")!.get("jetski")).toBeCloseTo(2 / Math.sqrt(6), 10);
        expect(sim.get("jetski")!.get("surf")).toBeCloseTo(2 / Math.sqrt(6), 10);
        expect(sim.get("temple")!.get("surf")).toBeCloseTo(1 / Math.sqrt(3), 10);
        expect(sim.get("jetski")!.has("temple")).toBe(false);
    });

    it("repeat bookings of one customer count once", () => {
        const sim = coOccurrenceSimilarity([bk("u1", "surf"), bk("u1", "surf"), bk("u1", "kayak")]);
        expect(sim.get("surf")!.get("kayak")).toBe(1);
    });

    it("scores average over the user's events and skip already booked ones", () => {
        const sim = new Map([
            ["a", new Map([["x", 0.8], ["b", 0.5]])],
            ["b", new Map([["x", 0.4]])],
        ]);
        const scores = collaborativeScores(new Set(["a", "b"]), sim);
        expect(scores.get("x")).toBeCloseTo(0.6, 10);
        expect(scores.has("b")).toBe(false);
    });
});

describe("B1 popularity", () => {
    it("recent bookings dominate, Bayesian rating breaks ties", () => {
        const scores = popularityScores([
            { event_id: "busy", recent_bookings: 40, average_rating: 4.2, total_reviews: 30 },
            { event_id: "quiet", recent_bookings: 2, average_rating: 5, total_reviews: 1 },
            { event_id: "none", recent_bookings: 0, average_rating: 0, total_reviews: 0 },
        ]);
        expect(scores.get("busy")!).toBeGreaterThan(scores.get("quiet")!);
        expect(scores.get("quiet")!).toBeGreaterThan(scores.get("none")!);
        expect(scores.get("busy")!).toBeLessThanOrEqual(1);
    });

    it("one 5★ review does not beat many 4.8★ reviews when bookings are equal", () => {
        const scores = popularityScores([
            { event_id: "one", recent_bookings: 5, average_rating: 5, total_reviews: 1 },
            { event_id: "many", recent_bookings: 5, average_rating: 4.8, total_reviews: 50 },
        ]);
        expect(scores.get("many")!).toBeGreaterThan(scores.get("one")!);
    });
});

describe("B1 final score", () => {
    it("weights depend on how much the user has booked", () => {
        expect(weightsFor(0, false)).toBe(WEIGHTS_ANONYMOUS);
        expect(weightsFor(1, true)).toBe(WEIGHTS_NEW_USER);
        expect(weightsFor(3, false)).toBe(WEIGHTS_NEW_USER);
        expect(weightsFor(3, true)).toBe(WEIGHTS_ESTABLISHED);
        for (const w of [WEIGHTS_ANONYMOUS, WEIGHTS_NEW_USER, WEIGHTS_ESTABLISHED]) {
            expect(w.content + w.collaborative + w.popularity).toBeCloseTo(1, 10);
        }
    });

    it("weighted sum, sorted, excluded ids dropped, reasons attached", () => {
        const items = combineScores(
            ["a", "b", "c", "d"],
            {
                content: new Map([["a", 1], ["b", 0.2]]),
                collaborative: new Map([["b", 1]]),
                popularity: new Map([["a", 0.5], ["b", 0.5], ["c", 0.6]]),
            },
            { content: 0.5, collaborative: 0.3, popularity: 0.2 },
            new Set(["d"]),
        );
        expect(items.map((i) => i.event_id)).toEqual(["a", "b", "c"]);
        expect(items[0]!.score).toBeCloseTo(0.6, 4);
        expect(items[1]!.score).toBeCloseTo(0.5, 4);
        expect(items[1]!.reasons).toContain("also_booked");
        expect(items[0]!.reasons).toContain("similar_to_your_bookings");
    });

    it("full / past events are dropped, weather-unsafe ones pushed down (B2)", () => {
        expect(applyLiveAdjustments(0.8, { available: false })).toBeNull();
        expect(applyLiveAdjustments(0.8, { available: true })).toBe(0.8);
        expect(applyLiveAdjustments(0.8, { available: true, safety: "SAFE" })).toBe(0.8);
        expect(applyLiveAdjustments(0.8, { available: true, safety: "CAUTION" })).toBe(0.64);
        expect(applyLiveAdjustments(0.8, { available: true, safety: "UNSAFE" })).toBe(0.24);
    });
});

describe("B1 end to end", () => {
    const bookings = [
        bk("u1", "surf"), bk("u1", "jetski"),
        bk("u2", "surf"), bk("u2", "jetski"),
        bk("u3", "surf"), bk("u3", "island"),
        bk("u4", "temple"),
        bk("new", "surf"),
    ];
    const popularity = events.map((e) => ({
        event_id: e.id,
        recent_bookings: bookings.filter((b) => b.event_id === e.id).length,
        average_rating: e.average_rating,
        total_reviews: e.total_reviews,
    }));
    const engine = buildEngine({ events, bookings, popularity, now });

    it("a surfer gets the other beach water sport first and never an event they booked", () => {
        const recs = recommendForCustomer(engine, "new", 3);
        expect(recs[0]!.event_id).toBe("jetski");
        expect(recs.map((r) => r.event_id)).not.toContain("surf");
    });

    it("unknown visitors get the popularity fallback", () => {
        const recs = recommendForCustomer(engine, "stranger", 2);
        expect(recs).toEqual(recommendPopular(engine, 2));
        expect(recs[0]!.event_id).toBe("surf");
    });

    it("similar events: co-booked + content similar, never the event itself", () => {
        const recs = recommendSimilar(engine, "surf", 4);
        expect(recs[0]!.event_id).toBe("jetski");
        expect(recs.map((r) => r.event_id)).not.toContain("surf");
        // an event nobody co-booked still gets content-based neighbours
        expect(recommendSimilar(engine, "kayak", 2)[0]!.event_id).toMatch(/surf|jetski/);
    });
});

describe("B1 evaluation (precision@k / recall@k)", () => {
    it("metrics", () => {
        expect(precisionAtK(["a", "b", "c", "d", "e"], new Set(["a", "e", "z"]), 5)).toBeCloseTo(0.4, 10);
        expect(recallAtK(["a", "b", "c", "d", "e"], new Set(["a", "e", "z"]), 5)).toBeCloseTo(2 / 3, 10);
        expect(recallAtK(["a"], new Set(), 5)).toBe(0);
        expect(precisionAtK(["a"], new Set(["a"]), 0)).toBe(0);
    });

    it("holds out the newest 20% of bookings", () => {
        const list = Array.from({ length: 10 }, (_, i) => bk(`u${i}`, "surf", 10 - i));
        const { train, test } = holdoutSplit(list);
        expect(train).toHaveLength(8);
        expect(test).toHaveLength(2);
        expect(Math.min(...test.map((b) => b.createdAt.getTime()))).toBeGreaterThan(
            Math.max(...train.map((b) => b.createdAt.getTime())),
        );
    });

    it("the hybrid model finds the held-out co-booked event", () => {
        const history: RecBooking[] = [];
        // 8 customers booked surf then jetski; the last 2 only booked surf before the test period
        for (let i = 0; i < 8; i++) history.push(bk(`c${i}`, "surf", 100 - i), bk(`c${i}`, "jetski", 90 - i));
        for (let i = 0; i < 4; i++) history.push(bk(`t${i}`, "temple", 80 - i));
        history.push(bk("x1", "surf", 50), bk("x2", "surf", 49));
        history.push(bk("x1", "jetski", 1), bk("x2", "jetski", 1), bk("t0", "island", 1), bk("t1", "island", 1));
        const result = evaluateHoldout(events, history, 5);
        expect(result.test_bookings).toBe(Math.ceil(history.length * 0.2));
        expect(result.users_evaluated).toBeGreaterThan(0);
        expect(result.recall_at_k).toBeGreaterThan(0);
        expect(result.precision_at_k).toBeGreaterThan(0);
        expect(result.precision_at_k).toBeLessThanOrEqual(1);
    });
});
