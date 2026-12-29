import type { Metadata } from "next";
import PaymentResult, { getPaymentRefs } from "@/components/module/payment/PaymentResult";

export const metadata: Metadata = {
  title: "Payment successful",
  robots: { index: false, follow: false },
};

export default async function PaymentSuccessPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { bookingId, paymentId } = getPaymentRefs(await searchParams);
  return <PaymentResult variant="success" bookingId={bookingId} paymentId={paymentId} />;
}
