import type { Metadata } from "next";
import PaymentResult, { getPaymentRefs } from "@/components/module/payment/PaymentResult";

export const metadata: Metadata = {
  title: "Payment failed",
  robots: { index: false, follow: false },
};

export default async function PaymentFailedPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { bookingId, paymentId } = getPaymentRefs(await searchParams);
  return <PaymentResult variant="failed" bookingId={bookingId} paymentId={paymentId} />;
}
