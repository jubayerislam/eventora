"use client";

import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, CalendarClock, CheckCircle2, Download, MapPin, Printer, ShieldCheck, Ticket, Users, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/module/payment/paymentUi";
import { formatDhakaDate } from "@/components/DashboardCommonFile/statusStyles";
import { cn } from "@/lib/utils";
import type { ITicket } from "@/types/ticket.types";
import { TicketQr, downloadTicketPng } from "./TicketQr";

const dateFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", weekday: "long", day: "numeric", month: "long", year: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Dhaka", hour: "numeric", minute: "2-digit", hour12: true });

type TicketState = { tone: "emerald" | "sky" | "slate" | "rose"; title: string; detail: string };

const ticketState = (ticket: ITicket, now = Date.now()): TicketState => {
  if (ticket.checked_in_at) {
    return { tone: "emerald", title: "Checked in", detail: `Welcomed at ${formatDhakaDate(ticket.checked_in_at, { dateStyle: "medium", timeStyle: "short" })}` };
  }
  if (ticket.slot.status === "CANCELLED") return { tone: "rose", title: "Slot cancelled", detail: "The organiser cancelled this time slot." };
  if (ticket.no_show_at) return { tone: "slate", title: "Marked as no-show", detail: "Contact the organiser if this is a mistake." };
  if (new Date(ticket.slot.end_at).getTime() < now || ticket.status === "COMPLETED") {
    return { tone: "slate", title: "Activity ended", detail: "This ticket is no longer valid for entry." };
  }
  return { tone: "sky", title: "Valid ticket", detail: "Show this QR code at the meeting point. Check-in opens 3 hours before the start." };
};

const TONE: Record<TicketState["tone"], string> = {
  emerald: "border-emerald-200 bg-emerald-50 text-emerald-900",
  sky: "border-sky-200 bg-sky-50 text-sky-900",
  slate: "border-slate-200 bg-slate-50 text-slate-800",
  rose: "border-rose-200 bg-rose-50 text-rose-900",
};

/** Customer: the QR e-ticket (A3) with print and PNG download. */
export default function CustomerTicket({ ticket, backHref }: { ticket: ITicket; backHref: string }) {
  const state = ticketState(ticket);
  const start = new Date(ticket.slot.start_at);
  const end = new Date(ticket.slot.end_at);
  const organiser = ticket.event.owner.business_name ?? ticket.event.owner.name;
  const StateIcon = state.tone === "emerald" ? CheckCircle2 : state.tone === "rose" ? XCircle : ShieldCheck;

  const download = () => {
    const ok = downloadTicketPng(ticket.token, ticket.display_code, `eventora-ticket-${ticket.display_code.slice(-4).toLowerCase()}.png`);
    if (!ok) toast.error("Your browser could not create the image. Use Print instead.");
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 pb-10">
      <header className="flex flex-col gap-4 print:hidden sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Button asChild variant="outline" size="icon" className="h-10 w-10 shrink-0 rounded-xl border-slate-200">
            <Link href={backHref} aria-label="Back to booking">
              <ArrowLeft size={18} className="text-slate-600" aria-hidden="true" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">Your e-ticket</h1>
            <p className="text-sm text-slate-500">Keep it on your phone or print it.</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="h-10 gap-2 rounded-xl" onClick={download}>
            <Download size={16} aria-hidden="true" /> Download QR
          </Button>
          <Button className="h-10 gap-2 rounded-xl" onClick={() => window.print()}>
            <Printer size={16} aria-hidden="true" /> Print
          </Button>
        </div>
      </header>

      <div role="status" className={cn("flex items-start gap-3 rounded-2xl border p-4 print:hidden", TONE[state.tone])}>
        <StateIcon size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold">{state.title}</p>
          <p className="text-sm opacity-90">{state.detail}</p>
        </div>
      </div>

      <article className="ticket-print overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm" aria-label="E-ticket">
        <div className="flex items-center justify-between bg-slate-900 px-6 py-4 text-white">
          <span className="flex items-center gap-2 text-sm font-semibold tracking-wide">
            <Ticket size={16} aria-hidden="true" /> Eventora e-ticket
          </span>
          <span className="font-mono text-xs text-slate-300">{ticket.payment_reference ?? `#${ticket.id.slice(-8).toUpperCase()}`}</span>
        </div>

        <div className="grid gap-0 md:grid-cols-[1fr_auto]">
          <div className="space-y-5 p-6">
            <div>
              <h2 className="text-xl font-semibold leading-snug text-slate-900">{ticket.event.title}</h2>
              <p className="mt-0.5 text-sm text-slate-500">by {organiser}</p>
            </div>
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div className="flex gap-3">
                <CalendarClock size={18} className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">When</dt>
                  <dd className="font-medium text-slate-900">{dateFmt.format(start)}</dd>
                  <dd className="text-slate-600">
                    {timeFmt.format(start)} – {timeFmt.format(end)}
                  </dd>
                </div>
              </div>
              <div className="flex gap-3">
                <MapPin size={18} className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Where</dt>
                  <dd className="font-medium text-slate-900">{ticket.event.location ?? "See booking details"}</dd>
                </div>
              </div>
              <div className="flex gap-3">
                <Users size={18} className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Guest</dt>
                  <dd className="font-medium text-slate-900">{ticket.customer_name}</dd>
                  <dd className="text-slate-600">
                    {ticket.seats} {ticket.seats === 1 ? "person" : "people"}
                  </dd>
                </div>
              </div>
              {ticket.event.owner.phone_number && (
                <div className="flex gap-3">
                  <ShieldCheck size={18} className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Organiser</dt>
                    <dd className="font-medium text-slate-900">{ticket.event.owner.phone_number}</dd>
                  </div>
                </div>
              )}
            </dl>
            <p className="text-xs text-slate-500">
              Issued {formatDhakaDate(ticket.ticket_issued_at, { dateStyle: "medium", timeStyle: "short" })}. Times are Cox&apos;s Bazar time
              (GMT+6). One QR code admits the whole group.
            </p>
          </div>

          <div className="flex flex-col items-center gap-3 border-t border-dashed border-slate-300 p-6 md:w-72 md:border-l md:border-t-0">
            <div className={cn("w-56 rounded-2xl border border-slate-200 p-2", ticket.checked_in_at && "opacity-40 print:opacity-100")}>
              <TicketQr value={ticket.token} label={`Ticket QR code ${ticket.display_code}`} />
            </div>
            <div className="flex items-center gap-1.5">
              <code className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold tracking-wider text-slate-800">{ticket.display_code}</code>
              <span className="print:hidden">
                <CopyButton value={ticket.display_code} label="Code" />
              </span>
            </div>
            <p className="text-center text-xs text-slate-500">If the camera can&apos;t read it, staff can type this code.</p>
          </div>
        </div>
      </article>
    </div>
  );
}
