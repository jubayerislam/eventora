"use client";

import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import Image from "next/image";
import {
  Ticket,
  MapPin,
  ShieldCheck,
  CreditCard,
  ChevronRight,
  ArrowLeft,
  CalendarDays,
  Clock,
  Smartphone,
  Undo2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createBookingAction } from "@/app/(withCommonLayout)/booking/_actions";
import { ICreateBookingPayload } from "@/types/booking.types";
import { getSlotById } from "@/components/services/slot.service";
import { formatDuration, formatSlotDateLong, formatSlotRange } from "@/lib/slotTime";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { getEventPaymentOptions } from "@/components/services/payment.service";
import { METHOD_STYLE } from "@/components/module/payment/paymentUi";
import { METHOD_LABEL, POLICY_LABEL, type PaymentMethod } from "@/types/payment.types";
import { useT } from "@/i18n/I18nProvider";

const formatBDT = (value: number) => value.toLocaleString("en-US");

const BookingForm = ({ defaultSlotId, defaultGuestCount }: { defaultSlotId: string; defaultGuestCount: number }) => {
  const router = useRouter();
  const t = useT();
  const [isRedirecting, setIsRedirecting] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["slot", defaultSlotId],
    queryFn: () => getSlotById(defaultSlotId),
  });

  const slot = data?.data;
  const event = slot?.event;
  const isPaid = (event?.per_person_price ?? 0) > 0;

  const { data: paymentOptions, isLoading: optionsLoading } = useQuery({
    queryKey: ["event-payment-options", event?.id],
    queryFn: () => getEventPaymentOptions(event!.id),
    select: (res) => res.data,
    enabled: !!event?.id && isPaid,
    staleTime: 60_000,
  });

  const qrMethods = paymentOptions?.qr_methods ?? [];
  const stripeEnabled = paymentOptions?.stripe_enabled ?? false;
  const availableMethods: PaymentMethod[] = [
    ...qrMethods.map((m) => m.method),
    ...(stripeEnabled ? (["STRIPE"] as const) : []),
  ];
  const [chosenMethod, setChosenMethod] = useState<PaymentMethod | null>(null);
  const paymentMethod: PaymentMethod | undefined = !isPaid
    ? undefined
    : chosenMethod && availableMethods.includes(chosenMethod)
      ? chosenMethod
      : availableMethods[0];
  const noPaymentMethod = isPaid && !optionsLoading && !!paymentOptions && availableMethods.length === 0;

  const { mutateAsync, isPending } = useMutation({
    mutationFn: (payload: ICreateBookingPayload) =>
      createBookingAction(payload),
  });

  const initialValues = useMemo(
    () => ({
      slot_id: defaultSlotId,
      seats: defaultGuestCount,
    }),
    [defaultSlotId, defaultGuestCount],
  );

  const form = useForm({
    defaultValues: initialValues,
    onSubmit: async ({ value }) => {
      const toastId = toast.loading(t("bk.creating"));
      try {
        const res = await mutateAsync(paymentMethod ? { ...value, payment_method: paymentMethod } : value);
        if (res.success === false) {
          const message =
            res.statusCode === 409
              ? res.message || t("bk.notEnough")
              : res.statusCode === 410
                ? t("bk.holdExpired")
                : res.message || t("bk.failed");
          toast.error(message, { id: toastId });
          return;
        }
        const checkoutUrl = res.data?.checkoutUrl;
        if (checkoutUrl) {
          toast.success(t("bk.held"), { id: toastId });
          setIsRedirecting(true);
          router.push(checkoutUrl);
          return;
        }
        const paymentUrl = res.data?.paymentUrl;
        if (!paymentUrl) {
          // Free event: the booking is already CONFIRMED, no payment step.
          toast.success(t("bk.confirmed"), { id: toastId });
          setIsRedirecting(true);
          router.push("/customer-dashboard/booking");
          return;
        }
        toast.success(t("bk.redirecting"), { id: toastId });
        setIsRedirecting(true);
        window.location.href = paymentUrl;
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : t("common.error");
        toast.error(message, { id: toastId });
      }
    },
  });

  if (isLoading) return <BookingSkeleton />;

  if (!slot || !event) {
    return (
      <div className="max-w-xl mx-auto py-20 px-6 text-center space-y-4">
        <h1 className="text-2xl font-black text-slate-900">{t("evd.notFound")}</h1>
        <p className="text-slate-600">
          {t("bk.notFoundText")}
        </p>
        <Button asChild className="rounded-full">
          <Link href="/event">{t("bk.browse")}</Link>
        </Button>
      </div>
    );
  }

  const remainingSeats = slot.bookable ? Math.max(0, slot.remaining_seats ?? 0) : 0;
  const soldOut = remainingSeats <= 0;
  const unitPrice = event.per_person_price || 0;

  const validateSeats = (value: number) => {
    if (!Number.isInteger(value) || value < 1) return t("bk.atLeastOne");
    if (value > remainingSeats)
      return remainingSeats === 1 ? t("bk.onlyOneLeft") : t("bk.onlyLeft", { n: remainingSeats });
    return undefined;
  };

  return (
    <div className="bg-slate-50/50 md:px-4">
      <div className="max-w-5xl mx-auto space-y-6">
        <Link
          href={`/event/${event.id}`}
          className="inline-flex items-center text-sm font-bold text-slate-600 hover:text-primary transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <ArrowLeft size={16} className="mr-2" aria-hidden="true" />
          {t("bk.back")}
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
          {/* LEFT: EVENT SUMMARY */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-3xl border border-slate-100 overflow-hidden shadow-sm">
              <div className="relative aspect-video bg-slate-100">
                <Image
                  src={event.images?.[0] || "/placeholder.svg"}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 40vw, 100vw"
                  className="object-cover"
                />
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <h1 className="text-xl font-black text-slate-900 leading-tight">{event.title}</h1>
                  {event.location && (
                    <p className="text-sm text-slate-600 flex items-center mt-1">
                      <MapPin size={14} className="mr-1 text-primary" aria-hidden="true" /> {event.location}
                    </p>
                  )}
                </div>

                <div className="rounded-2xl border border-primary/15 bg-primary/5 p-4 space-y-1.5">
                  <p className="flex items-center gap-2 text-sm font-black text-slate-900">
                    <CalendarDays size={15} className="text-primary" aria-hidden="true" />
                    {formatSlotDateLong(slot.start_at)}
                  </p>
                  <p className="flex items-center gap-2 text-sm font-medium text-slate-700">
                    <Clock size={15} className="text-primary" aria-hidden="true" />
                    {formatSlotRange(slot.start_at, slot.end_at)}
                    <span className="text-xs text-slate-500">({formatDuration(slot.start_at, slot.end_at)})</span>
                  </p>
                  <p className="text-[11px] text-slate-500">{t("bk.tz")}</p>
                </div>

                <dl className="pt-4 border-t border-slate-100 space-y-3">
                  <div className="flex justify-between text-sm font-medium">
                    <dt className="text-slate-600">{t("bk.pricePerSeat")}</dt>
                    <dd className="text-slate-900 font-bold">৳{formatBDT(unitPrice)}</dd>
                  </div>
                  <div className="flex justify-between text-sm font-medium">
                    <dt className="text-slate-600">{t("bk.availableSeats")}</dt>
                    <dd className={cn("font-bold", soldOut ? "text-red-600" : "text-secondary-dark")}>
                      {soldOut ? t("ev.soldOut") : remainingSeats}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="p-6 bg-primary/5 rounded-3xl border border-primary/10">
              <div className="flex items-start gap-3">
                <ShieldCheck className="text-primary mt-1 shrink-0" size={18} aria-hidden="true" />
                <div>
                  <p className="text-xs font-black uppercase tracking-wider text-primary">{t("evd.securePayment")}</p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {qrMethods.length > 0
                      ? t("bk.qrHelp", { methods: qrMethods.map((m) => m.label).join(", "), minutes: paymentOptions?.hold_minutes ?? 30 })
                      : t("bk.gatewayHelp")}
                  </p>
                </div>
              </div>
            </div>

            {isPaid && paymentOptions && (
              <div className="p-6 bg-white rounded-3xl border border-slate-100 shadow-sm">
                <div className="flex items-start gap-3">
                  <Undo2 className="text-slate-500 mt-1 shrink-0" size={18} aria-hidden="true" />
                  <div className="space-y-2 min-w-0">
                    <p className="text-xs font-black uppercase tracking-wider text-slate-700">
                      {t("bk.cancellation")} · {POLICY_LABEL[paymentOptions.cancellation_policy]}
                    </p>
                    <ul className="space-y-1">
                      {paymentOptions.cancellation_tiers.map((tier) => (
                        <li key={tier.label} className="flex justify-between gap-3 text-xs text-slate-600">
                          <span>{tier.label}</span>
                          <span className="font-bold text-slate-900">{t("bk.percentBack", { n: tier.percent })}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: BOOKING FORM */}
          <div className="lg:col-span-3">
            <div className="bg-white rounded-panel border border-slate-100 p-8 md:p-10 shadow-[0_20px_50px_-15px_rgba(0,0,0,0.03)]">
              <div className="mb-8">
                <h2 className="text-2xl font-black text-slate-900 tracking-tight">{t("bk.complete")}</h2>
                <p className="text-sm text-slate-600 font-medium">{t("bk.completeText")}</p>
              </div>

              {soldOut ? (
                <div role="alert" className="rounded-2xl border border-red-100 bg-red-50 p-6 text-center space-y-3">
                  <p className="font-bold text-red-700">
                    {slot.bookable ? t("bk.soldOutDate") : t("bk.notBookable")}
                  </p>
                  <Button asChild variant="outline" className="rounded-full">
                    <Link href={`/event/${event.id}`}>{t("bk.anotherDate")}</Link>
                  </Button>
                </div>
              ) : (
                <form
                  className="space-y-6"
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    form.handleSubmit();
                  }}
                >
                  <form.Field name="slot_id">
                    {(field) => <input type="hidden" name={field.name} value={field.state.value} />}
                  </form.Field>

                  <form.Field
                    name="seats"
                    validators={{
                      onChange: ({ value }) => validateSeats(Number(value)),
                      onSubmit: ({ value }) => validateSeats(Number(value)),
                    }}
                  >
                    {(field) => {
                      const error = field.state.meta.errors[0];
                      return (
                        <div className="space-y-3">
                          <div className="flex justify-between items-end gap-4">
                            <label htmlFor="booking-seats" className="text-sm font-bold text-slate-800">
                              {t("bk.seats")}
                            </label>
                            <span className="text-xs text-slate-500">{t("bk.maxN", { n: remainingSeats })}</span>
                          </div>
                          <div className="relative group">
                            <Ticket
                              className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary transition-colors"
                              size={18}
                              aria-hidden="true"
                            />
                            <Input
                              id="booking-seats"
                              name={field.name}
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={remainingSeats}
                              step={1}
                              className="pl-12 h-14 rounded-2xl border-slate-200 text-lg font-black"
                              value={String(field.state.value)}
                              onBlur={field.handleBlur}
                              onChange={(e) => field.handleChange(Number(e.target.value))}
                              disabled={isPending || isRedirecting}
                              aria-invalid={!!error}
                              aria-describedby={error ? "booking-seats-error" : undefined}
                            />
                          </div>
                          {error && (
                            <p id="booking-seats-error" role="alert" className="text-sm font-medium text-red-600">
                              {String(error)}
                            </p>
                          )}
                        </div>
                      );
                    }}
                  </form.Field>

                  {isPaid && (
                    <fieldset className="space-y-3" disabled={isPending || isRedirecting}>
                      <legend className="text-sm font-bold text-slate-800 mb-3">{t("bk.paymentMethod")}</legend>
                      {optionsLoading ? (
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          {[0, 1, 2].map((i) => (
                            <Skeleton key={i} className="h-16 rounded-2xl" />
                          ))}
                        </div>
                      ) : noPaymentMethod ? (
                        <p role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-800">
                          {t("bk.noPayment")}
                        </p>
                      ) : (
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="radiogroup" aria-label={t("bk.paymentMethod")}>
                          {availableMethods.map((method) => {
                            const selected = paymentMethod === method;
                            const style = METHOD_STYLE[method];
                            const Icon = method === "STRIPE" ? CreditCard : Smartphone;
                            return (
                              <button
                                key={method}
                                type="button"
                                role="radio"
                                aria-checked={selected}
                                onClick={() => setChosenMethod(method)}
                                className={cn(
                                  "flex flex-col items-start gap-1 rounded-2xl border bg-white px-4 py-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                  selected ? cn("ring-2", style.ring, style.soft) : "border-slate-200 hover:border-slate-300",
                                )}
                              >
                                <span className="flex items-center gap-2 text-sm font-black text-slate-900">
                                  <span className={cn("h-2.5 w-2.5 rounded-full", style.dot)} aria-hidden="true" />
                                  {method === "STRIPE" ? t("bk.card") : METHOD_LABEL[method]}
                                </span>
                                <span className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
                                  <Icon size={12} aria-hidden="true" />
                                  {method === "STRIPE" ? "Visa / Mastercard" : t("bk.scanQr")}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </fieldset>
                  )}

                  <form.Subscribe selector={(state) => [state.values.seats]}>
                    {([seats]) => {
                      const currentSeats = Number(seats) || 0;
                      const invalid = !!validateSeats(currentSeats);
                      const calculatedTotal = unitPrice * (invalid ? 0 : currentSeats);

                      return (
                        <div className="space-y-6">
                          <div className="p-6 rounded-2xl bg-slate-950 text-white relative overflow-hidden" aria-live="polite">
                            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 blur-[50px] rounded-full -mr-16 -mt-16" aria-hidden="true" />
                            <div className="relative z-10 space-y-4">
                              <div className="flex justify-between items-center border-b border-white/10 pb-3">
                                <div className="space-y-0.5">
                                  <p className="text-xs font-black uppercase tracking-[0.2em] text-slate-400">{t("bk.total")}</p>
                                  <p className="text-xs text-slate-300 font-medium">
                                    ৳{formatBDT(unitPrice)} × {currentSeats} {currentSeats === 1 ? t("bk.seat") : t("bk.seatsWord")}
                                  </p>
                                </div>
                                <CreditCard size={20} className="text-primary-light" aria-hidden="true" />
                              </div>
                              <p className="text-4xl font-black tracking-tighter text-white">৳{formatBDT(calculatedTotal)}</p>
                            </div>
                          </div>

                          <Button
                            type="submit"
                            disabled={isPending || isRedirecting || invalid || (isPaid && (optionsLoading || !paymentMethod))}
                            className="w-full h-16 rounded-2xl font-black text-sm uppercase tracking-[0.2em] shadow-xl shadow-primary/20 hover:bg-primary-dark transition-all duration-500 group"
                          >
                            {isPending || isRedirecting ? (
                              <span className="flex items-center gap-3">
                                <span className="h-4 w-4 border-2 border-white/30 border-t-white animate-spin rounded-full" aria-hidden="true" />
                                {isRedirecting ? t("bk.redirectingShort") : t("bk.processing")}
                              </span>
                            ) : (
                              <span className="flex items-center gap-2">
                                {isPaid ? t("bk.continuePay") : t("bk.confirm")} · ৳{formatBDT(calculatedTotal)}
                                <ChevronRight className="group-hover:translate-x-1 transition-transform" aria-hidden="true" />
                              </span>
                            )}
                          </Button>
                        </div>
                      );
                    }}
                  </form.Subscribe>

                  <p className="text-xs text-center text-slate-500">
                    {t("bk.agree")}{" "}
                    <Link href="/terms-and-conditions" className="font-semibold text-primary underline-offset-2 hover:underline">
                      {t("footer.terms")}
                    </Link>{" "}
                    {t("bk.and")}{" "}
                    <Link href="/refund-policy" className="font-semibold text-primary underline-offset-2 hover:underline">
                      {t("footer.refund")}
                    </Link>
                    {t("bk.agreeEnd")}
                  </p>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const BookingSkeleton = () => (
  <div className="max-w-5xl mx-auto py-12 px-4 space-y-6" role="status" aria-label="Loading booking">
    <Skeleton className="h-4 w-32" />
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
      <Skeleton className="lg:col-span-2 h-[400px] rounded-3xl" />
      <Skeleton className="lg:col-span-3 h-[500px] rounded-panel" />
    </div>
  </div>
);

export default BookingForm;
