"use server";

import { headers } from "next/headers";
import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import type { ApiResult } from "@/types/api.types";
import type { IAssistantHistoryItem, IAssistantReply } from "@/types/assistant.types";

/**
 * B6: the chat widget talks to the API's read-only assistant through this action, so the visitor's session
 * cookie is forwarded (their own bookings) and nothing is exposed to the browser.
 *
 * The API limits logged-in users per account; guests all arrive from this server's IP there, so each
 * visitor's IP is limited here first (10 messages / minute, per server instance).
 */
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60_000;
const hits = new Map<string, { count: number; resetAt: number }>();

const isRateLimited = (key: string) => {
  const now = Date.now();
  if (hits.size > 5_000) {
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  }
  const entry = hits.get(key);
  if (!entry || entry.resetAt <= now) {
    hits.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT;
};

export async function askAssistantAction(
  message: string,
  history: IAssistantHistoryItem[] = [],
): Promise<ApiResult<IAssistantReply>> {
  const text = typeof message === "string" ? message.trim().slice(0, 1000) : "";
  if (!text) return { success: false, message: "Message is required", statusCode: 400 };

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim() || "unknown";
  if (isRateLimited(ip)) {
    return { success: false, message: "Too many messages. Please wait a minute and try again.", statusCode: 429 };
  }

  const cleanHistory = (Array.isArray(history) ? history : [])
    .filter((m) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-6)
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, 2000) }));

  return safeRequest(
    () => httpClient.post<IAssistantReply>("/assistant/chat", { message: text, history: cleanHistory }),
    "The assistant is unavailable right now.",
  );
}
