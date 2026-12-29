"use client";

/** B1: "People who booked this also booked" on the event details page. */
import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import EventCard from "@/components/module/event/EventCard";
import { getSimilarEvents } from "@/components/services/discovery.service";
import { reasonLabel } from "./reasons";

export default function SimilarEvents({ eventId }: { eventId: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ["recommendations", "similar", eventId],
    queryFn: () => getSimilarEvents(eventId, 3),
    staleTime: 1000 * 60 * 10,
  });
  const events = data?.data ?? [];

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-96 rounded-panel bg-slate-100 animate-pulse" />
        ))}
      </div>
    );
  }
  if (events.length === 0) return null;

  return (
    <section aria-labelledby="similar-events-heading" className="space-y-8">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 text-secondary-dark font-black text-xs uppercase tracking-[0.3em]">
          <Sparkles size={14} aria-hidden="true" /> You may also like
        </div>
        <h2 id="similar-events-heading" className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
          People who booked this <span className="text-primary italic">also booked</span>
        </h2>
      </div>
      <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {events.map((event) => (
          <li key={event.id}>
            <EventCard event={event} badge={reasonLabel(event.recommendation.reasons, "Similar")} />
          </li>
        ))}
      </ul>
    </section>
  );
}
