"use client";

/** C10: map view of the /event page — every matching event with a pin (same filters as the list). */
import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { MapPin, Star, X } from "lucide-react";
import OsmMap from "@/components/module/map/OsmMap";
import { getEventMapPins } from "@/components/services/discovery.service";
import type { IEventMapPin } from "@/types/discovery.types";
import { cn } from "@/lib/utils";

const price = (value: number) => (value > 0 ? `৳${value.toLocaleString("en-US")}` : "Free");

export default function EventMapView({ queryString }: { queryString: string }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["events", "map", queryString],
    queryFn: () => getEventMapPins(queryString),
    staleTime: 1000 * 60 * 5,
  });
  const pins: IEventMapPin[] = data?.data ?? [];
  const byId = new Map(pins.map((p) => [p.id, p]));

  if (isError) {
    return (
      <div role="alert" className="rounded-panel border border-dashed border-slate-300 bg-white p-10 text-center">
        <p className="text-lg font-bold text-slate-900">We couldn&apos;t load the map right now.</p>
        <button type="button" onClick={() => refetch()} className="mt-4 text-sm font-bold text-primary underline">
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1fr_18rem] gap-6">
      <div className="relative">
        {isLoading && <div className="absolute inset-0 z-50 rounded-card bg-white/60 animate-pulse" aria-hidden="true" />}
        <OsmMap
          pins={pins.map((p) => ({ id: p.id, lat: p.latitude, lng: p.longitude, label: p.title }))}
          selectedId={selectedId}
          onSelect={setSelectedId}
          defaultZoom={11}
          maxFitZoom={14}
          className="h-[32rem] border border-slate-100 shadow-sm"
          ariaLabel="Map of events. Use the pins or the list to see an event."
          renderPopup={(pin) => {
            const event = byId.get(pin.id);
            if (!event) return null;
            return (
              <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-2xl">
                <div className="relative h-24 bg-slate-100">
                  <Image src={event.image || "/placeholder.svg"} alt="" fill sizes="256px" className="object-cover" />
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    aria-label="Close"
                    className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-white/90 text-slate-700 shadow"
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </div>
                <div className="space-y-1.5 p-3">
                  {event.category && (
                    <span className="text-[10px] font-black uppercase tracking-widest text-primary">{event.category.name}</span>
                  )}
                  <p className="text-sm font-black leading-tight text-slate-900">{event.title}</p>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-black text-slate-900">{price(event.per_person_price)}</span>
                    {event.average_rating > 0 && (
                      <span className="inline-flex items-center gap-1 font-bold text-slate-700">
                        <Star size={11} className="fill-secondary text-secondary" aria-hidden="true" />
                        {event.average_rating.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <Link
                    href={`/event/${event.id}`}
                    className="mt-1 block rounded-full bg-primary py-2 text-center text-xs font-black uppercase tracking-widest text-white hover:bg-primary-dark"
                  >
                    View &amp; book
                  </Link>
                </div>
              </div>
            );
          }}
        />
      </div>

      <div className="rounded-panel border border-slate-100 bg-white p-4 shadow-sm">
        <h3 className="mb-3 px-1 text-xs font-black uppercase tracking-[0.15em] text-slate-500">
          {isLoading ? "Loading…" : `${pins.length} event${pins.length === 1 ? "" : "s"} on the map`}
        </h3>
        {!isLoading && pins.length === 0 && (
          <p className="px-1 text-sm text-slate-500">No events with a map pin match these filters.</p>
        )}
        <ul className="max-h-[28rem] space-y-1 overflow-y-auto">
          {pins.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => setSelectedId(p.id)}
                aria-pressed={selectedId === p.id}
                className={cn(
                  "flex w-full items-start gap-2 rounded-xl px-2 py-2 text-left transition-colors hover:bg-slate-50",
                  selectedId === p.id && "bg-primary/10",
                )}
              >
                <MapPin size={16} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold text-slate-900">{p.title}</span>
                  <span className="block truncate text-xs text-slate-500">
                    {p.location ?? "—"} · {price(p.per_person_price)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
