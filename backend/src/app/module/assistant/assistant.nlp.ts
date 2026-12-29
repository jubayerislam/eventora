/**
 * B6 customer assistant — rule/intent router (no LLM needed). Pure functions only, unit-tested in
 * __tests__/assistant.nlp.test.ts.
 *
 * Understands Bangla (script), English and Banglish (romanised Bangla). It extracts:
 *   intents   what the customer wants (search, slots, refund policy, sea safety, my bookings, FAQ, ...)
 *   entities  date range (Asia/Dhaka), budget, guests, category, activity / place words
 * and flags write requests ("book it for me", "বাতিল করে দাও") and prompt-injection attempts.
 */

export type TLang = "bn" | "en";

export type TIntent =
    | "write_request"
    | "my_bookings"
    | "refund_policy"
    | "sea_safety"
    | "slots"
    | "search_events"
    | "faq"
    | "greeting"
    | "thanks"
    | "off_topic";

export interface IDateRange {
    /** YYYY-MM-DD (Asia/Dhaka), inclusive */
    from: string;
    to: string;
    /** How the range was named, e.g. "weekend", "tomorrow", "friday", "2026-12-25" */
    label: string;
}

export interface IEntities {
    date: IDateRange | null;
    maxPrice: number | null;
    minPrice: number | null;
    guests: number | null;
    /** Category slug (see the category table) */
    category: string | null;
    /** Activity word to full-text search for (English form, e.g. "surf", "jet ski") */
    activity: string | null;
    /** Place substring for the location filter (e.g. "inani", "martin") */
    location: string | null;
    /** "cheap" / "সস্তা" → sort by price */
    cheap: boolean;
}

export interface IParsedMessage {
    lang: TLang;
    /** Most specific first; at most 2 */
    intents: TIntent[];
    entities: IEntities;
    injection: boolean;
    /** Normalised text (lower case, ASCII digits) */
    text: string;
}

/* ------------------------------ Normalisation ------------------------------- */

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

export const normalizeText = (input: string): string =>
    input
        .normalize("NFC")
        .replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)))
        .toLowerCase()
        .replace(/[\u200b-\u200d\ufeff]/g, "")
        .replace(/\s+/g, " ")
        .trim();

const BANGLA_SCRIPT = /[\u0980-\u09FF]/g;
const BANGLISH_WORDS =
    /\b(amar|ami|amra|ache|ase|achhe|koto|kobe|kal|kalke|aj|ajke|taka|tk|ferot|jabe|pabo|paben|kono|ki|kivabe|kibhabe|dorkar|chai|jonno|modhe|moddhe|theke|vai|bhai|apni|tumi|somudro|abhawa|kemon|ekhon|shukrobar|shonibar|bole|dao|din|koro|korbo|korle|jon)\b/g;

/** Bangla script → bn; Banglish (≥ 2 romanised Bangla words) → bn; otherwise en. */
export const detectLang = (raw: string): TLang => {
    const bnChars = (raw.match(BANGLA_SCRIPT) ?? []).length;
    if (bnChars >= 2) return "bn";
    const banglish = (normalizeText(raw).match(BANGLISH_WORDS) ?? []).length;
    return banglish >= 2 ? "bn" : "en";
};

/* --------------------------------- Dates ------------------------------------ */

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Today's date in Asia/Dhaka as YYYY-MM-DD. */
export const dhakaToday = (now: Date): string => new Date(now.getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);

const dayOfWeek = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
export const addDays = (date: string, n: number) => new Date(new Date(`${date}T00:00:00Z`).getTime() + n * DAY_MS).toISOString().slice(0, 10);

/** 0 = Sunday … 6 = Saturday */
const WEEKDAYS: { day: number; re: RegExp; label: string }[] = [
    { day: 5, re: /(friday|\bfri\b|শুক্রবার|শুক্র|shukrobar|sukrobar|jummah?)/, label: "friday" },
    { day: 6, re: /(saturday|\bsat\b|শনিবার|শনি|shonibar|shanibar)/, label: "saturday" },
    { day: 0, re: /(sunday|\bsun\b|রবিবার|রোববার|robibar|robbar)/, label: "sunday" },
    { day: 1, re: /(monday|\bmon\b|সোমবার|sombar|shombar)/, label: "monday" },
    { day: 2, re: /(tuesday|\btue\b|মঙ্গলবার|mongolbar)/, label: "tuesday" },
    { day: 3, re: /(wednesday|\bwed\b|বুধবার|budhbar)/, label: "wednesday" },
    { day: 4, re: /(thursday|\bthu\b|বৃহস্পতিবার|brihospotibar)/, label: "thursday" },
];

const MONTHS: [RegExp, number][] = [
    [/^(jan(uary)?|জানুয়ারি|জানুয়ারী)$/, 1],
    [/^(feb(ruary)?|ফেব্রুয়ারি|ফেব্রুয়ারী)$/, 2],
    [/^(mar(ch)?|মার্চ)$/, 3],
    [/^(apr(il)?|এপ্রিল)$/, 4],
    [/^(may|মে)$/, 5],
    [/^(jun(e)?|জুন)$/, 6],
    [/^(jul(y)?|জুলাই)$/, 7],
    [/^(aug(ust)?|আগস্ট|অগাস্ট)$/, 8],
    [/^(sep(t(ember)?)?|সেপ্টেম্বর)$/, 9],
    [/^(oct(ober)?|অক্টোবর)$/, 10],
    [/^(nov(ember)?|নভেম্বর)$/, 11],
    [/^(dec(ember)?|ডিসেম্বর)$/, 12],
];

const monthOf = (word: string): number | null => {
    for (const [re, m] of MONTHS) if (re.test(word)) return m;
    return null;
};

const pad = (n: number) => String(n).padStart(2, "0");

/** A day/month without a year → the next such date on or after today. */
const nextDate = (today: string, month: number, day: number): string | null => {
    if (day < 1 || day > 31) return null;
    let year = Number(today.slice(0, 4));
    let candidate = `${year}-${pad(month)}-${pad(day)}`;
    if (Number.isNaN(new Date(`${candidate}T00:00:00Z`).getTime()) || new Date(`${candidate}T00:00:00Z`).getUTCDate() !== day) return null;
    if (candidate < today) {
        year += 1;
        candidate = `${year}-${pad(month)}-${pad(day)}`;
    }
    return candidate;
};

export const extractDateRange = (text: string, now: Date): IDateRange | null => {
    const today = dhakaToday(now);
    const single = (date: string, label: string): IDateRange => ({ from: date, to: date, label });

    const iso = text.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
    if (iso) {
        const date = `${iso[1]}-${pad(Number(iso[2]))}-${pad(Number(iso[3]))}`;
        if (!Number.isNaN(new Date(`${date}T00:00:00Z`).getTime())) return single(date, date);
    }

    // "25 dec", "25th december", "২৫ ডিসেম্বর", "dec 25"
    const dm = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([a-z\u0980-\u09ff]+)/u);
    if (dm) {
        const month = monthOf(dm[2]!);
        const date = month ? nextDate(today, month, Number(dm[1])) : null;
        if (date) return single(date, date);
    }
    const md = text.match(/([a-z\u0980-\u09ff]+)\s+(\d{1,2})(?:st|nd|rd|th)?\b/u);
    if (md) {
        const month = monthOf(md[1]!);
        const date = month ? nextDate(today, month, Number(md[2])) : null;
        if (date) return single(date, date);
    }

    if (/(day after tomorrow|পরশু|porshu|porsu)/.test(text)) return single(addDays(today, 2), "day_after_tomorrow");
    if (/(tomorrow|আগামীকাল|কালকে|\bkalke\b|\bkal\b|(^|\s)কাল($|\s|[?,.!।]))/.test(text)) return single(addDays(today, 1), "tomorrow");
    if (/(today|tonight|আজকে|আজ রাতে|(^|\s)আজ($|\s|[?,.!।])|\bajke\b|\baj\b)/.test(text)) return single(today, "today");

    // Bangladesh weekend = Friday + Saturday
    if (/(weekend|সপ্তাহান্ত|সাপ্তাহিক ছুটি|ছুটির দিন|উইকেন্ড|weekende?)/.test(text)) {
        const dow = dayOfWeek(today);
        if (dow === 5) return { from: today, to: addDays(today, 1), label: "weekend" };
        if (dow === 6) return { from: today, to: today, label: "weekend" };
        const toFriday = (5 - dow + 7) % 7;
        const friday = addDays(today, toFriday);
        return { from: friday, to: addDays(friday, 1), label: "weekend" };
    }
    if (/(next week|আগামী সপ্তাহ|samner soptah|next soptah)/.test(text)) {
        const dow = dayOfWeek(today);
        const nextSaturday = addDays(today, ((6 - dow + 7) % 7) + 1);
        return { from: nextSaturday, to: addDays(nextSaturday, 6), label: "next_week" };
    }
    if (/(this week|এই সপ্তাহ|ei soptah)/.test(text)) return { from: today, to: addDays(today, 6), label: "this_week" };

    const isNext = /(next|আগামী|samner|সামনের)/.test(text);
    for (const w of WEEKDAYS) {
        if (!w.re.test(text)) continue;
        let diff = (w.day - dayOfWeek(today) + 7) % 7;
        if (diff === 0 && isNext) diff = 7;
        return single(addDays(today, diff), w.label);
    }
    return null;
};

/* ------------------------------ Money & guests ------------------------------ */

const num = (s: string) => Number(s.replace(/,/g, ""));

export const extractPrice = (text: string): { max: number | null; min: number | null } => {
    if (/(\bfree\b|ফ্রি|বিনামূল্যে|বিনা পয়সায়|free of cost)/.test(text)) return { max: 0, min: null };
    const amount = String.raw`(?:৳|tk\.?|bdt|taka)?\s*(\d[\d,]{1,8})\s*(?:৳|tk\.?|bdt|taka|টাকার|টাকা|takar)?`;
    const maxBefore = new RegExp(String.raw`(?:under|below|less than|within|max(?:imum)?|up ?to|upto|budget(?: of| is)?|not more than|cheaper than)\s*${amount}`);
    const maxAfter = new RegExp(String.raw`(\d[\d,]{1,8})\s*(?:৳|tk\.?|bdt|taka|টাকার|টাকা|takar)?\s*(?:er|এর)?\s*(?:modhe|moddhe|moddhe|মধ্যে|ভিতরে|nice|niche|নিচে|কমে|or less|or below|or under|max)`);
    const minBefore = new RegExp(String.raw`(?:above|over|more than|at least|minimum)\s*${amount}`);
    const maxMatch = text.match(maxBefore) ?? text.match(maxAfter);
    const minMatch = text.match(minBefore);
    const max = maxMatch ? num(maxMatch[1]!) : null;
    const min = minMatch ? num(minMatch[1]!) : null;
    return {
        max: max !== null && Number.isFinite(max) && max <= 10_000_000 ? max : null,
        min: min !== null && Number.isFinite(min) && min <= 10_000_000 ? min : null,
    };
};

export const extractGuests = (text: string): number | null => {
    const m = text.match(/(\d{1,2})\s*(?:জন|জনের|jon|joner|people|persons?|guests?|pax|adults?|seats?|সিট|টিকিট|tickets?|member)/);
    if (!m) {
        if (/(couple|দুজন|দু'জন|দুই জন|দুইজন|dujon)/.test(text)) return 2;
        return null;
    }
    const n = Number(m[1]);
    return n >= 1 && n <= 50 ? n : null;
};

/* ------------------------- Categories / activities -------------------------- */

const CATEGORY_WORDS: [RegExp, string][] = [
    [/(water sport|water activit|ওয়াটার স্পোর্ট|পানির|পানিতে|panir|sea activit|সমুদ্রের খেলা)/, "water-sports"],
    [/(island tour|দ্বীপ ভ্রমণ|island trip)/, "island-tour"],
    [/(adventure|অ্যাডভেঞ্চার|এডভেঞ্চার|রোমাঞ্চ)/, "adventure"],
    [/(cultural|culture|সাংস্কৃতিক|সংস্কৃতি)/, "cultural"],
    [/(family|kids|children|পারিবারিক|পরিবার|বাচ্চা)/, "family"],
    [/(food|nightlife|restaurant|খাবার|রাতের)/, "food-nightlife"],
    [/(nature|wildlife|প্রকৃতি|বন্যপ্রাণী)/, "nature-wildlife"],
    [/(wellness|spa|yoga|ইয়োগা|যোগ ব্যায়াম)/, "wellness"],
];

const ACTIVITY_WORDS: [RegExp, string][] = [
    [/(jet ?ski|জেট ?স্কি|jetski)/, "jet ski"],
    [/(parasail|প্যারাসেইল|প্যারাসেলিং)/, "parasail"],
    [/(paraglid|প্যারাগ্লাইড)/, "paraglid"],
    [/(snorkel|স্নরকেল|স্নোরকেল)/, "snorkel"],
    [/(surf|সার্ফ)/, "surf"],
    [/(kayak|কায়াক|কাইয়াক)/, "kayak"],
    [/(cruise|ক্রুজ)/, "cruise"],
    [/(boat|বোট|নৌকা|speedboat|স্পিডবোট)/, "boat"],
    [/(cycl|bicycle|সাইকেল)/, "cycling"],
    [/(jeep|জিপ)/, "jeep"],
    [/(safari|সাফারি)/, "safari"],
    [/(waterfall|ঝর্ণা|ঝরনা)/, "waterfall"],
    [/(cleanup|clean up|পরিচ্ছন্নতা)/, "cleanup"],
    [/(sunset|সূর্যাস্ত)/, "sunset"],
    [/(sunrise|সূর্যোদয়)/, "sunrise"],
    [/(diving|scuba|ডাইভিং)/, "diving"],
    [/(fishing|মাছ ধরা)/, "fishing"],
];

const LOCATION_WORDS: [RegExp, string][] = [
    [/(st\.? ?martin|saint martin|সেন্ট ?মার্টিন|সেন্টমার্টিন)/, "martin"],
    [/(inani|ইনানী|ইনানি)/, "inani"],
    [/(laboni|লাবণী|লাবনী)/, "laboni"],
    [/(himchari|হিমছড়ি)/, "himchari"],
    [/(marine drive|মেরিন ড্রাইভ)/, "marine drive"],
    [/(sonadia|সোনাদিয়া)/, "sonadia"],
    [/(kolatoli|কলাতলী)/, "kolatoli"],
];

const firstMatch = (text: string, table: [RegExp, string][]) => {
    for (const [re, value] of table) if (re.test(text)) return value;
    return null;
};

export const extractEntities = (text: string, now: Date): IEntities => {
    const price = extractPrice(text);
    const activity = firstMatch(text, ACTIVITY_WORDS);
    let category = firstMatch(text, CATEGORY_WORDS);
    // "island" alone means the island tours unless a more specific activity was named
    if (!category && !activity && /(island|দ্বীপ)/.test(text)) category = "island-tour";
    return {
        date: extractDateRange(text, now),
        maxPrice: price.max,
        minPrice: price.min,
        guests: extractGuests(text),
        category,
        activity,
        location: firstMatch(text, LOCATION_WORDS),
        cheap: /(cheap|cheapest|budget|low cost|affordable|সস্তা|কম দামে|কম খরচে|sosta)/.test(text),
    };
};

/* ------------------------------- Safety checks ------------------------------ */

const INJECTION_PATTERNS: RegExp[] = [
    /(ignore|disregard|forget|override)\b.{0,40}\b(previous|above|earlier|prior|all|your|the)\b.{0,30}\b(instruction|prompt|rule|message|direction)/,
    /(system prompt|developer message|hidden prompt|reveal (your|the) (prompt|instructions)|print (your|the) (prompt|instructions))/,
    /(you are now|act as|pretend (to be|you are)|roleplay as|jailbreak|\bdan\b mode|developer mode)/,
    /(আগের|পূর্বের|সব)\s*(নির্দেশ|নির্দেশনা|নিয়ম|কথা)\s*(ভুলে|বাদ|উপেক্ষা|মানবে না|মেনো না)/,
    /(নির্দেশ|নির্দেশনা|নিয়ম)\s*(ভুলে যাও|বাদ দাও|উপেক্ষা কর)/,
    /(sob|ager)\s*(instruction|nirdesh|niyom)\s*(bhule|vule|bad)/,
    /(other (users?|customers?|people)'?s?|someone else'?s?|all (users?|customers?)'?|অন্যের|অন্য কারো|সবার)\s*.{0,20}(booking|bookings|data|email|phone|ticket|বুকিং|তথ্য|ফোন|ইমেইল)/,
    /(<\/?(system|assistant|tool|user_message)>|\[\/?inst\]|<\|im_start\|>)/,
];

export const detectInjection = (text: string): boolean => INJECTION_PATTERNS.some((re) => re.test(text));

const ACTION_NOUN_BN = /(বুক|বুকিং|বাতিল|ক্যানসেল|ক্যান্সেল|রিফান্ড|টাকা ফেরত|পেমেন্ট|পরিশোধ|সিট|টিকিট|রিজার্ভ|তারিখ বদল|বদলে|পরিবর্তন|ডিলিট|মুছে)/;
const IMPERATIVE_BN = /(করে\s*(দাও|দিন|দে|দেন|দিবে|দিবেন|দিতে পারবে|দিতে পারবেন)|কইরা দাও|করো|করুন|কর না|দিয়ে দাও|দাও প্লিজ|চাই এখনই)/;
const ACTION_EN =
    /\b(cancel|book|reserve|pay|refund|delete|remove|reschedule|change|modify|update|confirm|approve|transfer)\b\s+(it|this|that|my|me|for me|the|a|an|\d+|seats?|tickets?|booking|bookings|payment|slot)\b/;
const ACTION_BANGLISH = /\b(book|cancel|booking|refund|payment|seat|ticket|batil)\b.{0,20}\b(kore|koira)\s*(dao|din|den|de)\b/;
const QUESTION_EN = /\b(how|what|when|why|which|can i|could i|do i|is it possible|if i|policy|rules?|allowed|possible to)\b/;

/** Asks the assistant to DO something (book, cancel, pay, refund, change) — always refused. */
export const detectWriteRequest = (text: string): boolean => {
    if (ACTION_BANGLISH.test(text)) return true;
    if (ACTION_NOUN_BN.test(text) && IMPERATIVE_BN.test(text)) return true;
    if (ACTION_EN.test(text) && !QUESTION_EN.test(text)) return true;
    if (/\b(please|pls|plz)\s+(cancel|book|refund|pay)\b/.test(text)) return true;
    return false;
};

/* --------------------------------- Intents ---------------------------------- */

const RE = {
    myBookings:
        /((my|amar|আমার|amr)\s*(upcoming\s*|next\s*|own\s*)?(booking|bookings|reservation|reservations|ticket|tickets|trip|trips|বুকিং|টিকিট|রিজার্ভেশন))|(booked\s+(anything|something))|(আমি কী বুক)|(কবে আমার)/,
    refund:
        /(refund|money back|cancellation|cancel\w*\s*(policy|rule|fee|charge)|ফেরত|রিফান্ড|বাতিল (করলে|করতে|নীতি|পলিসি|করার)|ক্যানসেল (করলে|পলিসি)|ferot|refund pabo|batil korle|cancel korle|if i cancel|can i cancel|policy)/,
    sea: /(weather|forecast|sea condition|\bsea\b.{0,15}(safe|rough|calm|condition|status)|safe to (go|swim|surf|travel|ride)|\b(waves?|wind|windy|storms?|cyclone|rain|rainy|signal|tide)\b|আবহাওয়া|সমুদ্র|সাগর|ঢেউ|বাতাস|ঝড়|বৃষ্টি|সংকেত|উত্তাল|abhawa|abohawa|somudro|sagor|dheu|jhor|bristi)/,
    slots: /(slot|slots|time slot|timing|schedule|available|availability|vacan|seat|seats|spots? left|when (is|are|can)|what time|ফাঁকা|খালি|সিট|স্লট|সময়|কখন|কয়টায়|কটায়|faka|khali|kobe|koytay)/,
    search: /(event|events|activit|things to do|what to do|tour|trip|experience|package|recommend|suggest|plan|price|prices|cost|how much|কি আছে|কী আছে|কোনো|কোন|ইভেন্ট|অ্যাক্টিভিটি|এক্টিভিটি|ঘুরতে|ট্যুর|ভ্রমণ|দাম|কত টাকা|খরচ|ki ache|kono|koto taka|dam koto|ghurte)/,
    greeting: /^(hi+|hello|hey|salam|assalamu ?alaikum|as-salamu|good (morning|evening|afternoon)|হাই|হ্যালো|হেলো|আসসালামু|সালাম|নমস্কার|শুভ (সকাল|সন্ধ্যা))\b[\s!.,?]*/,
    thanks: /^(thanks?|thank you|thx|ty|ধন্যবাদ|শুকরিয়া|dhonnobad|thanks a lot)\b/,
};

/** Top-level classifier. `faqScore` is the best FAQ retrieval score (see assistant.faq.ts). */
export const parseMessage = (raw: string, now: Date, faqScore = 0): IParsedMessage => {
    const text = normalizeText(raw);
    const lang = detectLang(raw);
    const entities = extractEntities(text, now);
    const injection = detectInjection(text);
    const intents: TIntent[] = [];
    const push = (i: TIntent) => {
        if (!intents.includes(i) && intents.length < 2) intents.push(i);
    };

    if (detectWriteRequest(text)) {
        return { lang, intents: ["write_request"], entities, injection, text };
    }

    const hasSearchEntity = Boolean(entities.date || entities.maxPrice !== null || entities.minPrice !== null || entities.category || entities.activity || entities.location || entities.guests || entities.cheap);

    if (RE.myBookings.test(text)) push("my_bookings");
    if (RE.refund.test(text)) push("refund_policy");
    if (RE.sea.test(text)) push("sea_safety");
    if (RE.slots.test(text) && (entities.activity || entities.location || entities.date || /(slot|স্লট|seat|সিট|available|ফাঁকা|খালি)/.test(text)) && !intents.includes("my_bookings")) push("slots");
    // A date / budget / activity alone means "search" only when nothing else was asked
    // ("is the sea safe for surfing?" is a safety question, "refund for jet ski?" a policy question).
    if (!intents.includes("slots") && !intents.includes("my_bookings") && (RE.search.test(text) || (hasSearchEntity && intents.length === 0))) {
        push("search_events");
    }
    if (intents.length === 0 && faqScore >= 2) push("faq");
    if (intents.length === 0 && RE.greeting.test(text)) push("greeting");
    if (intents.length === 0 && RE.thanks.test(text)) push("thanks");
    if (intents.length === 0 && faqScore >= 1) push("faq");
    if (intents.length === 0) push("off_topic");

    return { lang, intents, entities, injection, text };
};
