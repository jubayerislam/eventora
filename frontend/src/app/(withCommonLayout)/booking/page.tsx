import Link from "next/link";
import { redirect } from "next/navigation";
import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import BookingForm from "@/components/module/booking/BookingForm";
import { getSlotByIdAction } from "@/components/services/slot.actions";
import { MAX_SEATS_PER_BOOKING } from "@/zod/booking.validation";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const firstValue = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.trim() ?? "";

/** Parse guests from the URL: integer 1..MAX, default 1 (never NaN). */
const parseGuestCount = (raw: string) => {
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(parsed, MAX_SEATS_PER_BOOKING);
};

const BookingUnavailable = ({ title, message }: { title: string; message: string }) => (
  <section className="bg-neutral-50 py-20">
    <div className="container-max px-6">
      <div className="mx-auto max-w-lg rounded-2xl border border-neutral-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-xl font-bold text-neutral-900">{title}</h1>
        <p className="mt-2 text-sm text-neutral-600">{message}</p>
        <Link
          href="/event"
          className="mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-primary px-6 text-sm font-semibold text-white hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          Browse events
        </Link>
      </div>
    </div>
  </section>
);

const BookingPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) => {
  const resolvedParams = await searchParams;

  const slotId = firstValue(resolvedParams.slot_id);
  const legacyEventId = firstValue(resolvedParams.event_id);
  const guestCount = parseGuestCount(firstValue(resolvedParams.guests) || firstValue(resolvedParams.no_of_guests));

  // Old links (/booking?event_id=…) — a date & time must be chosen on the event page first
  if (!slotId && legacyEventId && UUID_REGEX.test(legacyEventId)) {
    redirect(`/event/${legacyEventId}`);
  }

  if (!slotId || !UUID_REGEX.test(slotId)) {
    return (
      <BookingUnavailable
        title="No date selected"
        message="Please open an event, choose a date and time, then click “Book now”."
      />
    );
  }

  const slotResult = await getSlotByIdAction(slotId);

  if (!slotResult.success || !slotResult.data) {
    return (
      <BookingUnavailable
        title="Date not available"
        message={
          slotResult.success
            ? "This date is no longer available."
            : slotResult.statusCode === 404
              ? "This date does not exist or the event has been removed."
              : slotResult.message
        }
      />
    );
  }

  const queryClient = new QueryClient();
  // Seed the cache with the slot we already fetched (same key BookingForm uses).
  queryClient.setQueryData(["slot", slotId], slotResult);

  return (
    <section className="bg-neutral-50 py-12">
      <div className="container-max px-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <BookingForm defaultSlotId={slotId} defaultGuestCount={guestCount} />
        </HydrationBoundary>
      </div>
    </section>
  );
};

export default BookingPage;
