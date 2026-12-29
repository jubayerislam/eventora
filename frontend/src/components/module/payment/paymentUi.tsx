"use client";

import * as React from "react";
import { Check, Copy, Download, ImageOff } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { METHOD_LABEL, type PaymentMethod } from "@/types/payment.types";

/* -------------------------------------------------------------------------- */
/*  Shared bits for the A2 QR payment / A6 refund screens                      */
/* -------------------------------------------------------------------------- */

/** Brand colours of the mobile-banking apps (used sparingly: badge dot + active tab ring). */
export const METHOD_STYLE: Record<PaymentMethod, { dot: string; ring: string; soft: string; text: string }> = {
  BKASH: { dot: "bg-[#E2136E]", ring: "ring-[#E2136E]/40 border-[#E2136E]", soft: "bg-[#E2136E]/5", text: "text-[#B50F58]" },
  NAGAD: { dot: "bg-[#F6921E]", ring: "ring-[#F6921E]/40 border-[#F6921E]", soft: "bg-[#F6921E]/5", text: "text-[#B5650A]" },
  ROCKET: { dot: "bg-[#8C3494]", ring: "ring-[#8C3494]/40 border-[#8C3494]", soft: "bg-[#8C3494]/5", text: "text-[#7A2D81]" },
  STRIPE: { dot: "bg-indigo-500", ring: "ring-indigo-400/40 border-indigo-500", soft: "bg-indigo-50", text: "text-indigo-700" },
};

export const MethodBadge = ({ method, className }: { method?: PaymentMethod | null; className?: string }) => {
  if (!method) return <span className="text-sm text-slate-400">—</span>;
  const style = METHOD_STYLE[method];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700",
        className,
      )}
    >
      <span className={cn("h-2 w-2 rounded-full", style.dot)} aria-hidden="true" />
      {METHOD_LABEL[method]}
    </span>
  );
};

/** Copy-to-clipboard button with a short "Copied" confirmation. */
export const CopyButton = ({
  value,
  label = "Copy",
  className,
  size = "sm",
}: {
  value: string;
  label?: string;
  className?: string;
  size?: "sm" | "md";
}) => {
  const [copied, setCopied] = React.useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(`${label === "Copy" ? "Copied" : `${label} copied`}`);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy. Please copy it manually.");
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy ${label === "Copy" ? value : label}`}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        size === "sm" ? "h-8 px-2.5 text-xs" : "h-10 px-3.5 text-sm",
        copied && "border-emerald-200 bg-emerald-50 text-emerald-700",
        className,
      )}
    >
      {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
};

/** Plain <img> on purpose: QR codes can be inline data URLs (no Cloudinary in local dev), which next/image rejects. */
export const QrImage = ({ src, alt, className }: { src?: string | null; alt: string; className?: string }) => {
  if (!src) {
    return (
      <div className={cn("flex flex-col items-center justify-center gap-2 rounded-xl bg-slate-100 text-slate-400", className)}>
        <ImageOff size={24} aria-hidden="true" />
        <span className="text-xs">No QR image</span>
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={cn("rounded-xl bg-white object-contain", className)} />;
};

/** Downloads the QR so it can be picked from the gallery inside the bKash / Nagad app (same-phone checkout). */
export const SaveQrButton = ({ src, fileName, className }: { src?: string | null; fileName: string; className?: string }) => {
  const save = async () => {
    if (!src) return;
    try {
      const blob = await (await fetch(src)).blob();
      const ext = blob.type.includes("svg") ? "svg" : blob.type.includes("jpeg") ? "jpg" : blob.type.includes("webp") ? "webp" : "png";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${fileName}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("QR saved. Open your app → Scan QR → pick it from the gallery.");
    } catch {
      // cross-origin images without CORS: open in a new tab so it can be long-pressed and saved
      window.open(src, "_blank", "noopener,noreferrer");
    }
  };
  return (
    <button
      type="button"
      onClick={save}
      disabled={!src}
      className={cn(
        "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50",
        className,
      )}
    >
      <Download size={16} aria-hidden="true" /> Save QR
    </button>
  );
};

/** Milliseconds left until `target` (server-time corrected), updated every second. */
export const useCountdown = (target?: string | null, serverTime?: string | null) => {
  const [offset] = React.useState(() => (serverTime ? new Date(serverTime).getTime() - Date.now() : 0));
  const end = target ? new Date(target).getTime() : null;
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    if (!end) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [end]);
  if (!end) return null;
  return Math.max(0, end - (now + offset));
};

export const formatCountdown = (ms: number) => {
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

/** "12 min ago" style relative time. */
export const timeAgo = (value: string | Date, now = Date.now()) => {
  const diff = Math.max(0, now - new Date(value).getTime());
  const min = Math.floor(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ${min % 60} min ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
};

/** Small labelled stat used in page headers ("3 waiting · 1 overdue"). */
export const StatTile = ({ label, value, tone = "slate" }: { label: string; value: React.ReactNode; tone?: "slate" | "amber" | "rose" | "emerald" }) => (
  <div
    className={cn(
      "rounded-2xl border bg-white px-4 py-3 shadow-sm",
      tone === "amber" && "border-amber-200",
      tone === "rose" && "border-rose-200",
      tone === "emerald" && "border-emerald-200",
      tone === "slate" && "border-slate-200",
    )}
  >
    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
    <p className="mt-0.5 text-xl font-semibold tabular-nums text-slate-900">{value}</p>
  </div>
);
