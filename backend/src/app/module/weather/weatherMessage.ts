/**
 * B2 — owner / customer texts for an assessment. The numbers always come from the rules and the database;
 * a template writes the text. If an LLM provider is registered (see ai/llmProvider.ts) it may rephrase the
 * owner message for CAUTION / UNSAFE slots; its JSON answer is validated and the template is the fallback.
 */
import { z } from "zod";
import { getLlmProvider } from "../ai/llmProvider.js";
import type { IAiLogEntry } from "../ai/aiLog.service.js";
import type { IReason, TSafetyLevel } from "./weatherRules.js";

export interface IMessageFacts {
    level: TSafetyLevel;
    event_title: string;
    slot_start: Date;
    location_name: string;
    reasons: IReason[];
    active_bookings: number;
    /** Full refund if the slot is cancelled (what was paid) */
    refund_total: number;
    stale: boolean;
}

export interface ISafetyMessage {
    en: string;
    bn: string;
    provider: string;
}

const enDate = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
const bnDate = new Intl.DateTimeFormat("bn-BD", { timeZone: "Asia/Dhaka", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true });
const bnNum = (n: number) => n.toLocaleString("bn-BD");
const enNum = (n: number) => n.toLocaleString("en-US");

const ICON: Record<TSafetyLevel, string> = { SAFE: "🟢", CAUTION: "🟡", UNSAFE: "🔴" };
const ADVICE_EN: Record<TSafetyLevel, string> = {
    SAFE: "No action needed.",
    CAUTION: "Suggestion: brief guests on safety and watch the conditions; cancel if they get worse.",
    UNSAFE: "Suggestion: cancel this slot. Every booking gets a full refund.",
};
const ADVICE_BN: Record<TSafetyLevel, string> = {
    SAFE: "কিছু করার দরকার নেই।",
    CAUTION: "পরামর্শ: অতিথিদের নিরাপত্তা নির্দেশনা দিন ও আবহাওয়া খেয়াল রাখুন; খারাপ হলে বাতিল করুন।",
    UNSAFE: "পরামর্শ: এই স্লট বাতিল করুন। সব বুকিংয়ে পুরো টাকা ফেরত যাবে।",
};

/** Deterministic owner message (default, no LLM needed). */
export const templateMessage = (f: IMessageFacts): ISafetyMessage => {
    const main = f.reasons.filter((r) => r.level === f.level).slice(0, 3);
    const top = main.length ? main : f.reasons.slice(0, 1);
    const staleEn = f.stale ? " (forecast could not be refreshed, last known data)" : "";
    const staleBn = f.stale ? " (পূর্বাভাস হালনাগাদ করা যায়নি, সর্বশেষ তথ্য)" : "";
    const bookingsEn =
        f.active_bookings > 0
            ? ` ${f.active_bookings} booking${f.active_bookings === 1 ? "" : "s"}, ${enNum(f.refund_total)} BDT would be refunded.`
            : " No bookings yet.";
    const bookingsBn = f.active_bookings > 0 ? ` ${bnNum(f.active_bookings)}টি বুকিং, ৳${bnNum(f.refund_total)} ফেরত দিতে হবে।` : " এখনো কোনো বুকিং নেই।";

    const en =
        `${ICON[f.level]} ${f.event_title} on ${enDate.format(f.slot_start)} at ${f.location_name}: ` +
        `${top.map((r) => r.en).join("; ")}${staleEn}. ${ADVICE_EN[f.level]}` +
        (f.level === "SAFE" ? "" : bookingsEn);
    const bn =
        `${ICON[f.level]} ${bnDate.format(f.slot_start)}, ${f.location_name}-এ ${f.event_title}: ` +
        `${top.map((r) => r.bn).join("; ")}${staleBn}। ${ADVICE_BN[f.level]}` +
        (f.level === "SAFE" ? "" : bookingsBn);
    return { en, bn, provider: "template" };
};

/** Notice shown to customers on the event page / slot picker. */
export const customerNotice = (level: TSafetyLevel) => {
    if (level === "UNSAFE") {
        return {
            en: "Rough sea or a storm signal is forecast for this time. The organiser may cancel; you would get a full refund.",
            bn: "এই সময়ে সমুদ্র উত্তাল বা ঝড়ের সংকেত থাকতে পারে। আয়োজক বাতিল করতে পারেন; করলে পুরো টাকা ফেরত পাবেন।",
        };
    }
    if (level === "CAUTION") {
        return {
            en: "The sea may be rough at this time. Follow the organiser's safety briefing.",
            bn: "⚠️ এই সময়ে সমুদ্র উত্তাল থাকতে পারে। আয়োজকের নিরাপত্তা নির্দেশনা মেনে চলুন।",
        };
    }
    return { en: "Sea conditions look normal for this time.", bn: "এই সময়ে সমুদ্র স্বাভাবিক থাকার কথা।" };
};

const llmAnswerSchema = z.object({ en: z.string().min(10).max(600), bn: z.string().min(10).max(800) });

/**
 * Owner message: template by default; LLM wording for CAUTION/UNSAFE when a provider is registered
 * (one retry, then the template). Returns the AiLog entry of the LLM call, if any.
 */
export const writeSafetyMessage = async (f: IMessageFacts): Promise<{ message: ISafetyMessage; log: IAiLogEntry | null }> => {
    const fallback = templateMessage(f);
    const provider = getLlmProvider();
    if (!provider || f.level === "SAFE") return { message: fallback, log: null };

    // Only non-personal facts go to the LLM
    const facts = {
        level: f.level,
        event: f.event_title,
        when: enDate.format(f.slot_start),
        location: f.location_name,
        reasons: f.reasons.map((r) => r.en),
        bookings: f.active_bookings,
        refund_bdt: f.refund_total,
        stale: f.stale,
    };
    const started = Date.now();
    let lastError = "";
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const res = await provider.complete({
                system:
                    'You write short, calm sea-safety notes for a tour operator in Cox\'s Bazar. Use ONLY the given facts and numbers. Answer as JSON {"en": "...", "bn": "..."} (English and simple Bangla), max 2 sentences each, end with the suggestion.',
                prompt: JSON.stringify(facts),
                maxTokens: 400,
                json: true,
            });
            const parsed = llmAnswerSchema.parse(JSON.parse(res.text));
            return {
                message: { en: parsed.en, bn: parsed.bn, provider: provider.name },
                log: {
                    agent: "weather",
                    action: "write_message",
                    provider: provider.name,
                    model: provider.model,
                    input: facts,
                    output: parsed,
                    tokens_in: res.tokensIn ?? null,
                    tokens_out: res.tokensOut ?? null,
                    cost_usd: res.costUsd ?? null,
                    duration_ms: Date.now() - started,
                },
            };
        } catch (error) {
            lastError = (error as Error)?.message ?? String(error);
        }
    }
    return {
        message: fallback,
        log: {
            agent: "weather",
            action: "write_message",
            provider: provider.name,
            model: provider.model,
            input: facts,
            output: { fallback: "template" },
            success: false,
            error: lastError,
            duration_ms: Date.now() - started,
        },
    };
};
