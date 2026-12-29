import Image from "next/image";
import Link from "next/link";
import { CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

type SearchParams = Record<string, string | string[] | undefined>;

const pick = (params: SearchParams, ...keys: string[]) => {
  for (const key of keys) {
    const raw = params[key];
    const value = Array.isArray(raw) ? raw[0] : raw;
    // Only display short, safe reference strings.
    if (value && /^[A-Za-z0-9_-]{1,64}$/.test(value)) return value;
  }
  return undefined;
};

export function getPaymentRefs(params: SearchParams) {
  return {
    bookingId: pick(params, "booking_id", "bookingId"),
    paymentId: pick(params, "payment_id", "paymentId"),
  };
}

interface PaymentResultProps {
  variant: "success" | "failed";
  bookingId?: string;
  paymentId?: string;
}

const shortRef = (id: string) => (id.length > 12 ? id.slice(-12).toUpperCase() : id.toUpperCase());

export default function PaymentResult({ variant, bookingId, paymentId }: PaymentResultProps) {
  const success = variant === "success";
  const bookingsHref = bookingId ? `/customer-dashboard/booking/${bookingId}` : "/customer-dashboard/booking";

  return (
    <div className="min-h-[100dvh] bg-slate-50 flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-xl bg-white rounded-panel border border-slate-100 shadow-xl p-8 md:p-12 text-center">
        <Image
          src={success ? "/module/payment/success.svg" : "/module/payment/failed.svg"}
          alt=""
          width={160}
          height={160}
          priority
          className="mx-auto mb-6 h-32 w-32 md:h-40 md:w-40"
        />

        <div className="flex items-center justify-center gap-2 mb-3">
          {success ? (
            <CheckCircle2 className="h-6 w-6 text-emerald-600" aria-hidden="true" />
          ) : (
            <XCircle className="h-6 w-6 text-red-600" aria-hidden="true" />
          )}
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-slate-900">
            {success ? "Payment successful" : "Payment failed"}
          </h1>
        </div>

        <p className="text-slate-600 leading-relaxed" role={success ? undefined : "alert"}>
          {success
            ? "Thank you! Your payment was received and your booking is being processed. You can follow its status in your bookings."
            : "Payment failed. You have not been charged. You can try again from your bookings, or contact us if the problem continues."}
        </p>

        {(bookingId || paymentId) && (
          <dl className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
            {bookingId && (
              <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4">
                <dt className="text-xs font-bold uppercase tracking-widest text-slate-500">Booking reference</dt>
                <dd className="mt-1 font-mono text-sm font-semibold text-slate-900 break-all" title={bookingId}>
                  #{shortRef(bookingId)}
                </dd>
              </div>
            )}
            {paymentId && (
              <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4">
                <dt className="text-xs font-bold uppercase tracking-widest text-slate-500">Payment reference</dt>
                <dd className="mt-1 font-mono text-sm font-semibold text-slate-900 break-all" title={paymentId}>
                  #{shortRef(paymentId)}
                </dd>
              </div>
            )}
          </dl>
        )}

        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          {success ? (
            <>
              <Button asChild className="w-full sm:w-auto rounded-full h-12 px-8 font-bold">
                <Link href={bookingsHref}>View my bookings</Link>
              </Button>
              <Button asChild variant="outline" className="w-full sm:w-auto rounded-full h-12 px-8 font-bold">
                <Link href="/event">Explore more events</Link>
              </Button>
            </>
          ) : (
            <>
              <Button asChild className="w-full sm:w-auto rounded-full h-12 px-8 font-bold">
                <Link href={bookingsHref}>Try again</Link>
              </Button>
              <Button asChild variant="outline" className="w-full sm:w-auto rounded-full h-12 px-8 font-bold">
                <Link href="/contact">Contact support</Link>
              </Button>
            </>
          )}
        </div>

        <p className="mt-6 text-sm text-slate-500">
          <Link href="/" className="font-semibold text-primary underline-offset-2 hover:underline">
            Back to home
          </Link>
        </p>
      </div>
    </div>
  );
}
