/**
 * B3: rule-based review moderation (works without any LLM). Pure functions only: easy to test and to evaluate.
 *
 * Checks: profanity and toxic words (English, Bangla and romanised Bangla), spam (links, phone numbers, emails,
 * messaging apps, promotion words, repetition, shouting) and rating-vs-text mismatch.
 * The result is only a SUGGESTION (APPROVE / REVIEW / REJECT) with reasons; an admin makes the decision.
 */
export type TSuggestion = "APPROVE" | "REVIEW" | "REJECT";
export type TSentiment = "positive" | "neutral" | "negative";
export type TLanguage = "bn" | "en" | "mixed";

export interface IModerationInput {
    rating: number;
    comment?: string | null;
}

export interface IModerationResult {
    suggestion: TSuggestion;
    reasons: string[];
    reasons_bn: string[];
    flags: string[];
    sentiment: TSentiment;
    /** 0–1 */
    toxicity: number;
    spam: boolean;
    language: TLanguage;
    topics: string[];
    summary: string;
}

// ---------- word lists ----------

/** Severe: always suggest REJECT. English + romanised Bangla (matched as whole tokens after normalising). */
const PROFANITY_EN = [
    "fuck", "fucking", "fucked", "fucker", "motherfucker", "shit", "bullshit", "bitch", "bastard", "asshole", "dick",
    "cunt", "slut", "whore", "wtf", "stfu",
    // romanised Bangla
    "shala", "sala", "harami", "haramjada", "haramzada", "kutta", "kuttar", "magi", "khanki", "chudi", "choda", "bokachoda",
    "chodna", "chudir", "baal", "shuorer", "shuor", "beshya",
];
/** Severe Bangla words, matched as token prefixes (Bangla adds suffixes: কুত্তার, হারামির ...). */
const PROFANITY_BN_PREFIX = ["শালা", "শালার", "হারামি", "হারামজাদা", "কুত্তা", "শুয়োর", "শুওর", "মাগি", "মাগী", "খানকি", "বেশ্যা", "চুদ", "চোদ", "বোকাচোদা"];
/** Severe Bangla words that are only matched as the whole token (short words that start other words, e.g. বালু = sand). */
const PROFANITY_BN_EXACT = ["বাল", "বালের"];

/** Insults / hostile words: toxic, suggest REVIEW (REJECT when there are several). */
const INSULT_EN = [
    "idiot", "idiots", "stupid", "moron", "morons", "dumb", "loser", "losers", "pathetic", "kill", "die", "shameless",
    "fool", "fools", "scum",
    "gadha", "goru", "bolod", "faltu", "beyadob", "chagol",
];
const INSULT_PHRASES_EN = ["go to hell", "shut up", "son of a", "piece of shit"];
const INSULT_BN_PREFIX = ["গাধা", "বলদ", "ফালতু", "বেয়াদব", "জানোয়ার", "ছাগল", "অসভ্য", "নির্লজ্জ", "লজ্জাহীন", "মূর্খ", "জাহান্নাম"];

/** Accusations: can be a real complaint, so a human should read it (REVIEW). */
const ACCUSATION_EN = ["scam", "scammer", "scammers", "fraud", "cheat", "cheater", "cheaters", "cheated", "thief", "thieves", "liar", "liars", "batpar", "chor", "prottarok"];
const ACCUSATION_BN_PREFIX = ["বাটপার", "প্রতারক", "প্রতারণা", "চোর", "ধান্দাবাজ", "ঠগ", "মিথ্যাবাদী"];

const PROMO_EN = [
    "discount", "promo", "promocode", "coupon", "buy now", "click here", "visit my", "visit our", "follow me", "subscribe",
    "earn money", "make money", "bitcoin", "crypto", "casino", "betting", "bet365", "loan", "call now", "dm me", "inbox me",
    "contact me", "cheap price", "best price", "free money", "whatsapp", "telegram", "viber",
];
const PROMO_BN = ["ইনবক্স", "যোগাযোগ করুন", "অফার", "ডিসকাউন্ট", "হোয়াটসঅ্যাপ", "টেলিগ্রাম", "কল করুন", "ভিজিট করুন", "ফ্রি তে"];

const POSITIVE_EN = [
    "good", "great", "amazing", "awesome", "excellent", "love", "loved", "lovely", "nice", "best", "friendly", "helpful",
    "recommend", "recommended", "beautiful", "enjoyed", "enjoy", "fantastic", "wonderful", "perfect", "fun", "safe", "professional",
    "clean", "polite", "memorable", "worth", "superb", "happy", "satisfied", "brilliant", "smooth", "punctual",
];
const NEGATIVE_EN = [
    "bad", "terrible", "horrible", "awful", "worst", "poor", "disappointed", "disappointing", "rude", "dirty", "late", "delay",
    "delayed", "unsafe", "dangerous", "waste", "overpriced", "boring", "never", "broken", "unprofessional", "refund", "cancelled",
    "unhappy", "angry", "problem", "issue", "complaint", "expensive", "crowded", "slow", "careless", "useless", "hate",
];
const POSITIVE_BN = ["ভালো", "ভাল", "চমৎকার", "দারুণ", "দারুন", "অসাধারণ", "সুন্দর", "মজা", "সেরা", "বন্ধুসুলভ", "নিরাপদ", "পরিষ্কার", "খুশি", "উপভোগ", "আন্তরিক", "ধন্যবাদ"];
const NEGATIVE_BN = ["খারাপ", "বাজে", "জঘন্য", "দেরি", "নোংরা", "অভদ্র", "বিপজ্জনক", "হতাশ", "ফালতু", "বিরক্ত", "সমস্যা", "অভিযোগ", "ঝুঁকি", "ভয়ংকর", "ভয়ঙ্কর"];
const NEGATION_EN = ["not", "no", "never", "dont", "didnt", "isnt", "wasnt", "wouldnt", "cant", "couldnt", "hardly"];
const NEGATION_BN = ["না", "নয়", "নয়", "নাই", "নেই", "নি"];

const TOPICS: Record<string, string[]> = {
    safety: ["safe", "safety", "unsafe", "dangerous", "life jacket", "lifejacket", "accident", "risk", "নিরাপদ", "নিরাপত্তা", "লাইফ জ্যাকেট", "বিপজ্জনক", "ঝুঁকি", "দুর্ঘটনা"],
    price: ["price", "expensive", "cheap", "cost", "money", "worth", "value", "overpriced", "refund", "দাম", "টাকা", "খরচ", "ব্যয়"],
    guide: ["guide", "instructor", "staff", "captain", "crew", "host", "গাইড", "স্টাফ", "প্রশিক্ষক", "কর্মী"],
    timing: ["pickup", "pick up", "late", "delay", "delayed", "on time", "punctual", "wait", "waiting", "পিকআপ", "দেরি", "সময়", "অপেক্ষা"],
    cleanliness: ["clean", "dirty", "hygiene", "পরিষ্কার", "নোংরা"],
    food: ["food", "lunch", "dinner", "breakfast", "snack", "খাবার", "নাস্তা"],
    equipment: ["boat", "equipment", "jet ski", "jetski", "board", "gear", "kayak", "নৌকা", "বোট", "সরঞ্জাম"],
    experience: ["experience", "view", "sunset", "beach", "sea", "fun", "অভিজ্ঞতা", "সমুদ্র", "সৈকত", "সূর্যাস্ত"],
};

// ---------- helpers ----------

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const toAsciiDigits = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i" };

/** Latin tokens: lowercase, leetspeak decoded, letters repeated 3+ times collapsed ("fuuuck" → "fuck"). */
const latinTokens = (text: string) =>
    text
        .toLowerCase()
        .split(/\s+/)
        // punctuation around a word is not leetspeak ("scam!" stays "scam")
        .map((word) => word.replace(/^[^a-z0-9@$]+|[^a-z0-9]+$/g, ""))
        .map((word) => (/[a-z]/.test(word) ? word.replace(/[0-9@$!]/g, (c) => LEET[c] ?? c) : word))
        .join(" ")
        .replace(/[^a-z\s']/g, " ")
        .replace(/'/g, "")
        .replace(/([a-z])\1{2,}/g, "$1")
        .split(/\s+/)
        .filter(Boolean);

const bnTokens = (text: string) =>
    text
        .split(/[\s,.;:!?।"'()[\]{}\-–—/\\|]+/)
        .map((t) => t.replace(/[^\u0980-\u09FF]/g, ""))
        .filter(Boolean);

const countIn = (tokens: string[], list: string[]) => tokens.filter((t) => list.includes(t)).length;
const countPrefix = (tokens: string[], list: string[]) => tokens.filter((t) => list.some((w) => t.startsWith(w))).length;
const phraseHits = (text: string, list: string[]) => list.filter((p) => text.includes(p)).length;
const unique = <T>(values: T[]) => [...new Set(values)];

const URL_RE = /(https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(com|net|org|xyz|info|biz|io|shop|online|site|bd|link)\b(\/\S*)?/i;
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const PHONE_RE = /(\+?88)?[\s-]?01[3-9](?:[\s-]?\d){8}\b/;
const LONG_NUMBER_RE = /\d[\d\s-]{9,}\d/;

/** Hides contact details (used before sending a review to an LLM). */
export const maskContactInfo = (text: string) =>
    toAsciiDigits(text).replace(EMAIL_RE, "[email]").replace(new RegExp(PHONE_RE.source, "g"), "[phone]").replace(new RegExp(URL_RE.source, "gi"), "[link]");

export const detectLanguage = (text: string): TLanguage => {
    const bn = (text.match(/[\u0980-\u09FF]/g) ?? []).length;
    const en = (text.match(/[A-Za-z]/g) ?? []).length;
    if (bn === 0 && en === 0) return "en";
    if (bn > 0 && en > 0 && Math.min(bn, en) / (bn + en) >= 0.15) return "mixed";
    return bn >= en ? "bn" : "en";
};

/** Simple lexicon sentiment with negation ("not good", "ভালো না"). */
export const scoreSentiment = (comment: string) => {
    const latin = latinTokens(comment);
    let pos = 0;
    let neg = 0;
    latin.forEach((t, i) => {
        const negated = latin.slice(Math.max(0, i - 2), i).some((p) => NEGATION_EN.includes(p));
        if (POSITIVE_EN.includes(t)) {
            if (negated) neg++;
            else pos++;
        } else if (NEGATIVE_EN.includes(t) && t !== "never") {
            if (negated) pos++;
            else neg++;
        }
    });
    if (/\bnever again\b/i.test(comment)) neg += 2;
    const bn = bnTokens(comment);
    bn.forEach((t, i) => {
        const negated = NEGATION_BN.includes(bn[i + 1] ?? "");
        if (POSITIVE_BN.some((w) => t.startsWith(w))) {
            if (negated) neg++;
            else pos++;
        }
        else if (NEGATIVE_BN.some((w) => t.startsWith(w))) neg++;
    });
    const sentiment: TSentiment = pos > neg ? "positive" : neg > pos ? "negative" : "neutral";
    return { pos, neg, sentiment };
};

export const detectTopics = (comment: string) => {
    const lower = comment.toLowerCase();
    const tokens = new Set(latinTokens(comment));
    return Object.entries(TOPICS)
        .filter(([, words]) => words.some((w) => (/^[a-z]+$/.test(w) ? tokens.has(w) : lower.includes(w))))
        .map(([topic]) => topic);
};

// ---------- main ----------

export const analyzeReview = ({ rating, comment }: IModerationInput): IModerationResult => {
    const text = (comment ?? "").trim();
    const reasons: string[] = [];
    const reasonsBn: string[] = [];
    const flags: string[] = [];
    const add = (flag: string, en: string, bn: string) => {
        if (!flags.includes(flag)) flags.push(flag);
        reasons.push(en);
        reasonsBn.push(bn);
    };

    if (!text) {
        return {
            suggestion: "APPROVE",
            reasons: ["Rating only, no text to check"],
            reasons_bn: ["শুধু রেটিং, যাচাই করার মতো লেখা নেই"],
            flags: [],
            sentiment: rating >= 4 ? "positive" : rating <= 2 ? "negative" : "neutral",
            toxicity: 0,
            spam: false,
            language: "en",
            topics: [],
            summary: `${rating}★ rating without a comment.`,
        };
    }

    const ascii = toAsciiDigits(text);
    const lower = ascii.toLowerCase();
    const latin = latinTokens(ascii);
    const latinJoined = ` ${latin.join(" ")} `;
    const bn = bnTokens(text);

    // toxicity
    const profanity = countIn(latin, PROFANITY_EN) + countPrefix(bn, PROFANITY_BN_PREFIX) + countIn(bn, PROFANITY_BN_EXACT);
    const insults = countIn(latin, INSULT_EN) + phraseHits(latinJoined, INSULT_PHRASES_EN) + countPrefix(bn, INSULT_BN_PREFIX);
    const accusations = countIn(latin, ACCUSATION_EN) + countPrefix(bn, ACCUSATION_BN_PREFIX);

    const letters = ascii.replace(/[^A-Za-z]/g, "");
    const upper = letters.replace(/[^A-Z]/g, "").length;
    const shouting = letters.length >= 12 && upper / letters.length > 0.7;

    if (profanity > 0) add("PROFANITY", "Contains profanity / abusive language", "গালিগালাজ বা অশ্লীল শব্দ আছে");
    if (insults > 0) add("TOXIC", "Contains insulting or hostile words", "অপমানজনক বা আক্রমণাত্মক শব্দ আছে");
    if (accusations > 0) add("ACCUSATION", "Accuses the organiser (scam / fraud / cheat): check if it is a genuine complaint", "আয়োজকের বিরুদ্ধে প্রতারণার অভিযোগ: সত্যিকারের অভিযোগ কি না দেখুন");
    if (shouting) add("SHOUTING", "Written mostly in capital letters", "প্রায় পুরোটা বড় হাতের অক্ষরে লেখা");

    const toxicity = Math.min(1, Math.round((profanity * 0.6 + insults * 0.3 + accusations * 0.15 + (shouting ? 0.1 : 0)) * 100) / 100);

    // spam
    const hasLink = URL_RE.test(lower);
    const hasEmail = EMAIL_RE.test(lower);
    const hasPhone = PHONE_RE.test(ascii) || LONG_NUMBER_RE.test(ascii.replace(/\b20\d{2}\b/g, ""));
    const promo = phraseHits(latinJoined, PROMO_EN.map((p) => ` ${p} `)) + phraseHits(text, PROMO_BN);
    const words = latin.length + bn.length;
    const counts = new Map<string, number>();
    [...latin, ...bn].forEach((w) => counts.set(w, (counts.get(w) ?? 0) + 1));
    const maxRepeat = Math.max(0, ...counts.values());
    const repeated = /(.)\1{7,}/u.test(text) || (words >= 6 && maxRepeat >= 4 && maxRepeat / words >= 0.4);

    if (hasLink) add("LINK", "Contains a link / website", "লিংক বা ওয়েবসাইট আছে");
    if (hasPhone || hasEmail) add("CONTACT_INFO", "Shares a phone number or email address", "ফোন নম্বর বা ইমেইল দেওয়া আছে");
    if (promo > 0) add("PROMOTION", "Looks like advertising / promotion", "বিজ্ঞাপন বা প্রচারের মতো দেখাচ্ছে");
    if (repeated) add("REPEATED", "Repeated characters or words (spam pattern)", "একই অক্ষর বা শব্দ বারবার (স্প্যামের ধরন)");

    const spam = ((hasLink || hasPhone || hasEmail) && (promo > 0 || words <= 12)) || promo >= 2 || (repeated && words <= 15) || (hasLink && hasPhone);

    // sentiment and rating mismatch
    const { pos, neg, sentiment: textSentiment } = scoreSentiment(ascii);
    let sentiment = textSentiment;
    if (profanity + insults > 0 && sentiment !== "negative" && pos <= neg + profanity + insults) sentiment = "negative";
    const mismatch = (rating >= 4 && sentiment === "negative" && neg >= 2) || (rating <= 2 && sentiment === "positive" && pos >= 2 && neg === 0);
    if (mismatch) {
        add(
            "RATING_MISMATCH",
            `The ${rating}★ rating does not match the ${sentiment} text`,
            `${rating}★ রেটিং আর লেখার ভাব (${sentiment === "positive" ? "ইতিবাচক" : "নেতিবাচক"}) মিলছে না`,
        );
    }
    if (words <= 2 && text.length < 6 && !/[\u0980-\u09FF]/.test(text) && !/^[a-z]+$/i.test(text)) {
        add("LOW_QUALITY", "Very short text without words", "খুব ছোট, অর্থপূর্ণ লেখা নেই");
    }

    // decision
    let suggestion: TSuggestion = "APPROVE";
    if (profanity > 0 || toxicity >= 0.6 || spam) suggestion = "REJECT";
    else if (flags.length > 0) suggestion = "REVIEW";

    if (suggestion === "APPROVE") {
        reasons.push(sentiment === "negative" ? "Negative but civil feedback: fine to publish" : "No problems found");
        reasonsBn.push(sentiment === "negative" ? "নেতিবাচক কিন্তু ভদ্র মতামত: প্রকাশ করা যায়" : "কোনো সমস্যা পাওয়া যায়নি");
    }
    if (spam && !flags.includes("SPAM")) flags.unshift("SPAM");

    const language = detectLanguage(text);
    const topics = detectTopics(text);
    const label = spam ? "Spam" : profanity > 0 ? "Abusive" : toxicity >= 0.3 ? "Toxic" : sentiment[0]!.toUpperCase() + sentiment.slice(1);
    const summary = `${label} ${rating}★ review${topics.length ? ` about ${topics.slice(0, 3).join(", ")}` : ""} → ${
        suggestion === "APPROVE" ? "approve" : suggestion === "REJECT" ? `reject (${reasons[0]!.toLowerCase()})` : "needs a human look"
    }.`;

    return { suggestion, reasons: unique(reasons), reasons_bn: unique(reasonsBn), flags, sentiment, toxicity, spam, language, topics, summary };
};
