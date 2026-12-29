"use client";

import { Bot, ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import { cn } from "@/lib/utils";
import type { IReviewAnalysis } from "@/types/review.types";

/** B3: the moderation agent's suggestion. The admin still decides (approve / reject buttons). */
const STYLE = {
  APPROVE: { icon: ShieldCheck, label: "Approve", className: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  REVIEW: { icon: ShieldQuestion, label: "Check", className: "bg-amber-50 text-amber-800 ring-amber-600/20" },
  REJECT: { icon: ShieldAlert, label: "Reject", className: "bg-rose-50 text-rose-700 ring-rose-600/20" },
} as const;

const FLAG_LABEL: Record<string, string> = {
  PROFANITY: "Abusive",
  TOXIC: "Toxic",
  ACCUSATION: "Accusation",
  SPAM: "Spam",
  LINK: "Link",
  CONTACT_INFO: "Contact info",
  PROMOTION: "Promotion",
  REPEATED: "Repeated",
  SHOUTING: "Shouting",
  RATING_MISMATCH: "Rating mismatch",
  LOW_QUALITY: "Low quality",
};

const SENTIMENT_LABEL = { positive: "😊 Positive", neutral: "😐 Neutral", negative: "☹️ Negative" } as const;

export const ModerationBadge = ({ analysis }: { analysis?: IReviewAnalysis | null }) => {
  if (!analysis) return <span className="text-xs text-slate-400">Not analysed</span>;
  const style = STYLE[analysis.suggestion];
  const Icon = style.icon;
  return (
    <span
      className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", style.className)}
      title={analysis.reasons.join("\n")}
    >
      <Icon size={12} aria-hidden="true" />
      <span className="sr-only">AI suggestion: </span>
      {style.label}
    </span>
  );
};

/** Badge + flags + first reason (table cell / mobile card). */
export const ModerationSummary = ({ analysis, compact = false }: { analysis?: IReviewAnalysis | null; compact?: boolean }) => {
  if (!analysis) return <ModerationBadge analysis={analysis} />;
  const flags = analysis.flags.filter((f) => f !== "SPAM" || analysis.spam);
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-1">
        <ModerationBadge analysis={analysis} />
        {flags.slice(0, compact ? 2 : 3).map((f) => (
          <span key={f} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
            {FLAG_LABEL[f] ?? f}
          </span>
        ))}
      </div>
      {!compact && analysis.suggestion !== "APPROVE" && (
        <p className="line-clamp-2 max-w-[220px] text-xs text-slate-500" title={analysis.reasons_bn.join("\n")}>
          {analysis.reasons[0]}
        </p>
      )}
    </div>
  );
};

/** Full details (status dialog). */
export const ModerationDetails = ({ analysis }: { analysis?: IReviewAnalysis | null }) => {
  if (!analysis) return null;
  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-900">
          <Bot size={15} className="text-primary" aria-hidden="true" /> AI suggestion
        </p>
        <ModerationBadge analysis={analysis} />
      </div>
      <ul className="list-disc space-y-0.5 pl-5 text-sm text-slate-600">
        {analysis.reasons.map((r, i) => (
          <li key={r}>
            {r}
            {analysis.reasons_bn[i] && <span className="block text-xs text-slate-400">{analysis.reasons_bn[i]}</span>}
          </li>
        ))}
      </ul>
      <p className="text-xs text-slate-500">
        {SENTIMENT_LABEL[analysis.sentiment]} · toxicity {Math.round(analysis.toxicity * 100)}% · {analysis.language.toUpperCase()}
        {analysis.topics.length > 0 && ` · ${analysis.topics.join(", ")}`} · {analysis.provider === "rules" ? "rule-based" : analysis.provider}
      </p>
    </div>
  );
};
