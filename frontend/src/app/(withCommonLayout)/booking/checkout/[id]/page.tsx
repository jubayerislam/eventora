import type { Metadata } from "next";
import QrCheckout from "@/components/module/payment/QrCheckout";

export const metadata: Metadata = { title: "Pay for your booking", robots: { index: false } };

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CheckoutPage = async ({ params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  return (
    <section className="bg-neutral-50 py-12">
      <div className="container-max px-6">
        {UUID_REGEX.test(id) ? (
          <QrCheckout bookingId={id} />
        ) : (
          <p className="mx-auto max-w-lg rounded-2xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-600">
            This payment link is not valid.
          </p>
        )}
      </div>
    </section>
  );
};

export default CheckoutPage;
