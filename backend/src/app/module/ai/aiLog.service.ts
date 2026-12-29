import { Prisma } from "../../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";

export interface IAiLogEntry {
    agent: string;
    action: string;
    provider: string;
    model?: string | null;
    ref_type?: string | null;
    ref_id?: string | null;
    input?: unknown;
    output?: unknown;
    success?: boolean;
    error?: string | null;
    tokens_in?: number | null;
    tokens_out?: number | null;
    cost_usd?: number | null;
    duration_ms?: number | null;
    actor_id?: string | null;
}

const toJson = (value: unknown): Prisma.InputJsonValue | typeof Prisma.DbNull =>
    value === undefined || value === null ? Prisma.DbNull : (JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue);

const toRow = (e: IAiLogEntry): Prisma.AiLogCreateManyInput => ({
    agent: e.agent,
    action: e.action,
    provider: e.provider,
    model: e.model ?? null,
    ref_type: e.ref_type ?? null,
    ref_id: e.ref_id ?? null,
    input: toJson(e.input),
    output: toJson(e.output),
    success: e.success ?? true,
    error: e.error ? e.error.slice(0, 1000) : null,
    tokens_in: e.tokens_in ?? null,
    tokens_out: e.tokens_out ?? null,
    cost_usd: e.cost_usd ?? null,
    duration_ms: e.duration_ms ?? null,
    actor_id: e.actor_id ?? null,
});

/** Logging must never break the agent: failures are only printed. */
export const writeAiLogs = async (entries: IAiLogEntry[]) => {
    if (entries.length === 0) return;
    try {
        await prisma.aiLog.createMany({ data: entries.map(toRow) });
    } catch (error) {
        console.error("[ai-log] write failed:", (error as Error)?.message ?? error);
    }
};

export const writeAiLog = (entry: IAiLogEntry) => writeAiLogs([entry]);
