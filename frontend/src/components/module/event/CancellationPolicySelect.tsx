"use client";

import { Undo2 } from "lucide-react";
import { Label } from "@/components/ui/label";
import { POLICY_LABEL, type CancellationPolicy } from "@/types/payment.types";

export type PolicyChoice = CancellationPolicy | "";

const HINT: Record<CancellationPolicy, string> = {
  FLEXIBLE: "100% back up to 24h before, 50% after",
  MODERATE: "100% back 48h+ before, 50% at 24–48h, none after",
  STRICT: "50% back 48h+ before, none after",
};

/** A6: per-event cancellation policy ("" = use the platform default). Styled for the dark side panel. */
const CancellationPolicySelect = ({
  value,
  onChange,
  disabled,
}: {
  value: PolicyChoice;
  onChange: (value: PolicyChoice) => void;
  disabled?: boolean;
}) => (
  <div className="space-y-2">
    <Label htmlFor="event-cancellation-policy" className="text-xs font-bold text-slate-300 uppercase flex items-center gap-2">
      <Undo2 size={12} aria-hidden="true" /> Cancellation policy
    </Label>
    <select
      id="event-cancellation-policy"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value as PolicyChoice)}
      className="h-11 w-full rounded-xl border border-white/10 bg-white/10 px-3 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-white/40 [&>option]:text-slate-900"
    >
      <option value="">Platform default</option>
      {(Object.keys(POLICY_LABEL) as CancellationPolicy[]).map((policy) => (
        <option key={policy} value={policy}>
          {POLICY_LABEL[policy]}
        </option>
      ))}
    </select>
    <p className="text-[11px] text-white/60">
      {value ? HINT[value] : "Uses the policy set by the platform admin."}
    </p>
  </div>
);

export default CancellationPolicySelect;
