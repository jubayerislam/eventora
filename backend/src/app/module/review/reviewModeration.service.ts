import z from "zod";
import { ModerationSuggestion, ReviewStatus } from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { writeAiLog } from "../ai/aiLog.service.js";
import { getLlmProvider } from "../ai/llmProvider.js";
import { notify } from "../notification/notification.events.js";
import { analyzeReview, IModerationResult, maskContactInfo } from "./reviewModeration.rules.js";

/**
 * B3: review moderation agent. Runs on every new / edited review (status PENDING):
 * 1. the rules (reviewModeration.rules.ts) always run: they work without any LLM;
 * 2. if an LLMProvider is registered (src/app/module/ai/llmProvider.ts) it may refine sentiment / topics / summary
 *    and raise (never lower) the suggestion. Its JSON answer is validated with zod; on any error the rules win;
 * 3. the result is stored in review_analysis and logged in ai_log. An admin approves or rejects (human-in-the-loop),
 *    and that decision is logged too.
 * Nothing here throws into the review request: analysis failures are logged only.
 */
export const MODERATION_AGENT = "review_moderation";

const RANK: Record<IModerationResult["suggestion"], number> = { APPROVE: 0, REVIEW: 1, REJECT: 2 };

const llmAnswerSchema = z.object({
    sentiment: z.enum(["positive", "neutral", "negative"]),
    toxicity: z.number().min(0).max(1),
    spam: z.boolean(),
    language: z.enum(["bn", "en", "mixed"]),
    topics: z.array(z.string().max(30)).max(8),
    summary: z.string().min(1).max(200),
    suggestion: z.enum(["APPROVE", "REVIEW", "REJECT"]),
    reason: z.string().max(200).optional(),
});

const SYSTEM_PROMPT =
    "You moderate customer reviews of tourist activities in Cox's Bazar, Bangladesh (English, Bangla or mixed). " +
    "Answer ONLY with a JSON object: {sentiment, toxicity (0-1), spam (boolean), language (bn|en|mixed), topics (array), " +
    "summary (one line), suggestion (APPROVE|REVIEW|REJECT), reason}. Civil negative feedback should be approved.";

/** Optional LLM refinement. Returns null when no provider is configured or the answer is invalid. */
const refineWithLlm = async (reviewId: string, rating: number, comment: string, rules: IModerationResult) => {
    const llm = getLlmProvider();
    if (!llm || !comment.trim()) return null;
    const started = Date.now();
    const prompt = JSON.stringify({ rating, review: maskContactInfo(comment).slice(0, 1500) });
    for (let attempt = 1; attempt <= 2; attempt++) {
        try {
            const res = await llm.complete({ system: SYSTEM_PROMPT, prompt, json: true, maxTokens: 300 });
            const parsed = llmAnswerSchema.safeParse(JSON.parse(res.text));
            if (!parsed.success) throw new Error(`invalid LLM answer: ${parsed.error.issues[0]?.message ?? "schema"}`);
            await writeAiLog({
                agent: MODERATION_AGENT,
                action: "llm_analyze",
                provider: llm.name,
                model: llm.model,
                ref_type: "review",
                ref_id: reviewId,
                input: { rating, length: comment.length },
                output: parsed.data,
                tokens_in: res.tokensIn ?? null,
                tokens_out: res.tokensOut ?? null,
                cost_usd: res.costUsd ?? null,
                duration_ms: Date.now() - started,
            });
            const a = parsed.data;
            const suggestion = RANK[a.suggestion] > RANK[rules.suggestion] ? a.suggestion : rules.suggestion;
            return {
                ...rules,
                sentiment: a.sentiment,
                toxicity: Math.max(rules.toxicity, a.toxicity),
                spam: rules.spam || a.spam,
                language: a.language,
                topics: [...new Set([...rules.topics, ...a.topics.map((t) => t.toLowerCase())])].slice(0, 8),
                summary: a.summary,
                suggestion,
                reasons: a.reason && suggestion !== rules.suggestion ? [...rules.reasons, `AI: ${a.reason}`] : rules.reasons,
                provider: llm.name,
            };
        } catch (error) {
            if (attempt === 2) {
                await writeAiLog({
                    agent: MODERATION_AGENT,
                    action: "llm_analyze",
                    provider: llm.name,
                    model: llm.model,
                    ref_type: "review",
                    ref_id: reviewId,
                    success: false,
                    error: (error as Error)?.message ?? String(error),
                    duration_ms: Date.now() - started,
                });
            }
        }
    }
    return null;
};

/** Analyses a review and stores the suggestion. Never throws; returns the analysis or null. */
const analyzeAndStore = async (reviewId: string, options: { notifyAdmins?: boolean } = {}) => {
    try {
        const review = await prisma.review.findUnique({ where: { id: reviewId }, select: { id: true, rating: true, comment: true } });
        if (!review) return null;
        const started = Date.now();
        const rules = analyzeReview({ rating: review.rating, comment: review.comment });
        const refined = await refineWithLlm(review.id, review.rating, review.comment ?? "", rules);
        const result = refined ?? { ...rules, provider: "rules" };

        const data = {
            suggestion: result.suggestion as ModerationSuggestion,
            reasons: result.reasons,
            reasons_bn: result.reasons_bn,
            flags: result.flags,
            sentiment: result.sentiment,
            toxicity: result.toxicity,
            spam: result.spam,
            language: result.language,
            topics: result.topics,
            summary: result.summary,
            provider: result.provider,
            decision: null,
            decided_by: null,
            decided_at: null,
        };
        const analysis = await prisma.reviewAnalysis.upsert({
            where: { review_id: review.id },
            create: { review_id: review.id, ...data },
            update: data,
        });

        await writeAiLog({
            agent: MODERATION_AGENT,
            action: "analyze",
            provider: "rules",
            ref_type: "review",
            ref_id: review.id,
            input: { rating: review.rating, length: review.comment?.length ?? 0 },
            output: { suggestion: rules.suggestion, flags: rules.flags, toxicity: rules.toxicity, spam: rules.spam, sentiment: rules.sentiment },
            duration_ms: Date.now() - started,
        });

        if (options.notifyAdmins !== false && analysis.suggestion !== ModerationSuggestion.APPROVE) {
            await notify.reviewFlagged(review.id, analysis.suggestion, analysis.summary);
        }
        return analysis;
    } catch (error) {
        console.error(`[moderation] review ${reviewId} not analysed:`, (error as Error)?.message ?? error);
        return null;
    }
};

/** Records the admin decision next to the suggestion (and in ai_log). Never throws. */
const recordDecision = async (reviewId: string, decision: ReviewStatus, adminId: string) => {
    try {
        if (decision === ReviewStatus.PENDING) return;
        const analysis = await prisma.reviewAnalysis.findUnique({ where: { review_id: reviewId }, select: { suggestion: true } });
        if (!analysis) return;
        await prisma.reviewAnalysis.update({
            where: { review_id: reviewId },
            data: { decision, decided_by: adminId, decided_at: new Date() },
        });
        const followed =
            (decision === ReviewStatus.APPROVED && analysis.suggestion === ModerationSuggestion.APPROVE) ||
            (decision === ReviewStatus.REJECTED && analysis.suggestion === ModerationSuggestion.REJECT);
        await writeAiLog({
            agent: MODERATION_AGENT,
            action: "decision",
            provider: "human",
            ref_type: "review",
            ref_id: reviewId,
            input: { suggestion: analysis.suggestion },
            output: { decision, followed_suggestion: followed },
            actor_id: adminId,
        });
    } catch (error) {
        console.error(`[moderation] decision for review ${reviewId} not recorded:`, (error as Error)?.message ?? error);
    }
};

/** Admin: re-run the analysis of one review, or of every PENDING review without one (backfill). */
const analyzePending = async (limit = 200) => {
    const reviews = await prisma.review.findMany({
        where: { status: ReviewStatus.PENDING, analysis: { is: null } },
        select: { id: true },
        take: limit,
    });
    let analysed = 0;
    for (const r of reviews) if (await analyzeAndStore(r.id, { notifyAdmins: false })) analysed++;
    return { analysed };
};

export const reviewModerationService = { analyzeAndStore, recordDecision, analyzePending };
