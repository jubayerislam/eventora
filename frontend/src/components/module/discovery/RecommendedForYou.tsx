"use client";

/** B1: "Recommended for you" on the home page (personal for logged-in customers, popular otherwise). */
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Sparkles } from "lucide-react";
import EventCard from "@/components/module/event/EventCard";
import { getForYou } from "@/components/services/discovery.service";
import { reasonLabel } from "./reasons";

export default function RecommendedForYou() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["recommendations", "for-you"],
    queryFn: () => getForYou(6),
    staleTime: 1000 * 60 * 5,
  });
  const result = data?.data;
  const events = result?.data ?? [];
  const personal = result?.strategy === "personal";

  if (isError || (!isLoading && events.length === 0)) return null;

  return (
    <section className="py-12 bg-white" aria-labelledby="for-you-heading">
      <div className="container-max px-6 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 text-secondary-dark font-black text-xs uppercase tracking-[0.3em]">
              <Sparkles size={14} aria-hidden="true" /> {personal ? "Picked for you" : "Trending in Cox's Bazar"}
            </div>
            <h2 id="for-you-heading" className="text-3xl md:text-5xl font-black text-slate-900 tracking-tight">
              {personal ? (
                <>
                  Recommended <span className="text-primary italic">for you.</span>
                </>
              ) : (
                <>
                  Most booked <span className="text-primary italic">this month.</span>
                </>
              )}
            </h2>
            <p className="text-sm text-slate-500 max-w-xl">
              {personal
                ? "Based on what you booked and what guests with similar trips loved."
                : "Log in and book an experience to get personal suggestions."}
            </p>
          </div>
          <Link
            href="/event"
            className="inline-flex items-center gap-2 text-sm font-black uppercase tracking-widest text-primary hover:text-primary-dark"
          >
            All events <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-96 rounded-panel bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {events.map((event) => (
              <li key={event.id}>
                <EventCard event={event} badge={reasonLabel(event.recommendation.reasons)} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
