import type { Metadata } from "next";
import EventDetails from "@/components/module/event/EventDetails";
import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import { getEventsById } from "../_actions";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  try {
    const res = (await getEventsById(id)) as { data?: { title?: string; description?: string | null; location?: string | null; images?: string[] } };
    const event = res?.data;
    if (!event?.title) return { title: "Event" };

    const description =
      (event.description || `Book ${event.title}${event.location ? ` in ${event.location}` : ""} on Eventora.`).slice(0, 160);
    const image = event.images?.[0];

    return {
      title: event.title,
      description,
      alternates: { canonical: `/event/${id}` },
      openGraph: {
        title: event.title,
        description,
        url: `/event/${id}`,
        type: "website",
        ...(image ? { images: [{ url: image, alt: event.title }] } : {}),
      },
      twitter: {
        card: image ? "summary_large_image" : "summary",
        title: event.title,
        description,
        ...(image ? { images: [image] } : {}),
      },
    };
  } catch {
    return { title: "Event" };
  }
}

export default async function EventDetailsPage({ params }: Params) {
  const { id } = await params;

  const queryClient = new QueryClient();

  await queryClient.prefetchQuery({
    queryKey: ["event", id],
    queryFn: () => getEventsById(id),
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <EventDetails id={id} />
    </HydrationBoundary>
  );
}
