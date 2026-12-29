/**
 * B6 — customer assistant (RAG chatbot with read-only tools).
 *
 *   message ─► rule pre-checks (write request? injection?) ─► LLM provider configured?
 *                 │                                             ├─ yes: JSON tool-calling loop (assistant.llm.ts)
 *                 │                                             │       └─ fails → rule router
 *                 └─────────────────────────────────────────────┴─ no:  rule/intent router → tools → templates
 *
 * Every answer is logged to AiLog (agent "assistant"). Nothing is ever written except that log row.
 */
import { getLlmProvider } from "../ai/llmProvider.js";
import { writeAiLog } from "../ai/aiLog.service.js";
import { searchFaq } from "./assistant.faq.js";
import { runLlmChat, MAX_TOOL_CALLS } from "./assistant.llm.js";
import { IParsedMessage, TIntent, extractEntities, normalizeText, parseMessage } from "./assistant.nlp.js";
import {
    IAssistantLink,
    IFaqResult,
    IMyBookingsResult,
    IPolicyResult,
    IRendered,
    ISearchResult,
    ISlotsResult,
    IWeatherResult,
    SUGGESTIONS,
    renderFaq,
    renderGreeting,
    renderMyBookings,
    renderOffTopic,
    renderPolicy,
    renderSearch,
    renderSlots,
    renderThanks,
    renderToolError,
    renderWeather,
    renderWriteRefusal,
} from "./assistant.templates.js";
import { IToolContext, TToolName, TToolResult, runTool } from "./assistant.tools.js";
import type { TAssistantChatInput } from "./assistant.validation.js";

export interface IAssistantReply {
    reply: string;
    lang: "bn" | "en";
    intents: TIntent[];
    links: IAssistantLink[];
    suggestions: string[];
    tools: string[];
    provider: string;
}

const FOLLOW_UP_INTENTS: TIntent[] = ["slots", "sea_safety", "refund_policy"];

/**
 * Short follow-ups reuse the previous question: "and tomorrow?" after "jet ski slots today?" keeps the slots
 * intent and the activity; a missing activity / place is filled from the customer's earlier messages.
 */
const withHistoryContext = (parsed: IParsedMessage, history: TAssistantChatInput["history"], now: Date): IParsedMessage => {
    const userMessages = (history ?? []).filter((m) => m.role === "user").reverse();
    const last = userMessages[0];
    if (last && parsed.text.length <= 40 && parsed.intents.length === 1 && parsed.intents[0] === "search_events") {
        const previous = parseMessage(last.content, now);
        const carried = previous.intents.find((i) => FOLLOW_UP_INTENTS.includes(i));
        if (carried) parsed = { ...parsed, intents: [carried] };
    }
    const e = parsed.entities;
    if (e.activity || e.location) return parsed;
    const needsSubject = parsed.intents.some((i) => i === "slots" || i === "refund_policy" || i === "sea_safety" || i === "search_events");
    if (!needsSubject) return parsed;
    for (const m of userMessages) {
        const previous = extractEntities(normalizeText(m.content), now);
        if (previous.activity || previous.location) {
            return { ...parsed, entities: { ...e, activity: previous.activity, location: previous.location } };
        }
    }
    return parsed;
};

/** Rule path: plan ≤ 4 read-only tool calls from the intents, run them and render the templates. */
export const answerWithRules = async (parsed: IParsedMessage, message: string, ctx: IToolContext) => {
    const { lang, entities: e } = parsed;
    const used: string[] = [];
    const call = async (name: TToolName, args: Record<string, unknown>): Promise<TToolResult> => {
        if (used.length >= MAX_TOOL_CALLS) return { ok: false, tool: name, error: "tool_limit_reached" };
        used.push(name);
        return runTool(name, args, ctx);
    };
    const dateArgs = e.date ? { date_from: e.date.from, date_to: e.date.to } : {};
    const subject = e.activity ?? undefined;
    const sections: IRendered[] = [];

    for (const intent of parsed.intents) {
        let section: IRendered | null = null;
        switch (intent) {
            case "write_request":
                section = renderWriteRefusal(lang, parsed.text);
                break;
            case "my_bookings": {
                const r = await call("get_my_bookings", {});
                section = r.ok ? renderMyBookings(lang, r.data as IMyBookingsResult) : renderToolError(lang);
                break;
            }
            case "refund_policy": {
                const r = await call("get_policy", subject ? { query: subject } : {});
                section = r.ok ? renderPolicy(lang, r.data as IPolicyResult) : renderToolError(lang);
                break;
            }
            case "sea_safety": {
                const r = await call("get_weather_risk", { ...dateArgs, ...(subject ? { query: subject } : {}) });
                section = r.ok ? renderWeather(lang, r.data as IWeatherResult) : renderToolError(lang);
                break;
            }
            case "slots": {
                const query = e.activity ?? e.location;
                if (query) {
                    const r = await call("get_event_slots", { query, ...dateArgs, ...(e.guests ? { guests: e.guests } : {}) });
                    if (r.ok && (r.data as ISlotsResult).event) {
                        section = renderSlots(lang, r.data as ISlotsResult, parsed);
                        break;
                    }
                }
                // no (bookable) event of that name → events with free seats in that window (still filtered by the activity)
                const r = await call("search_events", {
                    ...dateArgs,
                    ...(e.guests ? { guests: e.guests } : {}),
                    ...(e.activity ? { query: e.activity } : {}),
                    ...(e.location ? { location: e.location } : {}),
                });
                section = r.ok ? renderSearch(lang, r.data as ISearchResult, parsed) : renderToolError(lang);
                break;
            }
            case "search_events": {
                const args: Record<string, unknown> = {
                    ...dateArgs,
                    ...(e.activity ? { query: e.activity } : {}),
                    ...(e.maxPrice !== null ? { max_price: e.maxPrice } : {}),
                    ...(e.minPrice !== null ? { min_price: e.minPrice } : {}),
                    ...(e.guests ? { guests: e.guests } : {}),
                    ...(e.category && !e.activity ? { category: e.category } : {}),
                    ...(e.location ? { location: e.location } : {}),
                    ...(e.cheap ? { sort: "price" } : {}),
                };
                let r = await call("search_events", args);
                let relaxed = false;
                if (r.ok && (r.data as ISearchResult).total === 0 && e.date) {
                    const rest = { ...args };
                    delete rest.date_from;
                    delete rest.date_to;
                    const retry = await call("search_events", rest);
                    if (retry.ok && (retry.data as ISearchResult).total > 0) {
                        r = retry;
                        relaxed = true;
                    }
                }
                section = r.ok ? renderSearch(lang, r.data as ISearchResult, parsed, relaxed) : renderToolError(lang);
                break;
            }
            case "faq": {
                const r = await call("get_faq", { query: message.slice(0, 300) });
                section = r.ok ? renderFaq(lang, r.data as IFaqResult) : renderToolError(lang);
                break;
            }
            case "greeting":
                section = renderGreeting(lang);
                break;
            case "thanks":
                section = renderThanks(lang);
                break;
            case "off_topic":
                section = renderOffTopic(lang, parsed.injection);
                break;
        }
        if (section) sections.push(section);
    }

    const links: IAssistantLink[] = [];
    for (const s of sections) for (const l of s.links) if (!links.some((x) => x.href === l.href)) links.push(l);
    return { reply: sections.map((s) => s.text).join("\n\n"), links: links.slice(0, 6), tools: used };
};

const preview = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);

const chat = async (input: TAssistantChatInput, userId: string | null): Promise<IAssistantReply> => {
    const started = Date.now();
    const now = new Date();
    const ctx: IToolContext = { userId, now };
    const history = (input.history ?? []).slice(-6);
    const faqTop = searchFaq(input.message, 1)[0]?.score ?? 0;
    const parsed = withHistoryContext(parseMessage(input.message, now, faqTop), history, now);

    const provider = getLlmProvider();
    // Write requests and bare injection attempts never reach the model.
    const ruleOnly = parsed.intents[0] === "write_request" || (parsed.injection && parsed.intents[0] === "off_topic");

    let result: { reply: string; links: IAssistantLink[]; tools: string[] } | null = null;
    let providerName = "rules";
    let model: string | null = null;
    let tokensIn: number | null = null;
    let tokensOut: number | null = null;
    let costUsd: number | null = null;
    let llmError: string | null = null;

    if (provider && !ruleOnly) {
        try {
            const llm = await runLlmChat(provider, { message: input.message, history, lang: parsed.lang }, ctx);
            result = { reply: llm.reply, links: llm.links, tools: llm.tools };
            providerName = provider.name;
            model = provider.model;
            tokensIn = llm.tokensIn;
            tokensOut = llm.tokensOut;
            costUsd = llm.costUsd;
        } catch (error) {
            llmError = (error as Error)?.message ?? String(error);
        }
    }
    if (!result) result = await answerWithRules(parsed, input.message, ctx);

    void writeAiLog({
        agent: "assistant",
        action: "chat",
        provider: providerName,
        model,
        ref_type: "chat",
        input: {
            intents: parsed.intents,
            lang: parsed.lang,
            injection: parsed.injection,
            logged_in: Boolean(userId),
            history_len: history.length,
            message: preview(input.message, 160),
        },
        output: { tools: result.tools, reply: preview(result.reply, 300), links: result.links.map((l) => l.href), llm_fallback: llmError ? true : undefined },
        success: true,
        error: llmError ? `llm fallback: ${llmError}` : null,
        tokens_in: tokensIn,
        tokens_out: tokensOut,
        cost_usd: costUsd,
        duration_ms: Date.now() - started,
        actor_id: userId,
    });

    return {
        reply: result.reply,
        lang: parsed.lang,
        intents: parsed.intents,
        links: result.links,
        suggestions: SUGGESTIONS[parsed.lang].slice(0, 4),
        tools: result.tools,
        provider: providerName,
    };
};

export const assistantService = { chat };
