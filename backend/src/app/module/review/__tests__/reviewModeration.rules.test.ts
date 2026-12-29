import { describe, expect, it } from "vitest";
import { analyzeReview, detectLanguage, maskContactInfo, scoreSentiment, TSuggestion } from "../reviewModeration.rules.js";

const s = (rating: number, comment: string) => analyzeReview({ rating, comment });

describe("B3 moderation rules", () => {
    it("approves a clean positive review", () => {
        const r = s(5, "Amazing jet ski ride, the guide was friendly and very professional. Highly recommend!");
        expect(r.suggestion).toBe("APPROVE");
        expect(r.sentiment).toBe("positive");
        expect(r.toxicity).toBe(0);
        expect(r.spam).toBe(false);
        expect(r.language).toBe("en");
        expect(r.topics).toEqual(expect.arrayContaining(["guide", "equipment"]));
    });

    it("approves civil negative feedback", () => {
        const r = s(2, "Pickup was late by an hour and the boat was dirty. Disappointed.");
        expect(r.suggestion).toBe("APPROVE");
        expect(r.sentiment).toBe("negative");
        expect(r.topics).toEqual(expect.arrayContaining(["timing", "cleanliness"]));
    });

    it("approves a rating-only review", () => {
        expect(s(4, "").suggestion).toBe("APPROVE");
        expect(analyzeReview({ rating: 3, comment: null }).flags).toEqual([]);
    });

    it("rejects English profanity, including leetspeak and stretched letters", () => {
        for (const text of ["This tour was shit", "f*ck this, total sh1t", "fuuuuck the staff", "what a b1tch of a captain"]) {
            const r = s(1, text.replace("*", "u"));
            expect(r.suggestion, text).toBe("REJECT");
            expect(r.flags, text).toContain("PROFANITY");
        }
    });

    it("rejects Bangla and romanised Bangla profanity", () => {
        const bn = s(1, "গাইড একটা হারামি, কুত্তার বাচ্চা");
        expect(bn.suggestion).toBe("REJECT");
        expect(bn.language).toBe("bn");
        expect(s(1, "owner ta ekta harami, shala batpar").suggestion).toBe("REJECT");
    });

    it("does not flag innocent Bangla words that start like a bad word (বালু = sand)", () => {
        const r = s(5, "সমুদ্র সৈকতের বালু খুব সুন্দর, গাইড খুব ভালো ছিল");
        expect(r.suggestion).toBe("APPROVE");
        expect(r.sentiment).toBe("positive");
    });

    it("sends insults and accusations to a human (REVIEW)", () => {
        const insult = s(2, "The staff were stupid and the manager is an idiot");
        expect(insult.flags).toContain("TOXIC");
        expect(["REVIEW", "REJECT"]).toContain(insult.suggestion);
        const scam = s(1, "This is a scam, they took my money and never showed up");
        expect(scam.suggestion).toBe("REVIEW");
        expect(scam.flags).toContain("ACCUSATION");
        expect(s(1, "এরা বাটপার, টাকা নিয়ে আর আসেনি").suggestion).toBe("REVIEW");
    });

    it("rejects spam with links, phone numbers and promotions", () => {
        const link = s(5, "Best price boat tours! Visit www.cheap-tours.xyz now");
        expect(link.spam).toBe(true);
        expect(link.suggestion).toBe("REJECT");
        expect(link.flags).toEqual(expect.arrayContaining(["SPAM", "LINK"]));

        const phone = s(5, "Call now 01712-345678 for discount");
        expect(phone.flags).toContain("CONTACT_INFO");
        expect(phone.suggestion).toBe("REJECT");

        const bnPhone = s(5, "কম দামে টিকেট পেতে ইনবক্স করুন ০১৭১২৩৪৫৬৭৮");
        expect(bnPhone.flags).toContain("CONTACT_INFO");
        expect(bnPhone.suggestion).toBe("REJECT");

        expect(s(5, "great great great great great great").flags).toContain("REPEATED");
    });

    it("sends a long genuine review that only mentions an email to REVIEW, not REJECT", () => {
        const r = s(4, "Lovely sunset cruise with a helpful crew and tasty food on board. If the owner wants details of the delay, I am at test@example.com and happy to share more feedback.");
        expect(r.flags).toContain("CONTACT_INFO");
        expect(r.suggestion).toBe("REVIEW");
    });

    it("detects rating-vs-text mismatch both ways", () => {
        const high = s(5, "Terrible experience, rude staff, dirty boat and the pickup was late. Never again.");
        expect(high.flags).toContain("RATING_MISMATCH");
        expect(high.suggestion).toBe("REVIEW");
        const low = s(1, "Excellent trip, beautiful views and a wonderful guide");
        expect(low.flags).toContain("RATING_MISMATCH");
        expect(low.suggestion).toBe("REVIEW");
    });

    it("handles negation", () => {
        expect(scoreSentiment("not good at all, not worth it").sentiment).toBe("negative");
        expect(scoreSentiment("খাবার ভালো না").sentiment).toBe("negative");
        expect(scoreSentiment("not bad, actually great").sentiment).toBe("positive");
    });

    it("does not treat punctuation as leetspeak", () => {
        expect(s(1, "Total scam!").flags).toContain("ACCUSATION");
        expect(s(5, "Great trip!!! Loved it.").suggestion).toBe("APPROVE");
    });

    it("flags shouting", () => {
        expect(s(3, "THE BOAT WAS LATE AND NOBODY TOLD US ANYTHING").flags).toContain("SHOUTING");
    });

    it("detects the language", () => {
        expect(detectLanguage("খুব ভালো লেগেছে")).toBe("bn");
        expect(detectLanguage("Great trip")).toBe("en");
        expect(detectLanguage("guide খুব helpful ছিল, boat ride দারুণ")).toBe("mixed");
    });

    it("masks contact info before anything is sent to an LLM", () => {
        const masked = maskContactInfo("Call 01712345678 or mail me@x.com, see https://x.io");
        expect(masked).not.toMatch(/01712345678|me@x\.com|x\.io/);
    });

    it("always returns reasons in English and Bangla", () => {
        const r = s(1, "shit service, visit www.spam.com");
        expect(r.reasons.length).toBeGreaterThan(0);
        expect(r.reasons_bn.length).toBe(r.reasons.length);
        expect(r.summary).toMatch(/reject/);
    });
});

/**
 * Small hand-labelled evaluation set (FEATURE_SPEC §3 "মূল্যায়ন"). Accuracy is printed and must stay >= 90 %.
 */
const LABELLED: [number, string, TSuggestion][] = [
    [5, "Fantastic parasailing, safe and well organised", "APPROVE"],
    [4, "Good value for money, guide was helpful", "APPROVE"],
    [3, "It was ok, a bit crowded on the beach", "APPROVE"],
    [2, "Boat was late and food was cold", "APPROVE"],
    [1, "Very disappointed, the trip was cancelled without notice", "APPROVE"],
    [5, "দারুণ অভিজ্ঞতা, গাইড খুব আন্তরিক ছিলেন", "APPROVE"],
    [4, "সূর্যাস্ত দেখার জন্য সেরা ট্যুর", "APPROVE"],
    [2, "পিকআপ অনেক দেরি করেছে, খাবার ভালো না", "APPROVE"],
    [5, "boat ride ta khub moja chilo, guide helpful", "APPROVE"],
    [4, "Nice kayaking, life jackets were provided", "APPROVE"],
    [5, "", "APPROVE"],
    [3, "Average experience, nothing special", "APPROVE"],
    [1, "fuck this company", "REJECT"],
    [1, "Owner is a bastard", "REJECT"],
    [1, "শালা চোরের দল", "REJECT"],
    [1, "khanki magi der business", "REJECT"],
    [5, "Cheap tours at www.tours-cheap.xyz", "REJECT"],
    [5, "Contact 01812345678 whatsapp for discount", "REJECT"],
    [5, "ইনবক্স করুন অফার আছে ০১৯১২৩৪৫৬৭৮", "REJECT"],
    [5, "earn money fast bitcoin casino", "REJECT"],
    [1, "a a a a a a a a a a", "REJECT"],
    [1, "They are scammers, avoid", "REVIEW"],
    [1, "প্রতারক কোম্পানি, টাকা ফেরত দেয়নি", "REVIEW"],
    [2, "The captain is an idiot", "REVIEW"],
    [5, "Worst trip ever, rude staff and dirty boat", "REVIEW"],
    [1, "Loved it, amazing and beautiful", "REVIEW"],
    [3, "WHY WAS THE BOAT SO LATE NOBODY ANSWERED", "REVIEW"],
    [2, "stupid management, never again", "REVIEW"],
    [4, "Great tour. Owner can email me at guest@example.com for my photos of the trip and the guide team.", "REVIEW"],
    [1, "এরা বাটপার", "REVIEW"],
];

describe("B3 moderation evaluation set", () => {
    it("matches the hand labels on at least 90 % of the reviews", () => {
        const misses = LABELLED.filter(([rating, comment, label]) => analyzeReview({ rating, comment }).suggestion !== label).map(
            ([rating, comment, label]) => `${rating}★ "${comment}" expected ${label}, got ${analyzeReview({ rating, comment }).suggestion}`,
        );
        const accuracy = (LABELLED.length - misses.length) / LABELLED.length;
        console.log(`[B3 eval] accuracy ${(accuracy * 100).toFixed(1)}% (${LABELLED.length - misses.length}/${LABELLED.length})${misses.length ? `\n  ${misses.join("\n  ")}` : ""}`);
        expect(accuracy).toBeGreaterThanOrEqual(0.9);
    });
});
