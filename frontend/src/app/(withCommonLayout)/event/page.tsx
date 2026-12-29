import type { Metadata } from "next";
import { Suspense } from "react";
import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import { getEvents } from "./_actions";
import EventList from "@/components/module/event/EventList";
import EventBanner from "@/components/module/event/EventBanner";
import { EventListLoading } from "./loading";

export const metadata: Metadata = {
  title: "Events",
  description: "Browse and book tours, water sports and local experiences in Cox's Bazar.",
  alternates: { canonical: "/event" },
};

const isValidPositiveInt = (value: string) => /^[1-9]\d{0,3}$/.test(value);

const EVENT_ALLOWED_QUERY_KEYS = new Set([
  "page",
  "limit",
  "sortBy",
  "sortOrder",
  "searchTerm",
  // A4 filters
  "category",
  "tags",
  "minPrice",
  "maxPrice",
  "location",
  "minRating",
  "dateFrom",
  "dateTo",
  "available",
]);

const EventPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) => {
  const queryParamsObjects = await searchParams;

  const normalizedQueryParams = new URLSearchParams();

  Object.keys(queryParamsObjects).forEach((key) => {
    if (!EVENT_ALLOWED_QUERY_KEYS.has(key)) {
      return;
    }

    const rawValue = queryParamsObjects[key];
    if (rawValue === undefined) {
      return;
    }

    if ((key === "page" || key === "limit")) {
      const single = (Array.isArray(rawValue) ? rawValue[0] : rawValue)?.trim();
      if (single && isValidPositiveInt(single)) normalizedQueryParams.set(key, single);
      return;
    }

    if (Array.isArray(rawValue)) {
      rawValue.forEach((value) => {
        const normalizedValue = value.trim();
        if (normalizedValue) {
          normalizedQueryParams.append(key, normalizedValue);
        }
      });
      return;
    }

    const normalizedValue = rawValue.trim();
    if (normalizedValue) {
      normalizedQueryParams.set(key, normalizedValue);
    }
  });

  const queryString = normalizedQueryParams.toString();
  const queryClient = new QueryClient()

  await queryClient.prefetchQuery({
    queryKey: ["events", queryString],
    queryFn: () => getEvents(queryString),
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 20,
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      {/* EventBanner / EventList read useSearchParams(), so they need a Suspense boundary. */}
      <Suspense fallback={null}>
        <EventBanner />
      </Suspense>
      <Suspense fallback={<div className="container-max px-6 py-12"><EventListLoading /></div>}>
        <EventList initialQueryString={queryString} />
      </Suspense>
    </HydrationBoundary>
  );
};

export default EventPage;