"use client";

import { useQuery } from "@tanstack/react-query";
import { getRefundPreview } from "@/components/services/payment.service";
import { POLICY_LABEL } from "@/types/payment.types";
import { cn } from "@/lib/utils";

const bdt = (value: number) => `৳${value.toLocaleString("en-US")}`;

/**
 * A6: shown inside the customer's cancel dialog. Fetches the server-side
 * refund calculation so the number the customer sees is the number recorded.
 */
const RefundPreviewNote = ({ bookingId }: { bookingId: string }) => {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["refund-preview", bookingId],
    queryFn: () => getRefundPreview(bookingId),
    select: (res) => res.data,
    staleTime: 30_000,
  });

  if (isLoading) {
    return <span className="mt-3 block h-16 animate-pulse rounded-xl bg-slate-100" aria-label="Calculating refund" />;
  }
  if (isError || !data) {
    return (
      <span className="mt-3 block rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
        We couldn&apos;t calculate your refund right now. It will follow the event&apos;s cancellation policy.
      </span>
    );
  }
  if (data.paid_amount <= 0) {
    return (
      <span className="mt-3 block rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
        You haven&apos;t paid for this booking, so no refund is due. Your seats will be released.
      </span>
    );
  }

  const none = data.refund_amount <= 0;
  return (
    <span className="mt-3 block space-y-2">
      <span
        className={cn(
          "block rounded-xl border p-3",
          none ? "border-rose-100 bg-rose-50" : "border-emerald-100 bg-emerald-50",
        )}
      >
        <span className={cn("block text-sm font-semibold", none ? "text-rose-800" : "text-emerald-800")}>
          {none
            ? "No refund for this cancellation"
            : `You will get ${bdt(data.refund_amount)} back (${data.refund_percent}%)`}
        </span>
        <span className="mt-0.5 block text-xs text-slate-600">
          {none
            ? `You paid ${bdt(data.paid_amount)}. Under the ${POLICY_LABEL[data.policy].toLowerCase()} policy, cancelling now gives no refund.`
            : data.automatic
              ? "It goes back to your card automatically. Banks usually take 5–10 days."
              : "The organiser sends it to the mobile-banking number you paid from. You'll see the refund Transaction ID here once it's sent."}
        </span>
      </span>
      <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-500">
        {POLICY_LABEL[data.policy]} cancellation policy
      </span>
      <span className="block space-y-0.5">
        {data.tiers.map((tier) => (
          <span key={tier.label} className="flex justify-between gap-3 text-xs text-slate-600">
            <span>{tier.label}</span>
            <span className="font-semibold text-slate-900">{tier.percent}%</span>
          </span>
        ))}
      </span>
    </span>
  );
};

export default RefundPreviewNote;
