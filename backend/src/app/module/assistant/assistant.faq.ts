/**
 * B6 knowledge base for the customer assistant (the "R" in RAG). Small, hand-written docs in Bangla and
 * English that mirror the public FAQ / refund-policy pages and the A2/A3/A6 rules. Retrieval is a simple
 * keyword score (no embeddings): every keyword found in the normalised question adds its weight.
 */
import { normalizeText } from "./assistant.nlp.js";

export interface IFaqDoc {
    id: string;
    topic: "booking" | "payment" | "refund" | "ticket" | "account" | "owner" | "contact" | "safety" | "review";
    /** Lower-case keywords (English, Bangla, Banglish). Multi-word keywords count double. */
    keywords: string[];
    title_en: string;
    title_bn: string;
    answer_en: string;
    answer_bn: string;
    link?: { href: string; label_en: string; label_bn: string };
}

export const FAQ_DOCS: readonly IFaqDoc[] = Object.freeze([
    {
        id: "how-to-book",
        topic: "booking",
        keywords: ["how to book", "how do i book", "booking process", "book", "reserve", "বুক", "বুকিং করব", "কীভাবে বুক", "কিভাবে বুক", "kivabe book", "booking korbo"],
        title_en: "How do I book an experience?",
        title_bn: "কীভাবে বুক করব?",
        answer_en:
            "Open the event, pick a date & time slot, choose the number of guests and continue to payment. Your booking then appears in your customer dashboard. I can't book for you, but I can show you open slots.",
        answer_bn:
            "ইভেন্ট খুলে একটি তারিখ ও সময়ের স্লট বাছুন, অতিথির সংখ্যা দিন, তারপর পেমেন্টে যান। বুকিংটি আপনার কাস্টমার ড্যাশবোর্ডে দেখা যাবে। আমি নিজে বুক করতে পারি না, তবে ফাঁকা স্লট দেখাতে পারি।",
        link: { href: "/event", label_en: "Browse events", label_bn: "ইভেন্ট দেখুন" },
    },
    {
        id: "account",
        topic: "account",
        keywords: ["account", "register", "sign up", "signup", "login", "log in", "verify email", "অ্যাকাউন্ট", "রেজিস্টার", "লগইন", "নিবন্ধন", "account khulbo"],
        title_en: "Do I need an account to book?",
        title_bn: "বুক করতে কি অ্যাকাউন্ট লাগবে?",
        answer_en: "Yes. Register and verify your e-mail before booking, so the booking, payment and e-ticket are linked to you.",
        answer_bn: "হ্যাঁ। বুক করার আগে রেজিস্টার করে ইমেইল যাচাই করতে হবে, যাতে বুকিং, পেমেন্ট আর ই-টিকিট আপনার নামে থাকে।",
        link: { href: "/register", label_en: "Create an account", label_bn: "অ্যাকাউন্ট খুলুন" },
    },
    {
        id: "payment-methods",
        topic: "payment",
        keywords: ["pay", "payment", "bkash", "nagad", "rocket", "card", "stripe", "trxid", "transaction id", "পেমেন্ট", "বিকাশ", "নগদ", "রকেট", "কার্ড", "টাকা দেব", "কীভাবে টাকা", "payment korbo", "bkash e"],
        title_en: "How do I pay?",
        title_bn: "কীভাবে পেমেন্ট করব?",
        answer_en:
            "At checkout you can pay with bKash / Nagad / Rocket (scan the QR or send money, then enter the TrxID) or by card where enabled. Seats are held for a short time while you pay; the organiser verifies mobile-banking payments and then your booking is confirmed.",
        answer_bn:
            "চেকআউটে বিকাশ / নগদ / রকেট (QR স্ক্যান বা সেন্ড মানি করে TrxID দিন) অথবা চালু থাকলে কার্ডে পেমেন্ট করা যায়। পেমেন্টের সময় সিট কিছুক্ষণ ধরে রাখা হয়; মোবাইল ব্যাংকিং পেমেন্ট আয়োজক যাচাই করলে বুকিং কনফার্ম হয়।",
    },
    {
        id: "payment-failed",
        topic: "payment",
        keywords: ["payment failed", "failed", "deducted", "charged twice", "not confirmed", "pending payment", "টাকা কেটেছে", "পেমেন্ট হয়নি", "কনফার্ম হয়নি", "payment hoy nai", "taka kete"],
        title_en: "My payment failed or the booking is not confirmed",
        title_bn: "পেমেন্ট ব্যর্থ বা বুকিং কনফার্ম হয়নি",
        answer_en:
            "If a card payment fails you are not charged and can retry from your booking. For bKash/Nagad/Rocket the booking shows \"payment submitted\" until the organiser checks your TrxID. If money was deducted but nothing changed after a few hours, contact us with the TrxID.",
        answer_bn:
            "কার্ড পেমেন্ট ব্যর্থ হলে টাকা কাটা হয় না, বুকিং থেকে আবার চেষ্টা করুন। বিকাশ/নগদ/রকেটে আয়োজক TrxID যাচাই না করা পর্যন্ত বুকিং \"পেমেন্ট জমা হয়েছে\" দেখাবে। টাকা কেটে গেলেও কয়েক ঘণ্টায় কিছু না বদলালে TrxID সহ আমাদের জানান।",
        link: { href: "/contact", label_en: "Contact us", label_bn: "যোগাযোগ করুন" },
    },
    {
        id: "how-to-cancel",
        topic: "refund",
        keywords: ["how to cancel", "how do i cancel", "cancel booking", "cancel", "বাতিল", "ক্যানসেল", "কীভাবে বাতিল", "kivabe cancel", "batil"],
        title_en: "How do I cancel a booking?",
        title_bn: "কীভাবে বুকিং বাতিল করব?",
        answer_en:
            "Open the booking in your customer dashboard and press \"Cancel booking\". The refund follows the event's cancellation policy (shown before you confirm). I can't cancel for you.",
        answer_bn:
            "কাস্টমার ড্যাশবোর্ডে বুকিংটি খুলে \"বাতিল করুন\" চাপুন। রিফান্ড ইভেন্টের বাতিল-নীতি অনুযায়ী হবে (কনফার্মের আগে দেখানো হয়)। আমি নিজে বাতিল করতে পারি না।",
        link: { href: "/customer-dashboard/booking", label_en: "My bookings", label_bn: "আমার বুকিং" },
    },
    {
        id: "refund-time",
        topic: "refund",
        keywords: ["refund time", "how long refund", "when refund", "refund status", "refund kobe", "কবে ফেরত", "কতদিনে", "রিফান্ড কবে", "টাকা কবে"],
        title_en: "When will I get my refund?",
        title_bn: "রিফান্ড কবে পাব?",
        answer_en:
            "Card refunds go back automatically. Mobile-banking refunds are sent manually by the organiser to the number you paid from; the booking shows \"refund pending\" until it is marked as sent, with the transaction id.",
        answer_bn:
            "কার্ডের রিফান্ড আপনাআপনি ফেরত যায়। মোবাইল ব্যাংকিংয়ের রিফান্ড আয়োজক যে নম্বর থেকে টাকা এসেছে সেখানে পাঠান; পাঠানো না হওয়া পর্যন্ত বুকিংয়ে \"রিফান্ড বাকি\" দেখাবে, পরে ট্রানজেকশন আইডি সহ।",
    },
    {
        id: "weather-cancel",
        topic: "safety",
        keywords: ["bad weather", "weather cancel", "cancelled by organiser", "organiser cancelled", "rough sea", "storm", "আবহাওয়া খারাপ", "ঝড়", "আয়োজক বাতিল", "উত্তাল"],
        title_en: "What if the event is cancelled because of the weather?",
        title_bn: "আবহাওয়ার কারণে ইভেন্ট বাতিল হলে?",
        answer_en:
            "If the organiser (or Eventora) cancels a slot — for example because the sea is unsafe — every booking gets a 100% refund and you are notified.",
        answer_bn: "আয়োজক (বা Eventora) কোনো স্লট বাতিল করলে — যেমন সমুদ্র অনিরাপদ হলে — সব বুকিংয়ে ১০০% টাকা ফেরত দেওয়া হয় এবং আপনাকে জানানো হয়।",
        link: { href: "/refund-policy", label_en: "Refund policy", label_bn: "রিফান্ড নীতি" },
    },
    {
        id: "e-ticket",
        topic: "ticket",
        keywords: ["ticket", "e-ticket", "eticket", "qr", "qr code", "check in", "check-in", "entry", "টিকিট", "কিউআর", "চেক ইন", "ঢোকার", "ticket kothay"],
        title_en: "Where is my e-ticket?",
        title_bn: "আমার ই-টিকিট কোথায়?",
        answer_en:
            "Once a booking is confirmed and paid, a QR e-ticket appears on the booking page in your dashboard. Show it at the meeting point; check-in opens 3 hours before the start. After you open it once, it also works offline if you installed the app.",
        answer_bn:
            "বুকিং কনফার্ম ও পেমেন্ট হলে ড্যাশবোর্ডে বুকিং পেজে QR ই-টিকিট পাবেন। মিটিং পয়েন্টে এটা দেখান; শুরুর ৩ ঘণ্টা আগে চেক-ইন খোলে। একবার খুললে অ্যাপ ইনস্টল থাকলে অফলাইনেও দেখা যায়।",
        link: { href: "/customer-dashboard/booking", label_en: "My bookings", label_bn: "আমার বুকিং" },
    },
    {
        id: "become-owner",
        topic: "owner",
        keywords: ["owner", "list my event", "become owner", "host", "organiser", "organizer", "partner", "business", "ওনার", "আয়োজক হতে", "ইভেন্ট দিতে", "ব্যবসা", "owner hote"],
        title_en: "How do I list my events on Eventora?",
        title_bn: "Eventora-এ কীভাবে ইভেন্ট দেব?",
        answer_en:
            "Send a request through the contact page with your business details. After our team verifies it, we create your owner account and send the login details. New events are reviewed by an admin before they go live.",
        answer_bn:
            "যোগাযোগ পেজ থেকে ব্যবসার তথ্যসহ অনুরোধ পাঠান। আমাদের টিম যাচাই করলে ওনার অ্যাকাউন্ট খুলে লগইন তথ্য পাঠানো হবে। নতুন ইভেন্ট অ্যাডমিন দেখে অনুমোদন দিলে চালু হয়।",
        link: { href: "/contact", label_en: "Contact us", label_bn: "যোগাযোগ করুন" },
    },
    {
        id: "contact",
        topic: "contact",
        keywords: ["contact", "support", "help", "phone number", "email", "complain", "complaint", "যোগাযোগ", "সাপোর্ট", "অভিযোগ", "সাহায্য", "jogajog"],
        title_en: "How can I contact Eventora?",
        title_bn: "কীভাবে যোগাযোগ করব?",
        answer_en: "Use the contact page — our team usually replies within a day.",
        answer_bn: "যোগাযোগ পেজ ব্যবহার করুন — আমাদের টিম সাধারণত এক দিনের মধ্যে উত্তর দেয়।",
        link: { href: "/contact", label_en: "Contact us", label_bn: "যোগাযোগ করুন" },
    },
    {
        id: "reviews",
        topic: "review",
        keywords: ["review", "rating", "feedback", "রিভিউ", "রেটিং", "মতামত"],
        title_en: "Can I leave a review?",
        title_bn: "রিভিউ দেওয়া যায়?",
        answer_en: "Yes — after your activity is completed you can rate and review it from your booking.",
        answer_bn: "হ্যাঁ — অ্যাক্টিভিটি শেষ হলে বুকিং থেকে রেটিং ও রিভিউ দিতে পারবেন।",
    },
]);

export interface IFaqHit {
    doc: IFaqDoc;
    score: number;
}

const normalizedKeywords = FAQ_DOCS.map((doc) => ({ doc, keywords: doc.keywords.map((k) => normalizeText(k)) }));

const hasWord = (text: string, keyword: string) => {
    // ASCII keywords must match on word boundaries ("pay" ≠ "paypal" is fine, but "car" ≠ "card")
    if (/^[a-z0-9 '-]+$/.test(keyword)) return new RegExp(`(^|[^a-z0-9])${keyword.replace(/[-]/g, "\\-")}([^a-z0-9]|$)`).test(text);
    return text.includes(keyword);
};

/** Keyword-scored retrieval: top `k` docs with a score > 0, best first. */
export const searchFaq = (question: string, k = 3): IFaqHit[] => {
    const text = normalizeText(question);
    if (!text) return [];
    const hits: IFaqHit[] = [];
    for (const { doc, keywords } of normalizedKeywords) {
        let score = 0;
        for (const keyword of keywords) if (hasWord(text, keyword)) score += keyword.includes(" ") ? 2 : 1;
        if (score > 0) hits.push({ doc, score });
    }
    return hits.sort((a, b) => b.score - a.score).slice(0, k);
};
