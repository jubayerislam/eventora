"use client";

import Image from "next/image";
import Link from "next/link";
import { MapPin, Ticket, ChevronRight, Star, CalendarDays, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IEvent } from "@/types/event.types";
import { formatSlotShort } from "@/lib/slotTime";
import { useT } from "@/i18n/I18nProvider";

interface EventCardProps {
  event: IEvent;
  /** B1: e.g. "Guests also booked" on recommendation lists */
  badge?: string;
}

export default function EventCard({ event, badge }: EventCardProps) {
  const remaining = event.upcoming_remaining_seats ?? event.remaining_seats;
  const soldOut = remaining <= 0;
  const noDates = event.upcoming_slots === 0;
  const rating = Number(event.average_rating) || 0;
  const t = useT();

  return (
    // Outer element is an <article>; the title link is "stretched" over the card
    // so the "Book Now" link is not nested inside another <a>.
    <article className="group relative h-full bg-white rounded-panel border border-slate-100 transition-all duration-500 hover:-translate-y-2 hover:shadow-[0_40px_80px_-20px_rgba(0,0,0,0.1)] focus-within:ring-2 focus-within:ring-primary">
      <div className="relative aspect-[16/10] overflow-hidden m-3 rounded-card bg-slate-100">
        <Image
          src={event.images?.[0] || "/placeholder.svg"}
          alt=""
          fill
          sizes="(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw"
          className="object-cover transition-transform duration-700 group-hover:scale-105"
        />
        <div className="absolute top-4 left-4 flex gap-2">
          <div className="bg-white/90 backdrop-blur-md px-3 py-1.5 rounded-xl flex items-center gap-1.5 shadow-sm">
            {rating > 0 ? (
              <>
                <Star size={12} className="text-secondary fill-secondary" aria-hidden="true" />
                <span className="text-xs font-black">
                  <span className="sr-only">{t("ev.rated")} </span>
                  {rating.toFixed(1)}
                </span>
              </>
            ) : (
              <span className="text-xs font-black text-primary">{t("ev.new")}</span>
            )}
          </div>
          {soldOut && (
            <span className="bg-red-600 text-white px-3 py-1.5 rounded-xl text-xs font-black">
              {noDates ? t("ev.noDates") : t("ev.soldOut")}
            </span>
          )}
        </div>
        {(event.category || badge) && (
          <div className="absolute bottom-4 left-4 right-4 flex flex-wrap gap-2">
            {event.category && (
              <span className="bg-slate-900/80 backdrop-blur-md text-white px-3 py-1 rounded-xl text-[11px] font-black uppercase tracking-wider">
                {event.category.name}
              </span>
            )}
            {badge && (
              <span className="bg-secondary text-white px-3 py-1 rounded-xl text-[11px] font-black inline-flex items-center gap-1">
                <Sparkles size={11} aria-hidden="true" /> {badge}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="px-6 pb-6 space-y-5">
        <div className="space-y-2">
          {event.location && (
            <div className="flex items-center gap-1 text-primary">
              <MapPin size={12} aria-hidden="true" />
              <span className="text-xs font-bold uppercase tracking-[0.15em]">{event.location}</span>
            </div>
          )}
          <h3 className="text-xl min-h-12 font-black text-slate-900 tracking-tight leading-tight group-hover:text-primary transition-colors">
            <Link
              href={`/event/${event.id}`}
              className="after:absolute after:inset-0 after:rounded-panel after:content-[''] focus-visible:outline-none"
            >
              {event.title}
            </Link>
          </h3>
          {event.owner?.business_name && (
            <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">
              {t("ev.hostedBy")} <span className="text-slate-900">{event.owner.business_name}</span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs font-medium border-y border-slate-100 py-3">
          <div className="flex items-center gap-1.5 text-slate-700">
            <CalendarDays size={14} className="text-primary" aria-hidden="true" />
            {event.next_slot_at ? (
              <span>
                <span className="text-slate-500">{t("ev.next")}</span>{" "}
                <span className="font-bold">{formatSlotShort(event.next_slot_at)}</span>
              </span>
            ) : (
              <span className="text-slate-500">{t("ev.noUpcoming")}</span>
            )}
          </div>
          <div className={`flex items-center gap-1.5 ${soldOut ? "text-red-600" : "text-primary"}`}>
            <Ticket size={14} aria-hidden="true" />
            {soldOut ? t("ev.noSeats") : t("ev.seatsOpen", { n: remaining })}
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          <div>
            <span className="block text-xs font-bold text-slate-500 uppercase tracking-[0.15em] mb-0.5">{t("ev.from")}</span>
            {event.per_person_price > 0 ? (
              <>
                <span className="text-2xl font-black text-slate-900">৳{event.per_person_price.toLocaleString("en-US")}</span>
                <span className="text-xs font-bold text-slate-500"> {t("ev.perPerson")}</span>
              </>
            ) : (
              <span className="text-2xl font-black text-emerald-700">{t("ev.free")}</span>
            )}
          </div>
          {soldOut ? (
            <span className="relative z-10 h-11 px-6 inline-flex items-center rounded-full bg-slate-100 text-slate-500 font-black text-xs uppercase tracking-widest">
              {noDates ? t("ev.comingSoon") : t("ev.soldOut")}
            </span>
          ) : (
            <Button
              asChild
              variant="secondary"
              className="relative z-10 h-11 px-6 rounded-full hover:bg-primary hover:text-primary-foreground transition-all font-black text-xs uppercase tracking-widest group/btn"
            >
              <Link href={`/event/${event.id}#reserve-heading`} aria-label={t("ev.chooseDateFor", { title: event.title })}>
                {t("nav.bookNow")}
                <ChevronRight size={14} className="opacity-60 group-hover/btn:translate-x-0.5 transition-transform" aria-hidden="true" />
              </Link>
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
