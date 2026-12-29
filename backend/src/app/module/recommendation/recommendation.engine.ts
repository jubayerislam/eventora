/**
 * B1: recommendation engine — pure functions, no database, no LLM (unit-tested).
 *
 *  - Content-based: every event becomes a sparse feature vector (category, tags, price band, map cell,
 *    location words). A user's profile is the (recency-weighted) sum of the vectors of the events they booked;
 *    candidates are scored with cosine similarity.
 *  - Collaborative (item-item): co-occurrence of events in the same customer's bookings, normalised like a
 *    cosine (co / sqrt(n_i * n_j)) — "people who booked X also booked Y".
 *  - Popularity fallback: bookings in the last 30 days + Bayesian-averaged rating.
 *  - Final score = weighted sum (weights depend on how much data the user has), then full / past events are
 *    dropped and events whose next slot is weather-UNSAFE (B2) are pushed down.
 *  - Evaluation: hold out the newest 20% of bookings, measure precision@k / recall@k.
 */

export type SparseVector = Map<string, number>;

export interface RecEvent {
    id: string;
    category_id: string | null;
    tags: string[];
    per_person_price: number;
    latitude: number | null;
    longitude: number | null;
    location: string | null;
    average_rating: number;
    total_reviews: number;
}

export interface RecBooking {
    customer_id: string;
    event_id: string;
    createdAt: Date;
}

export interface PopularityStat {
    event_id: string;
    /** bookings in the popularity window (30 days) */
    recent_bookings: number;
    average_rating: number;
    total_reviews: number;
}

export interface ScoreWeights {
    content: number;
    collaborative: number;
    popularity: number;
}

export interface ScoredItem {
    event_id: string;
    score: number;
    components: { content: number; collaborative: number; popularity: number };
    reasons: string[];
}

export type SafetyLevelLike = "SAFE" | "CAUTION" | "UNSAFE";

// ---------- tunables ----------
export const FEATURE_WEIGHTS = { category: 1, tag: 0.7, price: 0.5, priceNeighbour: 0.2, geo: 0.6, location: 0.3 };
/** Price bands (BDT per person) */
export const PRICE_BANDS = [500, 1000, 2000, 3500, 6000, 10000] as const;
/** ≈ 0.1° (11 km) map cells */
export const GEO_CELL_DEG = 0.1;
/** Collaborative filtering kicks in once a user has this many distinct booked events */
export const COLLAB_MIN_USER_EVENTS = 2;
export const WEIGHTS_NEW_USER: ScoreWeights = { content: 0.65, collaborative: 0, popularity: 0.35 };
export const WEIGHTS_ESTABLISHED: ScoreWeights = { content: 0.35, collaborative: 0.45, popularity: 0.2 };
export const WEIGHTS_ANONYMOUS: ScoreWeights = { content: 0, collaborative: 0, popularity: 1 };
export const WEIGHTS_SIMILAR: ScoreWeights = { content: 0.45, collaborative: 0.45, popularity: 0.1 };
/** B2: multiplier for an event whose next slot is CAUTION / UNSAFE */
export const SAFETY_PENALTY: Record<SafetyLevelLike, number> = { SAFE: 1, CAUTION: 0.8, UNSAFE: 0.3 };
/** Recency half-life of a booking in the user profile */
export const PROFILE_HALF_LIFE_DAYS = 180;
/** Words in location strings that say nothing about the place */
const LOCATION_STOPWORDS = new Set(["cox", "coxs", "cox's", "bazar", "bazaar", "the", "and", "road", "bangladesh", "near"]);

// ---------- vectors ----------
export const priceBand = (price: number) => {
    const index = PRICE_BANDS.findIndex((limit) => price < limit);
    return index === -1 ? PRICE_BANDS.length : index;
};

export const locationTokens = (location: string | null | undefined) =>
    (location ?? "")
        .normalize("NFC")
        .toLowerCase()
        .split(/[^\p{L}\p{N}\p{M}']+/u)
        .map((t) => t.replace(/'/g, ""))
        .filter((t) => t.length > 2 && !LOCATION_STOPWORDS.has(t));

export const featureVector = (event: RecEvent): SparseVector => {
    const v: SparseVector = new Map();
    if (event.category_id) v.set(`cat:${event.category_id}`, FEATURE_WEIGHTS.category);
    for (const tag of new Set(event.tags.map((t) => t.toLowerCase()))) v.set(`tag:${tag}`, FEATURE_WEIGHTS.tag);
    const band = priceBand(event.per_person_price);
    v.set(`price:${band}`, FEATURE_WEIGHTS.price);
    if (band > 0) v.set(`price:${band - 1}`, FEATURE_WEIGHTS.priceNeighbour);
    if (band < PRICE_BANDS.length) v.set(`price:${band + 1}`, FEATURE_WEIGHTS.priceNeighbour);
    if (event.latitude !== null && event.longitude !== null) {
        const cell = `${Math.round(event.latitude / GEO_CELL_DEG)}:${Math.round(event.longitude / GEO_CELL_DEG)}`;
        v.set(`geo:${cell}`, FEATURE_WEIGHTS.geo);
    }
    for (const token of new Set(locationTokens(event.location))) v.set(`loc:${token}`, FEATURE_WEIGHTS.location);
    return v;
};

const norm = (v: SparseVector) => {
    let sum = 0;
    for (const value of v.values()) sum += value * value;
    return Math.sqrt(sum);
};

export const cosineSimilarity = (a: SparseVector, b: SparseVector): number => {
    if (a.size === 0 || b.size === 0) return 0;
    const [small, large] = a.size <= b.size ? [a, b] : [b, a];
    let dot = 0;
    for (const [key, value] of small) {
        const other = large.get(key);
        if (other !== undefined) dot += value * other;
    }
    const denominator = norm(a) * norm(b);
    return denominator === 0 ? 0 : dot / denominator;
};

/** Sum of unit-length vectors, each weighted (e.g. by recency). */
export const buildProfile = (items: { vector: SparseVector; weight: number }[]): SparseVector => {
    const profile: SparseVector = new Map();
    for (const { vector, weight } of items) {
        const n = norm(vector);
        if (n === 0 || weight <= 0) continue;
        for (const [key, value] of vector) profile.set(key, (profile.get(key) ?? 0) + (value / n) * weight);
    }
    return profile;
};

export const recencyWeight = (bookedAt: Date, now: Date, halfLifeDays = PROFILE_HALF_LIFE_DAYS) => {
    const ageDays = Math.max(0, (now.getTime() - bookedAt.getTime()) / 86_400_000);
    return Math.pow(0.5, ageDays / halfLifeDays);
};

// ---------- collaborative ----------
/** customer → distinct booked event ids */
export const eventsByCustomer = (bookings: RecBooking[]) => {
    const map = new Map<string, Set<string>>();
    for (const b of bookings) {
        let set = map.get(b.customer_id);
        if (!set) map.set(b.customer_id, (set = new Set()));
        set.add(b.event_id);
    }
    return map;
};

/**
 * Item-item similarity from co-occurrence: sim(i, j) = co(i, j) / sqrt(n_i * n_j), where n_i is the number of
 * customers who booked i and co(i, j) the number who booked both. Symmetric, 0..1.
 */
export const coOccurrenceSimilarity = (bookings: RecBooking[]) => {
    const byCustomer = eventsByCustomer(bookings);
    const itemCount = new Map<string, number>();
    const co = new Map<string, Map<string, number>>();
    for (const events of byCustomer.values()) {
        const list = [...events];
        for (const id of list) itemCount.set(id, (itemCount.get(id) ?? 0) + 1);
        for (let i = 0; i < list.length; i++) {
            for (let j = i + 1; j < list.length; j++) {
                const a = list[i]!;
                const b = list[j]!;
                for (const [x, y] of [
                    [a, b],
                    [b, a],
                ] as const) {
                    let row = co.get(x);
                    if (!row) co.set(x, (row = new Map()));
                    row.set(y, (row.get(y) ?? 0) + 1);
                }
            }
        }
    }
    const sim = new Map<string, Map<string, number>>();
    for (const [x, row] of co) {
        const out = new Map<string, number>();
        for (const [y, count] of row) out.set(y, count / Math.sqrt(itemCount.get(x)! * itemCount.get(y)!));
        sim.set(x, out);
    }
    return sim;
};

/** Average similarity of a candidate to the user's booked events (0..1). */
export const collaborativeScores = (userEvents: Set<string>, sim: Map<string, Map<string, number>>) => {
    const scores = new Map<string, number>();
    if (userEvents.size === 0) return scores;
    for (const booked of userEvents) {
        const row = sim.get(booked);
        if (!row) continue;
        for (const [candidate, value] of row) {
            if (userEvents.has(candidate)) continue;
            scores.set(candidate, (scores.get(candidate) ?? 0) + value / userEvents.size);
        }
    }
    return scores;
};

// ---------- popularity ----------
/**
 * 0..1: 70% recent bookings (log-scaled against the most booked event), 30% Bayesian rating
 * ((v·R + m·C) / (v + m) with prior mean C and weight m, so one 5★ review does not beat fifty 4.8★ ones).
 */
export const popularityScores = (stats: PopularityStat[], priorMean = 4, priorWeight = 5) => {
    const maxBookings = Math.max(0, ...stats.map((s) => s.recent_bookings));
    const scores = new Map<string, number>();
    for (const s of stats) {
        const bookings = maxBookings > 0 ? Math.log1p(s.recent_bookings) / Math.log1p(maxBookings) : 0;
        const bayes =
            (s.total_reviews * s.average_rating + priorWeight * priorMean) / (s.total_reviews + priorWeight);
        scores.set(s.event_id, 0.7 * bookings + 0.3 * (bayes / 5));
    }
    return scores;
};

// ---------- combining ----------
export const weightsFor = (userEventCount: number, hasCollaborativeSignal: boolean): ScoreWeights => {
    if (userEventCount === 0) return WEIGHTS_ANONYMOUS;
    if (userEventCount >= COLLAB_MIN_USER_EVENTS && hasCollaborativeSignal) return WEIGHTS_ESTABLISHED;
    return WEIGHTS_NEW_USER;
};

/** Scales a score map so the maximum is 1 (keeps the weights meaningful). */
export const normalizeMax = (scores: Map<string, number>) => {
    const max = Math.max(0, ...scores.values());
    if (max <= 0) return new Map<string, number>();
    return new Map([...scores].map(([k, v]) => [k, v / max]));
};

const REASON_THRESHOLD = 0.15;

export const combineScores = (
    candidates: string[],
    parts: { content?: Map<string, number>; collaborative?: Map<string, number>; popularity?: Map<string, number> },
    weights: ScoreWeights,
    exclude: Set<string> = new Set(),
): ScoredItem[] => {
    const items: ScoredItem[] = [];
    for (const id of candidates) {
        if (exclude.has(id)) continue;
        const components = {
            content: parts.content?.get(id) ?? 0,
            collaborative: parts.collaborative?.get(id) ?? 0,
            popularity: parts.popularity?.get(id) ?? 0,
        };
        const score =
            weights.content * components.content +
            weights.collaborative * components.collaborative +
            weights.popularity * components.popularity;
        if (score <= 0) continue;
        const reasons: string[] = [];
        if (weights.collaborative > 0 && components.collaborative >= REASON_THRESHOLD) reasons.push("also_booked");
        if (weights.content > 0 && components.content >= REASON_THRESHOLD) reasons.push("similar_to_your_bookings");
        if (weights.popularity > 0 && components.popularity >= 0.5) reasons.push("popular");
        items.push({ event_id: id, score: round4(score), components: mapValues(components, round4), reasons });
    }
    return items.sort((a, b) => b.score - a.score || a.event_id.localeCompare(b.event_id));
};

/**
 * Read-time adjustments: events without a future open slot that has seats are dropped (null);
 * weather CAUTION / UNSAFE (B2) on the next slot lowers the score.
 */
export const applyLiveAdjustments = (
    score: number,
    live: { available: boolean; safety?: SafetyLevelLike | null | undefined },
): number | null => {
    if (!live.available) return null;
    return round4(score * (live.safety ? SAFETY_PENALTY[live.safety] : 1));
};

// ---------- high-level helpers ----------
export interface EngineInput {
    events: RecEvent[];
    /** confirmed / paid bookings used for profiles and co-occurrence */
    bookings: RecBooking[];
    popularity: PopularityStat[];
    now?: Date;
}

export interface Engine {
    vectors: Map<string, SparseVector>;
    sim: Map<string, Map<string, number>>;
    popularity: Map<string, number>;
    byCustomer: Map<string, Set<string>>;
    eventIds: string[];
    now: Date;
    bookings: RecBooking[];
}

export const buildEngine = ({ events, bookings, popularity, now = new Date() }: EngineInput): Engine => ({
    vectors: new Map(events.map((e) => [e.id, featureVector(e)])),
    sim: coOccurrenceSimilarity(bookings),
    popularity: normalizeMax(popularityScores(popularity)),
    byCustomer: eventsByCustomer(bookings),
    eventIds: events.map((e) => e.id),
    now,
    bookings,
});

/** "Recommended for you": content + collaborative + popularity, booked events excluded. */
export const recommendForCustomer = (engine: Engine, customerId: string, limit = 12): ScoredItem[] => {
    const booked = engine.byCustomer.get(customerId) ?? new Set<string>();
    if (booked.size === 0) return recommendPopular(engine, limit);

    const lastBooking = new Map<string, Date>();
    for (const b of engine.bookings) {
        if (b.customer_id !== customerId) continue;
        const prev = lastBooking.get(b.event_id);
        if (!prev || b.createdAt > prev) lastBooking.set(b.event_id, b.createdAt);
    }
    const profile = buildProfile(
        [...booked]
            .filter((id) => engine.vectors.has(id))
            .map((id) => ({
                vector: engine.vectors.get(id)!,
                weight: recencyWeight(lastBooking.get(id) ?? engine.now, engine.now),
            })),
    );
    const content = new Map<string, number>();
    for (const id of engine.eventIds) {
        if (booked.has(id)) continue;
        const similarity = cosineSimilarity(profile, engine.vectors.get(id)!);
        if (similarity > 0) content.set(id, similarity);
    }
    const collaborative = normalizeMax(collaborativeScores(booked, engine.sim));
    const weights = weightsFor(booked.size, collaborative.size > 0);
    return combineScores(engine.eventIds, { content, collaborative, popularity: engine.popularity }, weights, booked).slice(
        0,
        limit,
    );
};

/** Popularity fallback (anonymous visitors / new users). */
export const recommendPopular = (engine: Engine, limit = 12, exclude: Set<string> = new Set()): ScoredItem[] =>
    combineScores(engine.eventIds, { popularity: engine.popularity }, WEIGHTS_ANONYMOUS, exclude).slice(0, limit);

/** "People who booked this also booked": co-occurrence + content similarity to the event. */
export const recommendSimilar = (engine: Engine, eventId: string, limit = 8): ScoredItem[] => {
    const vector = engine.vectors.get(eventId);
    const content = new Map<string, number>();
    if (vector) {
        for (const id of engine.eventIds) {
            if (id === eventId) continue;
            const similarity = cosineSimilarity(vector, engine.vectors.get(id)!);
            if (similarity > 0) content.set(id, similarity);
        }
    }
    const collaborative = normalizeMax(engine.sim.get(eventId) ?? new Map());
    const weights: ScoreWeights =
        collaborative.size > 0 ? WEIGHTS_SIMILAR : { content: 0.8, collaborative: 0, popularity: 0.2 };
    return combineScores(
        engine.eventIds,
        { content, collaborative, popularity: engine.popularity },
        weights,
        new Set([eventId]),
    ).slice(0, limit);
};

// ---------- evaluation ----------
/** Chronological split: the newest `testRatio` of bookings is held out. */
export const holdoutSplit = (bookings: RecBooking[], testRatio = 0.2) => {
    const sorted = [...bookings].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const cut = Math.floor(sorted.length * (1 - testRatio));
    return { train: sorted.slice(0, cut), test: sorted.slice(cut) };
};

export const precisionAtK = (recommended: string[], relevant: Set<string>, k: number) => {
    if (k <= 0) return 0;
    const top = recommended.slice(0, k);
    const hits = top.filter((id) => relevant.has(id)).length;
    return hits / k;
};

export const recallAtK = (recommended: string[], relevant: Set<string>, k: number) => {
    if (relevant.size === 0) return 0;
    const hits = recommended.slice(0, k).filter((id) => relevant.has(id)).length;
    return hits / relevant.size;
};

export interface EvaluationResult {
    k: number;
    train_bookings: number;
    test_bookings: number;
    users_evaluated: number;
    precision_at_k: number;
    recall_at_k: number;
    /** same metrics for the popularity-only baseline */
    baseline_precision_at_k: number;
    baseline_recall_at_k: number;
}

/**
 * Trains on the oldest 80% of bookings and checks whether the events each customer booked in the newest 20%
 * (and had not booked before) appear in their top-k.
 */
export const evaluateHoldout = (
    events: RecEvent[],
    bookings: RecBooking[],
    k = 5,
    testRatio = 0.2,
): EvaluationResult => {
    const { train, test } = holdoutSplit(bookings, testRatio);
    const now = train.length ? train[train.length - 1]!.createdAt : new Date();
    const popularity: PopularityStat[] = events.map((e) => ({
        event_id: e.id,
        recent_bookings: train.filter((b) => b.event_id === e.id).length,
        average_rating: e.average_rating,
        total_reviews: e.total_reviews,
    }));
    const engine = buildEngine({ events, bookings: train, popularity, now });

    const relevantByCustomer = new Map<string, Set<string>>();
    for (const b of test) {
        if (engine.byCustomer.get(b.customer_id)?.has(b.event_id)) continue; // re-booking, not a discovery
        let set = relevantByCustomer.get(b.customer_id);
        if (!set) relevantByCustomer.set(b.customer_id, (set = new Set()));
        set.add(b.event_id);
    }

    let precision = 0;
    let recall = 0;
    let basePrecision = 0;
    let baseRecall = 0;
    for (const [customerId, relevant] of relevantByCustomer) {
        const recs = recommendForCustomer(engine, customerId, k).map((r) => r.event_id);
        const base = recommendPopular(engine, k, engine.byCustomer.get(customerId)).map((r) => r.event_id);
        precision += precisionAtK(recs, relevant, k);
        recall += recallAtK(recs, relevant, k);
        basePrecision += precisionAtK(base, relevant, k);
        baseRecall += recallAtK(base, relevant, k);
    }
    const n = relevantByCustomer.size;
    return {
        k,
        train_bookings: train.length,
        test_bookings: test.length,
        users_evaluated: n,
        precision_at_k: n ? round4(precision / n) : 0,
        recall_at_k: n ? round4(recall / n) : 0,
        baseline_precision_at_k: n ? round4(basePrecision / n) : 0,
        baseline_recall_at_k: n ? round4(baseRecall / n) : 0,
    };
};

function round4(value: number) {
    return Math.round(value * 10_000) / 10_000;
}

function mapValues<T extends Record<string, number>>(obj: T, fn: (v: number) => number): T {
    return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, fn(v)])) as T;
}
