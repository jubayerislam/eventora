/**
 * B6 — answer templates for the rule-based path (and the fallback of the LLM path). Every number, name and
 * date comes from a tool result; the templates only arrange the words, in Bangla or English.
 */
import type { IParsedMessage, TLang } from "./assistant.nlp.js";
import type { IFaqDoc } from "./assistant.faq.js";

export interface IAssistantLink {
    label: string;
    href: string;
}

export interface IRendered {
    text: string;
    links: IAssistantLink[];
}

/* -------------------------------- Formatting -------------------------------- */

const enNum = (n: number) => n.toLocaleString("en-US");
const bnNum = (n: number) => n.toLocaleString("bn-BD");
export const money = (lang: TLang, n: number) => (n === 0 ? (lang === "bn" ? "ফ্রি" : "Free") : `৳${lang === "bn" ? bnNum(n) : enNum(n)}`);

const fmt = {
    en: new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }),
    bn: new Intl.DateTimeFormat("bn-BD", { timeZone: "Asia/Dhaka", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true }),
};
const dayFmt = {
    en: new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }),
    bn: new Intl.DateTimeFormat("bn-BD", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }),
};
export const when = (lang: TLang, d: Date | string) => fmt[lang].format(new Date(d));
const day = (lang: TLang, ymd: string) => dayFmt[lang].format(new Date(`${ymd}T00:00:00Z`));

const rangeLabel = (lang: TLang, range: { from: string; to: string } | null | undefined) => {
    if (!range) return "";
    return range.from === range.to ? day(lang, range.from) : `${day(lang, range.from)} – ${day(lang, range.to)}`;
};

const t = (lang: TLang, en: string, bn: string) => (lang === "bn" ? bn : en);

/* ------------------------------ Tool result types --------------------------- */

interface ISlotOut {
    id: string;
    start_at: string | Date;
    end_at?: string | Date;
    remaining_seats: number;
    book_url: string;
}
interface IEventOut {
    id: string;
    title: string;
    location: string | null;
    price: number;
    rating?: number;
    url: string;
    next_slots: ISlotOut[];
}
export interface ISearchResult {
    total: number;
    events: IEventOut[];
}
export interface ISlotsResult {
    event: { id: string; title: string; location: string | null; price: number; url: string } | null;
    other_matches?: string[];
    slots: (ISlotOut & { capacity: number })[];
}
export interface IPolicyResult {
    event: { id: string; title: string; url: string } | null;
    policy: "FLEXIBLE" | "MODERATE" | "STRICT";
    tiers: { early_percent: number; middle_percent: number; late_percent: number };
    tier_hours: { early: number; middle: number };
    platform_default: string;
}
export interface IWeatherResult {
    range: { from: string; to: string };
    /** Event name / activity asked about (null = all water activities) */
    subject: string | null;
    signal_level: number;
    signal_in_force: boolean;
    signal_note: string | null;
    assessed_slots: number;
    counts: { SAFE: number; CAUTION: number; UNSAFE: number };
    worst_level: "SAFE" | "CAUTION" | "UNSAFE" | null;
    risky: { event_title: string; event_url: string; start_at: string | Date; level: "SAFE" | "CAUTION" | "UNSAFE"; location: string; reasons: string[]; reasons_bn: string[]; stale: boolean }[];
}
export interface IMyBookingsResult {
    requires_login: boolean;
    not_customer?: boolean;
    upcoming?: boolean;
    bookings: {
        id: string;
        event_title: string;
        location: string | null;
        start_at: string | Date;
        seats: number;
        total_amount: number;
        status: string;
        payment_status: string;
        refund_status: string | null;
        slot_cancelled: boolean;
        has_ticket: boolean;
        url: string;
        ticket_url: string | null;
    }[];
}
export interface IFaqResult {
    results: { id: string; score: number; title_en: string; title_bn: string; answer_en: string; answer_bn: string; link: IFaqDoc["link"] | null }[];
}

/* -------------------------------- Templates --------------------------------- */

const seatsText = (lang: TLang, n: number) => t(lang, `${enNum(n)} seat${n === 1 ? "" : "s"} left`, `${bnNum(n)}টি সিট ফাঁকা`);

export const renderSearch = (lang: TLang, r: ISearchResult, parsed: IParsedMessage, relaxedDate = false): IRendered => {
    const e = parsed.entities;
    const links: IAssistantLink[] = [];
    if (r.events.length === 0) {
        const what = e.activity ? ` "${e.activity}"` : "";
        return {
            text: t(
                lang,
                `I couldn't find an open${what} event matching that. Try another date, a higher budget or fewer guests — or browse all events.`,
                `এমন কোনো ফাঁকা${what} ইভেন্ট পাইনি। অন্য তারিখ, একটু বেশি বাজেট বা কম অতিথি দিয়ে চেষ্টা করুন — অথবা সব ইভেন্ট দেখুন।`,
            ),
            links: [{ label: t(lang, "All events", "সব ইভেন্ট"), href: "/event" }],
        };
    }
    const filters: string[] = [];
    if (e.date && !relaxedDate) filters.push(rangeLabel(lang, e.date));
    if (e.maxPrice !== null) filters.push(e.maxPrice === 0 ? t(lang, "free", "ফ্রি") : t(lang, `up to ${money(lang, e.maxPrice)}/person`, `জনপ্রতি ${money(lang, e.maxPrice)}-এর মধ্যে`));
    if (e.guests) filters.push(t(lang, `${enNum(e.guests)} guests`, `${bnNum(e.guests)} জন`));
    const head = relaxedDate
        ? t(lang, `Nothing open on ${rangeLabel(lang, e.date)}, but these have seats on other days:`, `${rangeLabel(lang, e.date)} তারিখে ফাঁকা নেই, তবে অন্য দিনে এগুলোতে সিট আছে:`)
        : t(
              lang,
              `I found ${enNum(r.total)} event${r.total === 1 ? "" : "s"}${filters.length ? ` (${filters.join(", ")})` : ""}:`,
              `${bnNum(r.total)}টি ইভেন্ট পাওয়া গেছে${filters.length ? ` (${filters.join(", ")})` : ""}:`,
          );
    const lines = r.events.map((ev) => {
        const slot = ev.next_slots[0];
        const slotText = slot ? ` · ${when(lang, slot.start_at)}, ${seatsText(lang, slot.remaining_seats)}` : "";
        const place = ev.location ? ` (${ev.location})` : "";
        if (slot) links.push({ label: t(lang, `Book ${ev.title} →`, `${ev.title} বুক করুন →`), href: slot.book_url });
        else links.push({ label: ev.title, href: ev.url });
        return `• ${ev.title}${place} — ${money(lang, ev.price)}${ev.price ? t(lang, "/person", "/জন") : ""}${slotText}`;
    });
    if (r.total > r.events.length) links.push({ label: t(lang, "See all results", "সব ফলাফল দেখুন"), href: "/event" });
    return { text: [head, ...lines].join("\n"), links: links.slice(0, 6) };
};

export const renderSlots = (lang: TLang, r: ISlotsResult, parsed: IParsedMessage): IRendered => {
    if (!r.event) {
        return {
            text: t(lang, "Which event do you mean? Tell me its name (for example \"Jet Ski\" or \"Surf lesson\").", "কোন ইভেন্টের কথা বলছেন? নামটা বলুন (যেমন \"জেট স্কি\" বা \"সার্ফ লেসন\")।"),
            links: [{ label: t(lang, "All events", "সব ইভেন্ট"), href: "/event" }],
        };
    }
    const ev = r.event;
    const range = parsed.entities.date ? rangeLabel(lang, parsed.entities.date) : "";
    if (r.slots.length === 0) {
        return {
            text: t(
                lang,
                `${ev.title} has no open slot${range ? ` on ${range}` : ""}${parsed.entities.guests ? ` for ${enNum(parsed.entities.guests)} guests` : ""}. Check the event page for other dates.`,
                `${ev.title}-এ${range ? ` ${range}` : ""}${parsed.entities.guests ? ` ${bnNum(parsed.entities.guests)} জনের জন্য` : ""} কোনো ফাঁকা স্লট নেই। অন্য তারিখের জন্য ইভেন্ট পেজ দেখুন।`,
            ),
            links: [{ label: ev.title, href: ev.url }],
        };
    }
    const head = t(lang, `Open slots for ${ev.title} (${money(lang, ev.price)}/person):`, `${ev.title}-এর ফাঁকা স্লট (জনপ্রতি ${money(lang, ev.price)}):`);
    const lines = r.slots.map((s) => `• ${when(lang, s.start_at)} — ${seatsText(lang, s.remaining_seats)}`);
    const links: IAssistantLink[] = r.slots.slice(0, 3).map((s) => ({ label: t(lang, `Book ${when(lang, s.start_at)} →`, `${when(lang, s.start_at)} বুক করুন →`), href: s.book_url }));
    links.push({ label: t(lang, "Event details", "ইভেন্টের বিস্তারিত"), href: ev.url });
    return { text: [head, ...lines].join("\n"), links };
};

const POLICY_NAME: Record<IPolicyResult["policy"], { en: string; bn: string }> = {
    FLEXIBLE: { en: "Flexible", bn: "ফ্লেক্সিবল" },
    MODERATE: { en: "Moderate", bn: "মডারেট" },
    STRICT: { en: "Strict", bn: "স্ট্রিক্ট" },
};

export const renderPolicy = (lang: TLang, r: IPolicyResult): IRendered => {
    const name = POLICY_NAME[r.policy][lang];
    const { early_percent: e, middle_percent: m, late_percent: l } = r.tiers;
    const h = r.tier_hours;
    const pct = (n: number) => (lang === "bn" ? `${bnNum(n)}%` : `${n}%`);
    const head = r.event
        ? t(lang, `${r.event.title} uses the ${name} cancellation policy:`, `${r.event.title}-এর বাতিল-নীতি: ${name}`)
        : t(lang, `Refunds depend on the event's cancellation policy (default: ${name}). If you cancel:`, `রিফান্ড ইভেন্টের বাতিল-নীতির ওপর নির্ভর করে (ডিফল্ট: ${name})। আপনি বাতিল করলে:`);
    const lines = [
        t(lang, `• ${h.early}+ hours before the start → ${pct(e)} back`, `• শুরুর ${bnNum(h.early)}+ ঘণ্টা আগে → ${pct(e)} ফেরত`),
        t(lang, `• ${h.middle}–${h.early} hours before → ${pct(m)} back`, `• ${bnNum(h.middle)}–${bnNum(h.early)} ঘণ্টা আগে → ${pct(m)} ফেরত`),
        t(lang, `• Less than ${h.middle} hours before → ${pct(l)} back`, `• ${bnNum(h.middle)} ঘণ্টার কম আগে → ${pct(l)} ফেরত`),
        t(lang, "If the organiser cancels (for example because of the weather) you always get 100% back.", "আয়োজক বাতিল করলে (যেমন আবহাওয়ার কারণে) সবসময় ১০০% ফেরত পাবেন।"),
    ];
    const links: IAssistantLink[] = [{ label: t(lang, "Refund policy", "রিফান্ড নীতি"), href: "/refund-policy" }];
    if (r.event) links.unshift({ label: r.event.title, href: r.event.url });
    return { text: [head, ...lines].join("\n"), links };
};

const LEVEL_ICON = { SAFE: "🟢", CAUTION: "🟡", UNSAFE: "🔴" } as const;
const LEVEL_TEXT = {
    SAFE: { en: "Safe", bn: "নিরাপদ" },
    CAUTION: { en: "Caution", bn: "সতর্কতা" },
    UNSAFE: { en: "Unsafe", bn: "বিপজ্জনক" },
} as const;

export const renderWeather = (lang: TLang, r: IWeatherResult): IRendered => {
    const range = rangeLabel(lang, r.range);
    const lines: string[] = [];
    if (r.signal_in_force) {
        lines.push(
            t(
                lang,
                `🔴 Port signal ${r.signal_level} is in force — sea activities are unsafe right now${r.signal_note ? ` (${r.signal_note})` : ""}.`,
                `🔴 সমুদ্রবন্দরে ${bnNum(r.signal_level)} নম্বর সংকেত চলছে — এখন সমুদ্রের অ্যাক্টিভিটি নিরাপদ নয়${r.signal_note ? ` (${r.signal_note})` : ""}।`,
            ),
        );
    }
    if (r.assessed_slots === 0 || !r.worst_level) {
        if (!r.signal_in_force) {
            lines.push(
                t(
                    lang,
                    `There is no sea-safety assessment for ${range} yet${r.signal_level ? ` (port signal ${r.signal_level})` : ""}. Assessments cover water activities in the next 48 hours.`,
                    `${range}-এর জন্য এখনো সমুদ্র-নিরাপত্তার মূল্যায়ন নেই${r.signal_level ? ` (বন্দর সংকেত ${bnNum(r.signal_level)})` : ""}। আগামী ৪৮ ঘণ্টার পানির অ্যাক্টিভিটির মূল্যায়ন করা হয়।`,
                ),
            );
        }
    } else {
        const subject = r.subject ? `"${r.subject}"` : t(lang, "water activities", "পানির অ্যাক্টিভিটি");
        lines.push(
            t(
                lang,
                `${LEVEL_ICON[r.worst_level]} Sea safety for ${subject}, ${range}: ${LEVEL_TEXT[r.worst_level].en}. ${enNum(r.counts.SAFE)} safe, ${enNum(r.counts.CAUTION)} caution, ${enNum(r.counts.UNSAFE)} unsafe slot(s).`,
                `${LEVEL_ICON[r.worst_level]} ${range}, ${subject}: ${LEVEL_TEXT[r.worst_level].bn}। ${bnNum(r.counts.SAFE)}টি নিরাপদ, ${bnNum(r.counts.CAUTION)}টি সতর্কতা, ${bnNum(r.counts.UNSAFE)}টি বিপজ্জনক স্লট।`,
            ),
        );
        for (const a of r.risky.slice(0, 3)) {
            const reason = (lang === "bn" ? a.reasons_bn : a.reasons)[0];
            lines.push(`• ${LEVEL_ICON[a.level]} ${a.event_title} — ${when(lang, a.start_at)}${reason ? `: ${reason}` : ""}`);
        }
        if (r.risky.length > 0) {
            lines.push(t(lang, "If the organiser cancels a risky slot, every booking gets a full refund.", "আয়োজক ঝুঁকিপূর্ণ স্লট বাতিল করলে সব বুকিংয়ে পুরো টাকা ফেরত পাবেন।"));
        } else if (r.worst_level === "SAFE") {
            lines.push(t(lang, "Conditions look fine — always follow the guide's safety briefing.", "পরিস্থিতি ভালো — তবু গাইডের নিরাপত্তা নির্দেশনা মেনে চলুন।"));
        }
    }
    const links = r.risky.slice(0, 2).map((a) => ({ label: a.event_title, href: a.event_url }));
    return { text: lines.join("\n"), links };
};

const STATUS_TEXT: Record<string, { en: string; bn: string }> = {
    PENDING: { en: "awaiting payment", bn: "পেমেন্ট বাকি" },
    PAYMENT_SUBMITTED: { en: "payment being verified", bn: "পেমেন্ট যাচাই চলছে" },
    CONFIRMED: { en: "confirmed", bn: "কনফার্মড" },
    COMPLETED: { en: "completed", bn: "সম্পন্ন" },
    CANCELLED: { en: "cancelled", bn: "বাতিল" },
};

export const renderMyBookings = (lang: TLang, r: IMyBookingsResult): IRendered => {
    if (r.requires_login) {
        return {
            text: t(lang, "Please log in to see your bookings — I can only show a customer their own bookings.", "আপনার বুকিং দেখতে লগইন করুন — আমি শুধু লগইন করা গ্রাহককে তার নিজের বুকিং দেখাতে পারি।"),
            links: [{ label: t(lang, "Log in", "লগইন"), href: "/login" }],
        };
    }
    if (r.not_customer) {
        return { text: t(lang, "This account is not a customer account, so it has no bookings.", "এটি কাস্টমার অ্যাকাউন্ট নয়, তাই কোনো বুকিং নেই।"), links: [] };
    }
    if (r.bookings.length === 0) {
        return {
            text: t(lang, "You don't have any bookings yet.", "আপনার এখনো কোনো বুকিং নেই।"),
            links: [{ label: t(lang, "Browse events", "ইভেন্ট দেখুন"), href: "/event" }],
        };
    }
    const head = r.upcoming
        ? t(lang, `Your upcoming booking${r.bookings.length === 1 ? "" : "s"}:`, "আপনার আসন্ন বুকিং:")
        : t(lang, "No upcoming bookings. Your latest ones:", "কোনো আসন্ন বুকিং নেই। সাম্প্রতিক বুকিং:");
    const lines = r.bookings.map((b) => {
        const st = STATUS_TEXT[b.status]?.[lang] ?? b.status.toLowerCase();
        const cancelled = b.slot_cancelled ? t(lang, " — slot cancelled by the organiser", " — আয়োজক স্লট বাতিল করেছেন") : "";
        return `• ${b.event_title} — ${when(lang, b.start_at)}, ${t(lang, `${enNum(b.seats)} seat${b.seats === 1 ? "" : "s"}`, `${bnNum(b.seats)}টি সিট`)}, ${money(lang, b.total_amount)} (${st})${cancelled}`;
    });
    const links: IAssistantLink[] = [];
    for (const b of r.bookings.slice(0, 3)) {
        if (b.ticket_url) links.push({ label: t(lang, `E-ticket: ${b.event_title}`, `ই-টিকিট: ${b.event_title}`), href: b.ticket_url });
        else links.push({ label: b.event_title, href: b.url });
    }
    links.push({ label: t(lang, "All my bookings", "আমার সব বুকিং"), href: "/customer-dashboard/booking" });
    return { text: [head, ...lines].join("\n"), links };
};

export const renderFaq = (lang: TLang, r: IFaqResult): IRendered => {
    const top = r.results[0];
    if (!top) return renderOffTopic(lang, false);
    const links: IAssistantLink[] = top.link ? [{ label: lang === "bn" ? top.link.label_bn : top.link.label_en, href: top.link.href }] : [];
    return { text: lang === "bn" ? top.answer_bn : top.answer_en, links };
};

export const renderWriteRefusal = (lang: TLang, text: string): IRendered => {
    const cancel = /(cancel|বাতিল|ক্যানসেল|batil|refund|রিফান্ড|ফেরত)/.test(text);
    return {
        text: cancel
            ? t(
                  lang,
                  "I can't cancel bookings or send refunds — I can only look things up. You can cancel it yourself from the booking page in your dashboard; the refund follows the event's policy. Ask me \"what is the refund policy?\" to see the rules.",
                  "আমি বুকিং বাতিল বা টাকা ফেরত দিতে পারি না — শুধু তথ্য দেখাতে পারি। ড্যাশবোর্ডে বুকিং পেজ থেকে আপনি নিজেই বাতিল করতে পারবেন; রিফান্ড ইভেন্টের নীতি অনুযায়ী হবে। নিয়ম জানতে জিজ্ঞেস করুন \"রিফান্ড নীতি কী?\"",
              )
            : t(
                  lang,
                  "I can't book, pay or change anything for you — I can only look things up. I can show you open slots; then press \"Book\" and confirm it yourself.",
                  "আমি আপনার হয়ে বুকিং, পেমেন্ট বা কোনো পরিবর্তন করতে পারি না — শুধু তথ্য দেখাতে পারি। ফাঁকা স্লট দেখাতে পারি; তারপর \"বুক করুন\" চেপে নিজে কনফার্ম করুন।",
              ),
        links: cancel
            ? [
                  { label: t(lang, "My bookings", "আমার বুকিং"), href: "/customer-dashboard/booking" },
                  { label: t(lang, "Refund policy", "রিফান্ড নীতি"), href: "/refund-policy" },
              ]
            : [{ label: t(lang, "Browse events", "ইভেন্ট দেখুন"), href: "/event" }],
    };
};

export const renderGreeting = (lang: TLang): IRendered => ({
    text: t(
        lang,
        "Hello! 👋 I'm the Eventora assistant. Ask me about events and open slots, prices, the refund policy, sea safety or your bookings.",
        "হ্যালো! 👋 আমি Eventora অ্যাসিস্ট্যান্ট। ইভেন্ট ও ফাঁকা স্লট, দাম, রিফান্ড নীতি, সমুদ্রের নিরাপত্তা বা আপনার বুকিং নিয়ে জিজ্ঞেস করুন।",
    ),
    links: [],
});

export const renderThanks = (lang: TLang): IRendered => ({ text: t(lang, "You're welcome! Enjoy Cox's Bazar 🌊", "আপনাকেও ধন্যবাদ! কক্সবাজার উপভোগ করুন 🌊"), links: [] });

export const renderOffTopic = (lang: TLang, injection: boolean): IRendered => ({
    text: injection
        ? t(
              lang,
              "I can only help with Eventora: events, open slots, prices, refunds, sea safety and your own bookings. I can't change my rules or show other people's data.",
              "আমি শুধু Eventora নিয়ে সাহায্য করতে পারি: ইভেন্ট, ফাঁকা স্লট, দাম, রিফান্ড, সমুদ্রের নিরাপত্তা আর আপনার নিজের বুকিং। আমার নিয়ম বদলানো বা অন্যের তথ্য দেখানো সম্ভব নয়।",
          )
        : t(
              lang,
              "Sorry, I can only help with Eventora — events, open slots, prices, refunds, sea safety and your bookings. For anything else, please contact us.",
              "দুঃখিত, আমি শুধু Eventora নিয়ে সাহায্য করতে পারি — ইভেন্ট, ফাঁকা স্লট, দাম, রিফান্ড, সমুদ্রের নিরাপত্তা আর আপনার বুকিং। অন্য কিছুর জন্য যোগাযোগ করুন।",
          ),
    links: [{ label: t(lang, "Contact us", "যোগাযোগ করুন"), href: "/contact" }],
});

export const renderToolError = (lang: TLang): IRendered => ({
    text: t(lang, "Sorry, I couldn't look that up right now. Please try again in a moment.", "দুঃখিত, এই মুহূর্তে তথ্যটা আনতে পারিনি। একটু পরে আবার চেষ্টা করুন।"),
    links: [],
});

export const SUGGESTIONS: Record<TLang, string[]> = {
    en: ["What's on this weekend?", "Jet ski slots tomorrow?", "Can I get a refund if I cancel?", "Is the sea safe today?", "When is my booking?"],
    bn: ["এই সপ্তাহান্তে কী ইভেন্ট আছে?", "আগামীকাল জেট স্কির স্লট ফাঁকা আছে?", "বাতিল করলে টাকা ফেরত পাব?", "সমুদ্র আজ নিরাপদ?", "আমার বুকিং কবে?"],
};
