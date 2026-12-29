"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  Hourglass,
  Info,
  Loader2,
  MapPin,
  ShieldCheck,
  Smartphone,
  Upload,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiRequestError } from "@/lib/api/unwrap";
import { getPaymentInstructions, initiateCardPayment, submitPayment } from "@/components/services/payment.service";
import { formatSlotDateLong, formatSlotRange } from "@/lib/slotTime";
import { IMAGE_ACCEPT } from "@/lib/fileValidation";
import { cn } from "@/lib/utils";
import { ACCOUNT_TYPE_LABEL, METHOD_LABEL, POLICY_LABEL, type IPaymentInstructions, type QrMethod } from "@/types/payment.types";
import { CopyButton, METHOD_STYLE, QrImage, SaveQrButton, formatCountdown, useCountdown } from "./paymentUi";

const BD_MOBILE = /^(?:\+?88)?01[3-9]\d{8,9}$/;
const TRX_ID = /^(?=.*\d)[A-Z0-9]{6,20}$/;
const MAX_SCREENSHOT_BYTES = 1024 * 1024;
const formatBDT = (value: number) => value.toLocaleString("en-US");

type Choice = QrMethod | "CARD";

/** Customer checkout for bKash / Nagad / Rocket (A2): QR + number + reference, countdown and the TrxID form. */
export default function QrCheckout({ bookingId }: { bookingId: string }) {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["payment-instructions", bookingId],
    queryFn: () => getPaymentInstructions(bookingId),
    retry: false,
    refetchInterval: (query) => (query.state.data?.data?.booking.status === "PAYMENT_SUBMITTED" ? 20_000 : false),
  });

  if (isLoading) return <CheckoutSkeleton />;

  if (isError) {
    const status = error instanceof ApiRequestError ? error.statusCode : undefined;
    return (
      <StateCard
        tone={status === 410 ? "amber" : "rose"}
        icon={status === 410 ? Hourglass : AlertTriangle}
        title={status === 410 ? "Payment time is over" : status === 404 ? "Booking not found" : "Something went wrong"}
        text={error instanceof Error ? error.message : "Please try again."}
        action={
          status === 410 ? (
            <Button asChild className="rounded-xl"><Link href="/event">Book again</Link></Button>
          ) : (
            <Button variant="outline" className="rounded-xl" onClick={() => refetch()}>Try again</Button>
          )
        }
      />
    );
  }

  const info = data?.data;
  if (!info) return null;
  return <CheckoutBody info={info} />;
}

function CheckoutBody({ info }: { info: IPaymentInstructions }) {
  const queryClient = useQueryClient();
  const booking = info.booking;
  const msLeft = useCountdown(booking.status === "PENDING" ? info.expires_at : null, info.server_time);
  const expired = msLeft !== null && msLeft <= 0;
  const firstChoice: Choice =
    (info.methods.find((m) => m.method === info.preferred_method)?.method ?? info.methods[0]?.method) || (info.stripe_enabled ? "CARD" : "BKASH");
  const [choice, setChoice] = React.useState<Choice>(firstChoice);
  const selected = info.methods.find((m) => m.method === choice);
  const lastSubmission = info.submissions[0];

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["payment-instructions", booking.id] });

  React.useEffect(() => {
    if (expired) {
      const id = window.setTimeout(refresh, 1500);
      return () => window.clearTimeout(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expired]);

  const card = useMutation({
    mutationFn: () => initiateCardPayment(booking.id),
    onSuccess: (res) => {
      if (res.data.paymentUrl) window.location.href = res.data.paymentUrl;
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not start card payment"),
  });

  // ---- terminal / waiting states ----
  if (booking.status === "CONFIRMED" || booking.status === "COMPLETED") {
    return (
      <StateCard
        tone="emerald"
        icon={CheckCircle2}
        title="Payment confirmed. You're booked!"
        text={`${booking.event.title} · ${formatSlotDateLong(booking.slot.start_at)}`}
        action={<Button asChild className="rounded-xl"><Link href={`/customer-dashboard/booking/${booking.id}`}>View booking</Link></Button>}
      />
    );
  }
  if (booking.status === "CANCELLED") {
    return (
      <StateCard
        tone="amber"
        icon={Hourglass}
        title="This booking is no longer active"
        text="The payment time ran out or the booking was cancelled, so the seats were released."
        action={<Button asChild className="rounded-xl"><Link href={`/event/${booking.event.id}`}>Book again</Link></Button>}
      />
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link
        href="/customer-dashboard/booking"
        className="inline-flex items-center rounded-sm text-sm font-bold text-slate-600 transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <ArrowLeft size={16} className="mr-2" aria-hidden="true" /> My bookings
      </Link>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-5">
        {/* LEFT: summary */}
        <aside className="space-y-6 lg:col-span-2">
          <div className="overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
            <div className="relative aspect-video bg-slate-100">
              <Image src={booking.event.image || "/placeholder.svg"} alt="" fill sizes="(min-width: 1024px) 40vw, 100vw" className="object-cover" />
            </div>
            <div className="space-y-4 p-6">
              <div>
                <h1 className="text-xl font-black leading-tight text-slate-900">{booking.event.title}</h1>
                {booking.event.location && (
                  <p className="mt-1 flex items-center text-sm text-slate-600">
                    <MapPin size={14} className="mr-1 text-primary" aria-hidden="true" /> {booking.event.location}
                  </p>
                )}
              </div>
              <div className="space-y-1.5 rounded-2xl border border-primary/15 bg-primary/5 p-4">
                <p className="flex items-center gap-2 text-sm font-black text-slate-900">
                  <CalendarDays size={15} className="text-primary" aria-hidden="true" /> {formatSlotDateLong(booking.slot.start_at)}
                </p>
                <p className="flex items-center gap-2 text-sm font-medium text-slate-700">
                  <Clock size={15} className="text-primary" aria-hidden="true" /> {formatSlotRange(booking.slot.start_at, booking.slot.end_at)}
                </p>
              </div>
              <dl className="space-y-3 border-t border-slate-100 pt-4 text-sm">
                <div className="flex justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-600"><Users size={14} aria-hidden="true" /> Guests</dt>
                  <dd className="font-bold text-slate-900">{booking.seats}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Total to pay</dt>
                  <dd className="text-lg font-black text-slate-900">৳{formatBDT(info.amount)}</dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-sm">
            <p className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-500">
              <ShieldCheck size={15} className="text-primary" aria-hidden="true" /> {POLICY_LABEL[info.cancellation_policy]} cancellation
            </p>
            <ul className="mt-3 space-y-1.5 text-sm">
              {info.cancellation_tiers.map((tier) => (
                <li key={tier.label} className="flex justify-between gap-3">
                  <span className="text-slate-600">{tier.label}</span>
                  <span className="font-semibold tabular-nums text-slate-900">{tier.percent}% back</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {/* RIGHT: payment */}
        <section className="space-y-6 lg:col-span-3">
          {booking.status === "PAYMENT_SUBMITTED" ? (
            <div className="rounded-panel border border-sky-200 bg-white p-8 shadow-sm" role="status">
              <div className="flex items-start gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-sky-600">
                  <Loader2 size={22} className="animate-spin" aria-hidden="true" />
                </span>
                <div className="space-y-1">
                  <h2 className="text-xl font-black text-slate-900">Payment submitted, verifying…</h2>
                  <p className="text-sm text-slate-600">
                    The organiser is checking your TrxID. You&apos;ll see the booking as confirmed as soon as it&apos;s verified. This page
                    refreshes automatically.
                  </p>
                </div>
              </div>
              {lastSubmission && (
                <dl className="mt-6 grid gap-3 rounded-2xl bg-slate-50 p-4 text-sm sm:grid-cols-3">
                  <div><dt className="text-xs text-slate-500">Method</dt><dd className="font-semibold">{METHOD_LABEL[lastSubmission.method]}</dd></div>
                  <div><dt className="text-xs text-slate-500">TrxID</dt><dd className="font-mono font-semibold">{lastSubmission.trx_id}</dd></div>
                  <div><dt className="text-xs text-slate-500">Sent from</dt><dd className="font-mono font-semibold">{lastSubmission.sender_number}</dd></div>
                </dl>
              )}
              <Button asChild variant="outline" className="mt-6 rounded-xl">
                <Link href={`/customer-dashboard/booking/${booking.id}`}>View booking</Link>
              </Button>
            </div>
          ) : (
            <div className="space-y-6 rounded-panel border border-slate-100 bg-white p-6 shadow-[0_20px_50px_-15px_rgba(0,0,0,0.03)] md:p-8">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h2 className="text-2xl font-black tracking-tight text-slate-900">Pay for your booking</h2>
                  <p className="text-sm font-medium text-slate-600">Pay the exact amount, then enter the TrxID from the SMS.</p>
                </div>
                {msLeft !== null && (
                  <div
                    className={cn(
                      "flex shrink-0 items-center gap-2 rounded-2xl border px-4 py-2",
                      expired ? "border-rose-200 bg-rose-50 text-rose-700" : msLeft < 5 * 60_000 ? "border-amber-200 bg-amber-50 text-amber-800" : "border-slate-200 bg-slate-50 text-slate-700",
                    )}
                    role="timer"
                    aria-live="off"
                    aria-label="Time left to pay"
                  >
                    <Hourglass size={16} aria-hidden="true" />
                    <span className="text-xs font-medium">Seats held for</span>
                    <span className="font-mono text-lg font-black tabular-nums">{formatCountdown(msLeft)}</span>
                  </div>
                )}
              </div>

              {lastSubmission?.status === "REJECTED" && !expired && (
                <div role="alert" className="flex gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
                  <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <p>
                    Your last payment (TrxID <span className="font-mono font-semibold">{lastSubmission.trx_id}</span>) was not accepted
                    {lastSubmission.reject_reason ? `: ${lastSubmission.reject_reason}` : ""}. Please check and submit the correct TrxID.
                  </p>
                </div>
              )}

              {expired ? (
                <div role="alert" className="space-y-3 rounded-2xl border border-rose-100 bg-rose-50 p-6 text-center">
                  <p className="font-bold text-rose-700">The payment time is over. The seats are being released.</p>
                  <Button asChild variant="outline" className="rounded-full"><Link href={`/event/${booking.event.id}`}>Book again</Link></Button>
                </div>
              ) : (
                <>
                  {/* method choice */}
                  <div role="tablist" aria-label="Payment method" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {info.methods.map((m) => (
                      <MethodTab key={m.method} active={choice === m.method} onClick={() => setChoice(m.method)} method={m.method} />
                    ))}
                    {info.stripe_enabled && (
                      <button
                        type="button"
                        role="tab"
                        aria-selected={choice === "CARD"}
                        onClick={() => setChoice("CARD")}
                        className={cn(
                          "flex h-14 items-center justify-center gap-2 rounded-2xl border text-sm font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                          choice === "CARD" ? "border-indigo-500 bg-indigo-50 text-indigo-700 ring-2 ring-indigo-400/40" : "border-slate-200 text-slate-700 hover:bg-slate-50",
                        )}
                      >
                        <CreditCard size={16} aria-hidden="true" /> Card
                      </button>
                    )}
                  </div>

                  {info.methods.length === 0 && !info.stripe_enabled && (
                    <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-800">
                      The organiser has no active payment account right now. Please try again later or contact support.
                    </p>
                  )}

                  {choice === "CARD" ? (
                    <div className="space-y-4 rounded-2xl border border-slate-200 p-6">
                      <p className="text-sm text-slate-600">
                        Pay ৳{formatBDT(info.amount)} securely by card on Stripe. Card details are never stored by Eventora.
                      </p>
                      <Button onClick={() => card.mutate()} disabled={card.isPending} className="h-12 w-full gap-2 rounded-2xl font-bold">
                        {card.isPending ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <CreditCard size={16} aria-hidden="true" />}
                        Pay ৳{formatBDT(info.amount)} by card
                      </Button>
                    </div>
                  ) : selected ? (
                    <>
                      <PaymentPanel info={info} method={selected} />
                      <TrxForm
                        info={info}
                        method={selected.method}
                        onSubmitted={() => {
                          refresh();
                          queryClient.invalidateQueries({ queryKey: ["bookings"] });
                        }}
                      />
                    </>
                  ) : null}
                </>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function MethodTab({ method, active, onClick }: { method: QrMethod; active: boolean; onClick: () => void }) {
  const style = METHOD_STYLE[method];
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "flex h-14 items-center justify-center gap-2 rounded-2xl border text-sm font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        active ? cn("ring-2", style.ring, style.soft, style.text) : "border-slate-200 text-slate-700 hover:bg-slate-50",
      )}
    >
      <span className={cn("h-2.5 w-2.5 rounded-full", style.dot)} aria-hidden="true" />
      {METHOD_LABEL[method]}
    </button>
  );
}

function PaymentPanel({ info, method }: { info: IPaymentInstructions; method: IPaymentInstructions["methods"][number] }) {
  const account = method.account;
  const style = METHOD_STYLE[method.method];
  return (
    <div className={cn("grid gap-6 rounded-2xl border p-5 md:grid-cols-[220px_1fr]", style.soft, "border-slate-200")}>
      <div className="flex flex-col items-center gap-3">
        <QrImage
          src={account.qr_image_url}
          alt={`${method.label} QR code for ${account.holder_name}`}
          className="aspect-square w-full max-w-[220px] border border-slate-200 p-2 shadow-sm"
        />
        <SaveQrButton src={account.qr_image_url} fileName={`eventora-${method.method.toLowerCase()}-qr-${info.reference}`} className="w-full" />
        <p className="flex items-start gap-1.5 text-center text-[11px] leading-snug text-slate-500 md:hidden">
          <Smartphone size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
          On this phone? Save the QR, then in the app choose Scan QR → gallery. Or copy the number.
        </p>
      </div>

      <div className="space-y-4">
        <dl className="divide-y divide-slate-200/70 rounded-xl border border-slate-200 bg-white">
          <Row label={`${method.label} number`} hint={`${ACCOUNT_TYPE_LABEL[account.account_type]} · ${account.holder_name}`}>
            <span className="font-mono text-base font-bold tracking-wide text-slate-900">{account.number}</span>
            <CopyButton value={account.number} label="Number" />
          </Row>
          <Row label="Amount">
            <span className="text-base font-black tabular-nums text-slate-900">৳{formatBDT(info.amount)}</span>
            <CopyButton value={String(info.amount)} label="Amount" />
          </Row>
          <Row label="Reference" hint="Write this in the reference field">
            <span className="font-mono text-base font-black tracking-wider text-primary">{info.reference}</span>
            <CopyButton value={info.reference} label="Reference" />
          </Row>
        </dl>

        <ol className="space-y-2 text-sm text-slate-700">
          {method.steps.map((step, i) => (
            <li key={i} className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-slate-700 ring-1 ring-slate-200">
                {i + 1}
              </span>
              <span className="pt-0.5">{step}</span>
            </li>
          ))}
        </ol>

        {account.account_type === "PERSONAL" && (
          <p className="text-[11px] text-slate-500">This is a personal account: use Send Money (not Payment).</p>
        )}
        {info.instructions && (
          <p className="flex gap-2 rounded-xl bg-white p-3 text-xs text-slate-600 ring-1 ring-slate-200">
            <Info size={14} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" /> {info.instructions}
          </p>
        )}
      </div>
    </div>
  );
}

const Row = ({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) => (
  <div className="flex items-center justify-between gap-3 px-4 py-3">
    <div className="min-w-0">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      {hint && <p className="truncate text-[11px] text-slate-400">{hint}</p>}
    </div>
    <dd className="flex items-center gap-2">{children}</dd>
  </div>
);

function TrxForm({ info, method, onSubmitted }: { info: IPaymentInstructions; method: QrMethod; onSubmitted: () => void }) {
  const [trx, setTrx] = React.useState("");
  const [sender, setSender] = React.useState("");
  const [file, setFile] = React.useState<File | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  const mutation = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      fd.append("method", method);
      fd.append("trx_id", trx.replace(/[\s-]+/g, "").toUpperCase());
      fd.append("sender_number", sender.trim());
      if (file) fd.append("screenshot", file);
      return submitPayment(info.booking.id, fd);
    },
    onSuccess: () => {
      toast.success("Payment submitted. The organiser will verify it shortly.");
      onSubmitted();
    },
    onError: (e) => {
      const status = e instanceof ApiRequestError ? e.statusCode : undefined;
      const message = e instanceof Error ? e.message : "Could not submit the payment";
      if (status === 409 && /TrxID/i.test(message)) setErrors({ trx: message });
      toast.error(message);
      if (status === 410) onSubmitted();
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    const normalized = trx.replace(/[\s-]+/g, "").toUpperCase();
    if (!TRX_ID.test(normalized)) next.trx = "Enter the TrxID from your payment SMS (letters and digits, e.g. 9AB7C6D5E4)";
    if (!BD_MOBILE.test(sender.replace(/[\s-]/g, ""))) next.sender = "Enter the number you paid from (01XXXXXXXXX)";
    if (info.screenshot_required && !file) next.file = "A screenshot of the payment is required";
    setErrors(next);
    if (Object.keys(next).length === 0) mutation.mutate();
  };

  const pick = (f?: File) => {
    if (!f) return;
    if (!IMAGE_ACCEPT.split(",").includes(f.type)) return setErrors((e) => ({ ...e, file: "Use a JPG, PNG or WEBP image" }));
    if (f.size > MAX_SCREENSHOT_BYTES) return setErrors((e) => ({ ...e, file: "The screenshot must be 1 MB or smaller" }));
    setErrors((e) => ({ ...e, file: "" }));
    setFile(f);
  };

  return (
    <form className="space-y-4 border-t border-slate-100 pt-6" onSubmit={submit} noValidate>
      <div>
        <h3 className="text-base font-black text-slate-900">After paying</h3>
        <p className="text-sm text-slate-600">Enter the details from the {METHOD_LABEL[method]} confirmation SMS.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="trx-id">Transaction ID (TrxID)</Label>
          <Input
            id="trx-id"
            value={trx}
            onChange={(e) => setTrx(e.target.value)}
            placeholder="e.g. 9AB7C6D5E4"
            autoComplete="off"
            className="h-12 rounded-xl font-mono uppercase tracking-wider"
            aria-invalid={Boolean(errors.trx)}
            aria-describedby={errors.trx ? "trx-id-error" : undefined}
          />
          {errors.trx && <p id="trx-id-error" role="alert" className="text-xs font-medium text-rose-600">{errors.trx}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sender-number">Paid from (your number)</Label>
          <Input
            id="sender-number"
            value={sender}
            onChange={(e) => setSender(e.target.value)}
            inputMode="tel"
            placeholder="01XXXXXXXXX"
            autoComplete="tel"
            className="h-12 rounded-xl font-mono"
            aria-invalid={Boolean(errors.sender)}
            aria-describedby={errors.sender ? "sender-number-error" : undefined}
          />
          {errors.sender && <p id="sender-number-error" role="alert" className="text-xs font-medium text-rose-600">{errors.sender}</p>}
        </div>
      </div>
      <div className="space-y-1.5">
        <span className="text-sm font-medium text-slate-800">
          Screenshot {info.screenshot_required ? <span className="text-rose-600">(required)</span> : <span className="text-slate-400">(optional)</span>}
        </span>
        <label
          htmlFor="payment-screenshot"
          className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 px-4 py-3 text-sm text-slate-600 hover:bg-slate-50 focus-within:ring-2 focus-within:ring-primary"
        >
          <Upload size={16} aria-hidden="true" />
          <span className="truncate">{file ? file.name : "Upload the payment confirmation screen (max 1 MB)"}</span>
          <input id="payment-screenshot" type="file" accept={IMAGE_ACCEPT} className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
        </label>
        {errors.file && <p role="alert" className="text-xs font-medium text-rose-600">{errors.file}</p>}
      </div>
      <Button
        type="submit"
        disabled={mutation.isPending}
        className="h-14 w-full rounded-2xl text-sm font-black uppercase tracking-[0.15em] shadow-xl shadow-primary/20"
      >
        {mutation.isPending ? (
          <span className="flex items-center gap-2"><Loader2 size={16} className="animate-spin" aria-hidden="true" /> Submitting…</span>
        ) : (
          "I have paid · submit TrxID"
        )}
      </Button>
      <p className="text-center text-xs text-slate-500">Each TrxID can be used only once. Your ticket is issued after the organiser confirms the payment.</p>
    </form>
  );
}

function StateCard({
  tone,
  icon: Icon,
  title,
  text,
  action,
}: {
  tone: "emerald" | "amber" | "rose";
  icon: typeof CheckCircle2;
  title: string;
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <span
        className={cn(
          "mx-auto flex h-14 w-14 items-center justify-center rounded-full",
          tone === "emerald" && "bg-emerald-50 text-emerald-600",
          tone === "amber" && "bg-amber-50 text-amber-600",
          tone === "rose" && "bg-rose-50 text-rose-600",
        )}
      >
        <Icon size={26} aria-hidden="true" />
      </span>
      <h1 className="mt-4 text-xl font-black text-slate-900">{title}</h1>
      <p className="mt-2 text-sm text-slate-600">{text}</p>
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}

const CheckoutSkeleton = () => (
  <div className="mx-auto max-w-6xl space-y-6" role="status" aria-label="Loading payment details">
    <Skeleton className="h-4 w-32" />
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-5">
      <Skeleton className="h-[420px] rounded-3xl lg:col-span-2" />
      <Skeleton className="h-[560px] rounded-panel lg:col-span-3" />
    </div>
  </div>
);
