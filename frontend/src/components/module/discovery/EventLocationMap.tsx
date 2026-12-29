"use client";

/** C10: the event's pin on the details page, with links to OpenStreetMap. */
import { ExternalLink, MapPinned, Navigation } from "lucide-react";
import OsmMap, { osmDirectionsLink, osmLink } from "@/components/module/map/OsmMap";

export default function EventLocationMap({
  latitude,
  longitude,
  title,
  location,
}: {
  latitude: number;
  longitude: number;
  title: string;
  location?: string | null;
}) {
  return (
    <section className="bg-white p-6 md:p-8 rounded-panel border border-slate-100 shadow-sm space-y-4" aria-labelledby="event-map-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="event-map-heading" className="text-xs font-bold text-slate-500 uppercase tracking-[0.2em] flex items-center gap-2">
          <MapPinned size={14} className="text-primary" aria-hidden="true" /> Where you&apos;ll meet
        </h2>
        <div className="flex flex-wrap gap-2 text-xs font-bold">
          <a
            href={osmDirectionsLink(latitude, longitude)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 text-primary hover:bg-primary hover:text-white transition-colors"
          >
            <Navigation size={12} aria-hidden="true" /> Directions
          </a>
          <a
            href={osmLink(latitude, longitude)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-slate-700 hover:border-primary hover:text-primary transition-colors"
          >
            <ExternalLink size={12} aria-hidden="true" /> Open map
          </a>
        </div>
      </div>
      {location && <p className="text-sm font-medium text-slate-700">{location}</p>}
      <OsmMap
        pins={[{ id: "event", lat: latitude, lng: longitude, label: title }]}
        defaultZoom={14}
        className="h-72"
        ariaLabel={`Map showing the location of ${title}`}
      />
    </section>
  );
}
