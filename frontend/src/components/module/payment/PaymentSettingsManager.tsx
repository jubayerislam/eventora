"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Building2, CreditCard, Landmark, Save, Store } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ErrorState, ListPageHeader } from "@/components/DashboardCommonFile/listUI";
import { getPaymentSettings, updatePaymentSettings } from "@/components/services/payment.service";
import {
  ACCOUNT_TYPE_LABEL,
  METHOD_LABEL,
  POLICY_LABEL,
  type CancellationPolicy,
  type IPaymentSettings,
  type IUpdatePaymentSettings,
  type PaymentAccountType,
  type PaymentMethod,
  type PaymentReceiver,
} from "@/types/payment.types";
import { cn } from "@/lib/utils";
import { METHOD_STYLE } from "./paymentUi";
import PaymentAccountsManager from "./PaymentAccountsManager";
import OwnerAccountApprovals from "./OwnerAccountApprovals";

const METHODS: PaymentMethod[] = ["BKASH", "NAGAD", "ROCKET", "STRIPE"];
const ACCOUNT_TYPES: PaymentAccountType[] = ["PERSONAL", "MERCHANT", "AGENT"];
const POLICIES: { value: CancellationPolicy; rule: string }[] = [
  { value: "FLEXIBLE", rule: "100% · 100% · 50%" },
  { value: "MODERATE", rule: "100% · 50% · 0%" },
  { value: "STRICT", rule: "50% · 0% · 0%" },
];

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong");

type Draft = Required<Omit<IUpdatePaymentSettings, "instructions">> & { instructions: string };

const toDraft = (s: IPaymentSettings): Draft => ({
  enabled_methods: s.enabled_methods,
  allowed_account_types: s.allowed_account_types,
  receiver_mode: s.receiver_mode,
  hold_minutes: s.hold_minutes,
  verify_hours: s.verify_hours,
  screenshot_required: s.screenshot_required,
  instructions: s.instructions ?? "",
  default_cancellation_policy: s.default_cancellation_policy,
});

const Section = ({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) => (
  <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
    <header className="border-b border-slate-100 px-5 py-4 md:px-6">
      <h2 className="text-base font-semibold text-slate-900">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
    </header>
    <div className="p-5 md:p-6">{children}</div>
  </section>
);

/** Admin: /admin-dashboard/settings/payments (A2 / C2 payment group). */
export default function PaymentSettingsManager() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["payment-settings"], queryFn: getPaymentSettings });
  const settings = data?.data;
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [syncedAt, setSyncedAt] = React.useState<string | null>(null);

  // (re)initialise the form whenever fresh settings arrive
  if (settings && settings.updatedAt !== syncedAt) {
    setSyncedAt(settings.updatedAt);
    setDraft(toDraft(settings));
  }

  const mutation = useMutation({
    mutationFn: (payload: IUpdatePaymentSettings) => updatePaymentSettings(payload),
    onSuccess: () => {
      toast.success("Payment settings saved");
      queryClient.invalidateQueries({ queryKey: ["payment-settings"] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const dirty = Boolean(settings && draft && JSON.stringify(toDraft(settings)) !== JSON.stringify(draft));
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => (d ? { ...d, [key]: value } : d));
  const toggleIn = <T extends string>(list: T[], value: T, on: boolean) =>
    on ? Array.from(new Set([...list, value])) : list.filter((v) => v !== value);

  const save = () => {
    if (!draft) return;
    if (draft.enabled_methods.length === 0) return toast.error("Enable at least one payment method");
    if (draft.allowed_account_types.length === 0) return toast.error("Allow at least one account type");
    mutation.mutate({ ...draft, instructions: draft.instructions.trim() || null });
  };

  return (
    <div className="mx-auto w-full space-y-6 pb-24">
      <ListPageHeader
        title="Payment options"
        description="Choose how customers pay, who receives the money and how long seats are held."
        action={
          <Button onClick={save} disabled={!dirty || mutation.isPending} className="h-10 gap-2 rounded-xl">
            <Save size={16} aria-hidden="true" /> {mutation.isPending ? "Saving…" : "Save changes"}
          </Button>
        }
      />

      {isError ? (
        <div className="rounded-2xl border border-slate-200 bg-white">
          <ErrorState message="We couldn't load the payment settings." onRetry={() => refetch()} />
        </div>
      ) : isLoading || !draft ? (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : (
        <>
          <Section title="Payment methods" description="Methods customers can choose at checkout. Free events never need a payment.">
            <ul className="grid gap-3 sm:grid-cols-2">
              {METHODS.map((method) => {
                const on = draft.enabled_methods.includes(method);
                const id = `method-${method}`;
                return (
                  <li
                    key={method}
                    className={cn(
                      "flex items-center justify-between gap-3 rounded-xl border p-4 transition-colors",
                      on ? "border-slate-300 bg-white" : "border-slate-200 bg-slate-50",
                    )}
                  >
                    <label htmlFor={id} className="flex cursor-pointer items-center gap-3">
                      <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl", METHOD_STYLE[method].soft)}>
                        {method === "STRIPE" ? (
                          <CreditCard size={18} className={METHOD_STYLE[method].text} aria-hidden="true" />
                        ) : (
                          <span className={cn("h-3 w-3 rounded-full", METHOD_STYLE[method].dot)} aria-hidden="true" />
                        )}
                      </span>
                      <span>
                        <span className="block text-sm font-semibold text-slate-900">{METHOD_LABEL[method]}</span>
                        <span className="block text-xs text-slate-500">
                          {method === "STRIPE" ? "Card checkout, for international guests (optional)" : "Scan QR, pay, submit TrxID"}
                        </span>
                      </span>
                    </label>
                    <Switch id={id} checked={on} onCheckedChange={(v) => set("enabled_methods", toggleIn(draft.enabled_methods, method, v))} />
                  </li>
                );
              })}
            </ul>
          </Section>

          <Section title="Who receives QR payments" description="Decides whose QR customers see and who verifies the TrxID.">
            <div className="grid gap-3 md:grid-cols-2" role="radiogroup" aria-label="Receiver mode">
              {(
                [
                  { value: "OWNER", icon: Store, title: "Each owner", text: "Every owner adds their own QR (approved by you). Platform commission is settled later." },
                  { value: "PLATFORM", icon: Landmark, title: "The platform", text: "Customers pay your platform account below. You verify payments and pay owners out later." },
                ] as { value: PaymentReceiver; icon: typeof Store; title: string; text: string }[]
              ).map((option) => {
                const active = draft.receiver_mode === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => set("receiver_mode", option.value)}
                    className={cn(
                      "flex gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      active ? "border-primary bg-primary/5" : "border-slate-200 hover:bg-slate-50",
                    )}
                  >
                    <option.icon size={20} className={active ? "text-primary" : "text-slate-400"} aria-hidden="true" />
                    <span>
                      <span className="block text-sm font-semibold text-slate-900">{option.title}</span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{option.text}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            <fieldset className="mt-5 space-y-2">
              <legend className="text-sm font-medium text-slate-800">Account types owners may use</legend>
              <div className="flex flex-wrap gap-3">
                {ACCOUNT_TYPES.map((type) => {
                  const on = draft.allowed_account_types.includes(type);
                  return (
                    <label key={type} className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={(e) => set("allowed_account_types", toggleIn(draft.allowed_account_types, type, e.target.checked))}
                        className="h-4 w-4 rounded border-slate-300 accent-[hsl(var(--primary))]"
                      />
                      {ACCOUNT_TYPE_LABEL[type]}
                    </label>
                  );
                })}
              </div>
              <p className="text-xs text-slate-500">Accounts of a disabled type are hidden from checkout.</p>
            </fieldset>
          </Section>

          <Section title="Timing and proof">
            <div className="grid gap-5 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="hold-minutes">Seat hold (minutes)</Label>
                <Input
                  id="hold-minutes"
                  type="number"
                  min={5}
                  max={1440}
                  value={draft.hold_minutes}
                  onChange={(e) => set("hold_minutes", Number(e.target.value))}
                  className="h-10 rounded-xl"
                />
                <p className="text-xs text-slate-500">Time to pay and submit the TrxID before seats are released.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="verify-hours">Verification target (hours)</Label>
                <Input
                  id="verify-hours"
                  type="number"
                  min={1}
                  max={168}
                  value={draft.verify_hours}
                  onChange={(e) => set("verify_hours", Number(e.target.value))}
                  className="h-10 rounded-xl"
                />
                <p className="text-xs text-slate-500">Older submissions are flagged as overdue.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="screenshot-required">Payment screenshot</Label>
                <div className="flex h-10 items-center gap-3">
                  <Switch
                    id="screenshot-required"
                    checked={draft.screenshot_required}
                    onCheckedChange={(v) => set("screenshot_required", v)}
                  />
                  <span className="text-sm text-slate-700">{draft.screenshot_required ? "Required" : "Optional"}</span>
                </div>
              </div>
            </div>

            <div className="mt-5 space-y-1.5">
              <Label htmlFor="instructions">Checkout instructions</Label>
              <Textarea
                id="instructions"
                rows={3}
                maxLength={1000}
                placeholder="e.g. Use Send Money and write your booking code as the reference."
                value={draft.instructions}
                onChange={(e) => set("instructions", e.target.value)}
                className="rounded-xl"
              />
            </div>
          </Section>

          <Section title="Default cancellation policy" description="Used for events without their own policy. Refund by time before the start: 48h+ · 24–48h · under 24h.">
            <div className="grid gap-3 md:grid-cols-3" role="radiogroup" aria-label="Default cancellation policy">
              {POLICIES.map((policy) => {
                const active = draft.default_cancellation_policy === policy.value;
                return (
                  <button
                    key={policy.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => set("default_cancellation_policy", policy.value)}
                    className={cn(
                      "rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      active ? "border-primary bg-primary/5" : "border-slate-200 hover:bg-slate-50",
                    )}
                  >
                    <span className="block text-sm font-semibold text-slate-900">{POLICY_LABEL[policy.value]}</span>
                    <span className="mt-0.5 block font-mono text-xs text-slate-500">{policy.rule}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-slate-500">Cancellations by an owner or admin, or a cancelled date, are always refunded 100%.</p>
          </Section>
        </>
      )}

      <Section
        title="Platform accounts"
        description={
          settings?.receiver_mode === "PLATFORM"
            ? "Customers currently pay these accounts."
            : "Only used when the receiver is set to “The platform”."
        }
      >
        <PaymentAccountsManager mode="platform" embedded />
      </Section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Building2 size={18} className="text-slate-400" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900">Owner account approvals</h2>
        </div>
        <OwnerAccountApprovals />
      </section>

      {dirty && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur md:left-[var(--sidebar-width,16rem)]">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            <p className="text-sm text-slate-600">You have unsaved changes.</p>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => settings && setDraft(toDraft(settings))} disabled={mutation.isPending}>
                Discard
              </Button>
              <Button onClick={save} disabled={mutation.isPending} className="gap-2 rounded-xl">
                <Save size={16} aria-hidden="true" /> {mutation.isPending ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
