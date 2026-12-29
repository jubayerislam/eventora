"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { updateBookingStatus } from "@/components/services/booking.services";
import { BookingStatus, IBookingDetailsData } from "@/types/booking.types";
import { Roles } from "@/constants/role.type";
import Link from "next/link";
import { 
  ArrowLeft, 
  MapPin, 
  Users, 
  CreditCard, 
  Hash, 
  Clock, 
  AlertCircle,
  Ticket,
  ChevronRight,
  CalendarDays,
  Hourglass,
  QrCode,
  ScanLine,
  Undo2,
  Wallet,
} from "lucide-react";
import Image from "next/image";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { StatusPill } from "@/components/DashboardCommonFile/listUI";
import RefundPreviewNote from "@/components/module/payment/RefundPreviewNote";
import { CopyButton, MethodBadge } from "@/components/module/payment/paymentUi";

const dateFmt = (value: string | Date | undefined, opts: Intl.DateTimeFormatOptions) =>
  value ? new Date(value).toLocaleString("en-GB", { timeZone: "Asia/Dhaka", ...opts }) : "—";

type BookingDetailsCustomerProps = {
  booking: IBookingDetailsData;
  basePath?: string;
  role?: (typeof Roles)[keyof typeof Roles];
};

const BookingDetailsCustomer = ({
  booking,
  basePath = "/customer-dashboard/booking",
  role = Roles.customer,
}: BookingDetailsCustomerProps) => {
  const router = useRouter();
  const [currentStatus, setCurrentStatus] = useState<BookingStatus>(booking?.status);
  const [selectedStatus, setSelectedStatus] = useState<BookingStatus>(booking?.status);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);

  const isCustomer = role === Roles.customer;
  const isOwnerOrAdmin = role === Roles.owner || role === Roles.admin;

  const { mutateAsync, isPending } = useMutation({
    mutationFn: (nextStatus: BookingStatus) => updateBookingStatus(booking?.id, nextStatus),
  });

  const handleStatusUpdate = async (nextStatus: BookingStatus) => {
    const toastId = toast.loading("Updating booking status...");
    try {
      const response = await mutateAsync(nextStatus);
      if (!response.success) {
        toast.error(response.message || "Failed to update booking status.", { id: toastId });
        return false;
      }
      setCurrentStatus(nextStatus);
      setSelectedStatus(nextStatus);
      setIsStatusModalOpen(false);
      toast.success(response.message || "Booking status updated successfully.", { id: toastId });
      router.refresh();
      return true;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "An error occurred.";
      toast.error(message, { id: toastId });
      return false;
    }
  };

  // A2: while a TrxID is being verified the customer can't cancel (the owner
  // either confirms or rejects first).
  const canCancelAsCustomer =
    isCustomer && ["PENDING", "CONFIRMED"].includes(currentStatus);

  // PAYMENT_SUBMITTED is settled on the "Payments to verify" page, not here.
  const canOpenStatusModal =
    isOwnerOrAdmin && !["CANCELLED", "COMPLETED", "PAYMENT_SUBMITTED"].includes(currentStatus);

  // PENDING is never a manual target (only a rejected payment returns there).
  const ownerAdminStatusOptions: BookingStatus[] = [currentStatus, "CONFIRMED", "CANCELLED", "COMPLETED"].filter(
    (status, index, list): status is BookingStatus => list.indexOf(status) === index,
  );

  const dashboardRoot = basePath.replace(/\/booking$/, "");
  const isPaid = (booking?.total_amount ?? 0) > 0;
  const canPayNow = isCustomer && currentStatus === "PENDING" && booking?.payment_status !== "PAID" && isPaid;
  const submissions = booking?.payment_submissions ?? [];
  const latestSubmission = submissions[0];
  const paymentMethod = booking?.payment?.method ?? latestSubmission?.method ?? null;
  // A3: confirmed (or completed) and paid / free → the QR e-ticket exists
  const hasTicket =
    ["CONFIRMED", "COMPLETED"].includes(currentStatus) && (booking?.payment_status === "PAID" || !isPaid);

  return (
    <div className="w-full  mx-auto space-y-8 pb-10">
      
      {/* --- HEADER --- */}
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="flex items-center gap-4">
          <Button asChild variant="outline" size="icon" className="rounded-xl border-slate-200 h-10 w-10 shrink-0">
            <Link href={basePath} aria-label="Back to bookings">
              <ArrowLeft size={18} className="text-slate-600" aria-hidden="true" />
            </Link>
          </Button>
          <div className="space-y-0.5">
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-slate-900">Booking Details</h1>
            <div className="flex items-center gap-2 text-slate-500 font-mono text-xs">
              <Hash size={14} className="text-slate-400" />
              <span>{booking?.id.toUpperCase()}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {canPayNow && (
            <Button asChild className="rounded-xl px-6 h-10 text-xs font-medium">
              <Link href={`/booking/checkout/${booking.id}`}>
                <Wallet size={14} aria-hidden="true" /> Pay now
              </Link>
            </Button>
          )}

          {isCustomer && hasTicket && (
            <Button asChild className="rounded-xl px-6 h-10 text-xs font-medium">
              <Link href={`${basePath}/${booking.id}/ticket`}>
                <QrCode size={14} aria-hidden="true" /> View e-ticket
              </Link>
            </Button>
          )}

          {isOwnerOrAdmin && currentStatus === "CONFIRMED" && !booking?.checked_in_at && (
            <Button asChild variant="outline" className="rounded-xl px-6 h-10 text-xs font-medium">
              <Link href={`${dashboardRoot}/check-in`}>
                <ScanLine size={14} aria-hidden="true" /> Check-in
              </Link>
            </Button>
          )}

          {isOwnerOrAdmin && currentStatus === "PAYMENT_SUBMITTED" && (
            <Button asChild className="rounded-xl px-6 h-10 text-xs font-medium">
              <Link href={`${dashboardRoot}/payments`}>
                <Hourglass size={14} aria-hidden="true" /> Verify payment
              </Link>
            </Button>
          )}

          {canCancelAsCustomer && (
            <ConfirmDialog
              title="Cancel this booking?"
              description={
                <>
                  You are about to cancel your booking for <strong>{booking?.event?.title ?? "this event"}</strong>
                  {booking?.seats ? ` (${booking.seats} ${booking.seats === 1 ? "seat" : "seats"})` : ""}. This can&apos;t be undone.
                  {booking?.payment_status === "PAID" && <RefundPreviewNote bookingId={booking.id} />}
                </>
              }
              confirmLabel="Yes, cancel booking"
              cancelLabel="Keep booking"
              destructive
              pending={isPending}
              onConfirm={() => handleStatusUpdate("CANCELLED")}
              trigger={
                <Button
                  variant="outline"
                  disabled={isPending}
                  className="rounded-xl px-6 h-10 text-xs font-medium border-rose-200 text-rose-700 hover:bg-rose-50"
                >
                  Cancel Booking
                </Button>
              }
            />
          )}

          {canOpenStatusModal && (
            <Dialog open={isStatusModalOpen} onOpenChange={setIsStatusModalOpen}>
              <DialogTrigger asChild>
                <Button
                  variant="default"
                  disabled={isPending}
                  className="rounded-xl px-6 h-10 text-xs font-medium"
                >
                  Change Status
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md rounded-2xl border-slate-200">
                <DialogHeader>
                  <DialogTitle className="text-lg font-semibold">Update Status</DialogTitle>
                  <DialogDescription className="text-sm">
                    Move the booking to a different state.
                  </DialogDescription>
                </DialogHeader>

                <div className="py-4 space-y-2">
                  <label htmlFor="booking-status-select" className="text-xs font-medium text-slate-600">New status</label>
                  <select
                    id="booking-status-select"
                    value={selectedStatus}
                    onChange={(e) => setSelectedStatus(e.target.value as BookingStatus)}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium focus-visible:ring-2 focus-visible:ring-primary outline-none"
                    disabled={isPending}
                  >
                    {ownerAdminStatusOptions.map((status) => (
                      <option key={status} value={status}>{status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, " ")}</option>
                    ))}
                  </select>
                </div>

                <DialogFooter className="gap-2">
                  <Button variant="ghost" onClick={() => setIsStatusModalOpen(false)} disabled={isPending}>Cancel</Button>
                  <Button onClick={() => handleStatusUpdate(selectedStatus)} disabled={isPending || selectedStatus === currentStatus}>
                    {isPending ? "Saving..." : "Save Changes"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* --- LEFT CONTENT (8 cols) --- */}
        <div className="lg:col-span-8 space-y-8">
          
          {/* Main Card */}
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="p-6 md:p-8 space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-2">
                  <Badge variant="secondary" className="bg-primary/5 text-primary border-none px-3 py-1 font-medium text-[11px] rounded-lg">
                    Reserved Event
                  </Badge>
                  <h2 className="text-2xl font-semibold text-slate-900 leading-tight">
                    {booking?.event?.title || "Unknown Event"}
                  </h2>
                </div>
                <div className="flex flex-col sm:items-end gap-1">
                  <StatusPill status={currentStatus} />
                  <span className="text-xs text-slate-500 font-medium px-1">Booking status</span>
                  {booking?.checked_in_at && (
                    <StatusPill status="CHECKED_IN" label={`Checked in ${dateFmt(booking.checked_in_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true })}`} />
                  )}
                  {!booking?.checked_in_at && booking?.no_show_at && <StatusPill status="NO_SHOW" label="No-show" />}
                </div>
              </div>

              {/* Images */}
              {Array.isArray(booking?.event?.images) && booking?.event.images.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {booking?.event.images.slice(0, 2).map((image, index) => (
                    <div key={index} className="relative aspect-[16/9] rounded-2xl overflow-hidden border border-slate-100 bg-slate-100">
                      <Image src={image || "/placeholder.svg"} alt="" fill sizes="(min-width: 640px) 33vw, 100vw" className="object-cover" />
                    </div>
                  ))}
                </div>
              )}

              {/* Activity date & time */}
              {booking?.slot && (
                <div className="flex flex-col gap-3 rounded-2xl border border-primary/15 bg-primary/5 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-primary shadow-sm">
                      <CalendarDays size={20} aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Date &amp; time</p>
                      <p className="text-base font-semibold text-slate-900">
                        {dateFmt(booking.slot.start_at, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                      </p>
                      <p className="text-sm text-slate-600">
                        {dateFmt(booking.slot.start_at, { hour: "numeric", minute: "2-digit", hour12: true })} –{" "}
                        {dateFmt(booking.slot.end_at, { hour: "numeric", minute: "2-digit", hour12: true })}
                        <span className="text-xs text-slate-500"> · Cox&apos;s Bazar time</span>
                      </p>
                    </div>
                  </div>
                  {booking.slot.status === "CANCELLED" && (
                    <Badge className="w-fit rounded-lg border-rose-100 bg-rose-50 text-rose-700 hover:bg-rose-50">
                      Date cancelled by organiser
                    </Badge>
                  )}
                </div>
              )}

              {/* Stats Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-slate-400">
                    <MapPin size={14} />
                    <span className="text-[11px] font-medium uppercase tracking-wider">Location</span>
                  </div>
                  <p className="font-medium text-slate-700 text-sm">{booking?.event?.location || "TBD"}</p>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-slate-400">
                    <Users size={14} />
                    <span className="text-[11px] font-medium uppercase tracking-wider">Guests</span>
                  </div>
                  <p className="font-medium text-slate-700 text-sm">{booking?.seats} Seats Booked</p>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-slate-400">
                    <Ticket size={14} />
                    <span className="text-[11px] font-medium uppercase tracking-wider">Price per Seat</span>
                  </div>
                  <p className="font-medium text-slate-700 text-sm">৳{booking?.event?.per_person_price?.toLocaleString("en-US")}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Financials */}
          <div className="bg-white rounded-3xl border border-slate-100 p-6 md:p-8 shadow-sm">
            <div className="flex items-center justify-between mb-8">
              <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                <CreditCard size={20} className="text-primary" />
                Payment Summary
              </h2>
              <StatusPill status={booking?.payment_status} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
              <div className="md:col-span-5 bg-slate-50 rounded-2xl p-6 border border-slate-100 flex flex-col justify-center">
                <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider mb-1">{booking?.payment_status === "PAID" ? "Total paid" : "Total amount"}</p>
                <p className="text-3xl font-bold text-slate-900 tracking-tight">৳{booking?.total_amount?.toLocaleString("en-US")}</p>
              </div>

              <div className="md:col-span-7 space-y-4">
                {paymentMethod && (
                  <div className="flex justify-between items-center gap-3 text-sm">
                    <span className="text-slate-500">Method</span>
                    <MethodBadge method={paymentMethod} />
                  </div>
                )}
                {booking?.payment_reference && (
                  <div className="flex justify-between items-center gap-3 text-sm">
                    <span className="text-slate-500">Payment reference</span>
                    <span className="flex items-center gap-1.5">
                      <span className="font-mono text-slate-900 font-medium">{booking.payment_reference}</span>
                      <CopyButton value={booking.payment_reference} label="Copy reference" />
                    </span>
                  </div>
                )}
                {latestSubmission ? (
                  <div className="flex justify-between items-center gap-3 text-sm">
                    <span className="text-slate-500">Transaction ID</span>
                    <span className="flex items-center gap-2">
                      <span className="font-mono text-slate-900 font-medium">{latestSubmission.trx_id}</span>
                      <StatusPill status={latestSubmission.status} />
                    </span>
                  </div>
                ) : booking?.payment && booking.payment.method === "STRIPE" ? (
                  <div className="flex justify-between items-center gap-3 text-sm">
                    <span className="text-slate-500">Transaction ID</span>
                    <span className="font-mono text-slate-900 font-medium truncate max-w-[60%]">{booking.payment.transaction_id}</span>
                  </div>
                ) : null}
                {latestSubmission && (
                  <div className="flex justify-between items-center gap-3 text-sm">
                    <span className="text-slate-500">Sent from</span>
                    <span className="font-mono text-slate-900 font-medium">{latestSubmission.sender_number}</span>
                  </div>
                )}
                {booking?.payment_status === "PAID" && booking?.payment && (
                  <div className="flex justify-between items-center gap-3 text-sm">
                    <span className="text-slate-500">Paid on</span>
                    <span className="font-medium text-slate-900">{dateFmt(latestSubmission?.verified_at ?? booking.payment.updatedAt, { dateStyle: 'long' })}</span>
                  </div>
                )}
                {!paymentMethod && !booking?.payment_reference && (
                  <p className="text-sm text-slate-400 italic">{isPaid ? "No payment recorded yet." : "Free booking: no payment needed."}</p>
                )}
              </div>
            </div>

            {currentStatus === "PAYMENT_SUBMITTED" && (
              <div role="status" className="mt-6 flex gap-3 rounded-2xl border border-sky-100 bg-sky-50 p-4">
                <Hourglass size={18} className="mt-0.5 shrink-0 text-sky-600" aria-hidden="true" />
                <p className="text-sm text-sky-900">
                  {isCustomer
                    ? "We've got your Transaction ID. The organiser is checking it and will confirm your booking shortly. Your seats are held."
                    : "The customer has submitted a Transaction ID. Check it in your mobile-banking statement and confirm or reject it."}
                </p>
              </div>
            )}

            {currentStatus === "PENDING" && latestSubmission?.status === "REJECTED" && (
              <div role="alert" className="mt-6 flex gap-3 rounded-2xl border border-rose-100 bg-rose-50 p-4">
                <AlertCircle size={18} className="mt-0.5 shrink-0 text-rose-600" aria-hidden="true" />
                <div className="text-sm text-rose-900">
                  <p className="font-semibold">Payment not verified</p>
                  <p>{latestSubmission.reject_reason || "The Transaction ID could not be matched."}</p>
                  {isCustomer && <p className="mt-1 text-rose-800">Check the details and submit again before the hold runs out.</p>}
                </div>
              </div>
            )}

            {booking?.refund_status && (
              <div className="mt-6 rounded-2xl border border-slate-100 bg-slate-50 p-5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Undo2 size={16} className="text-slate-500" aria-hidden="true" /> Refund
                  </h3>
                  <StatusPill status={booking.refund_status === "PENDING" ? "REFUND_PENDING" : "REFUNDED"} />
                </div>
                <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                  <div className="flex justify-between gap-3 sm:block">
                    <dt className="text-slate-500">Amount</dt>
                    <dd className="font-semibold text-slate-900">
                      ৳{(booking.refund_amount ?? 0).toLocaleString("en-US")}
                      {booking.refund_percent != null && <span className="text-xs font-normal text-slate-500"> ({booking.refund_percent}%)</span>}
                    </dd>
                  </div>
                  {booking.refund_to_number && (
                    <div className="flex justify-between gap-3 sm:block">
                      <dt className="text-slate-500">To number</dt>
                      <dd className="font-mono text-slate-900">{booking.refund_to_number}</dd>
                    </div>
                  )}
                  {booking.refund_trx_id && (
                    <div className="flex justify-between gap-3 sm:block">
                      <dt className="text-slate-500">Refund Transaction ID</dt>
                      <dd className="font-mono text-slate-900">{booking.refund_trx_id}</dd>
                    </div>
                  )}
                  {booking.refunded_at && (
                    <div className="flex justify-between gap-3 sm:block">
                      <dt className="text-slate-500">Refunded on</dt>
                      <dd className="text-slate-900">{dateFmt(booking.refunded_at, { dateStyle: "long" })}</dd>
                    </div>
                  )}
                </dl>
                {booking.refund_status === "PENDING" && (
                  <p className="text-xs text-slate-500">
                    {isCustomer ? (
                      "The organiser will send this to you soon. You'll see the refund Transaction ID here once it's sent."
                    ) : (
                      <Link href={`${dashboardRoot}/refunds`} className="font-semibold text-primary hover:underline">
                        Mark it as refunded on the Refunds page
                      </Link>
                    )}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* --- RIGHT SIDEBAR (4 cols) --- */}
        <div className="lg:col-span-4 space-y-8">
          
          <div className="bg-white rounded-3xl border border-slate-100 p-6 md:p-8 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2 mb-8">
              <Clock size={20} className="text-slate-400" />
              Timeline
            </h2>
            
            <div className="space-y-8 relative before:absolute before:left-2 before:top-2 before:bottom-2 before:w-[1px] before:bg-slate-100">
              <div className="relative pl-8">
                <div className="absolute left-0 top-1.5 w-4 h-4 rounded-full bg-slate-900 border-4 border-white shadow-sm" />
                <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Created</p>
                <p className="text-sm font-semibold text-slate-900">{dateFmt(booking?.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}</p>
              </div>
              {booking?.cancelled_at && (
                <div className="relative pl-8">
                  <div className="absolute left-0 top-1.5 w-4 h-4 rounded-full bg-rose-400 border-4 border-white shadow-sm" />
                  <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Cancelled</p>
                  <p className="text-sm font-semibold text-slate-900">{dateFmt(booking.cancelled_at, { dateStyle: 'medium', timeStyle: 'short' })}</p>
                </div>
              )}
              <div className="relative pl-8">
                <div className="absolute left-0 top-1.5 w-4 h-4 rounded-full bg-slate-200 border-4 border-white shadow-sm" />
                <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Updated</p>
                <p className="text-sm font-semibold text-slate-900">{dateFmt(booking?.updatedAt, { dateStyle: 'medium', timeStyle: 'short' })}</p>
              </div>
            </div>
          </div>

          <div className="bg-slate-50 rounded-2xl border border-slate-100 p-6">
            <div className="flex gap-3">
              <AlertCircle className="text-slate-400 shrink-0" size={18} />
              <div className="space-y-1">
                <h2 className="font-semibold text-xs text-slate-900">Need help?</h2>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Modifications are restricted once an event is processed. If you need to make changes, please contact support.
                </p>
                <Button asChild variant="link" className="p-0 h-auto text-xs text-primary font-semibold">
                  <Link href="/contact">
                    Contact Support <ChevronRight size={12} aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};

export default BookingDetailsCustomer;