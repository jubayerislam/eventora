"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import type { ApiResult } from "@/types/api.types";
import type { AttendanceAction, ICheckInDay, ICheckInResult, IGuestList, ITicket } from "@/types/ticket.types";

const enc = encodeURIComponent;

/** Customer: the QR e-ticket of a confirmed, paid booking. */
export async function getTicketAction(bookingId: string): Promise<ApiResult<ITicket>> {
  if (!bookingId) return { success: false, message: "Booking id is required", statusCode: 404 };
  return safeRequest(() => httpClient.get<ITicket>(`/booking/${enc(bookingId)}/ticket`), "Failed to load the ticket");
}

/** Owner / admin: scanned or typed ticket code → check-in. */
export async function scanTicketAction(token: string): Promise<ApiResult<ICheckInResult>> {
  return safeRequest(() => httpClient.post<ICheckInResult>("/check-in/scan", { token }), "Check-in failed");
}

export async function getCheckInSlotsAction(date?: string): Promise<ApiResult<ICheckInDay>> {
  return safeRequest(
    () => httpClient.get<ICheckInDay>(`/check-in/slots${date ? `?date=${enc(date)}` : ""}`),
    "Failed to load the slots",
  );
}

export async function getGuestListAction(slotId: string): Promise<ApiResult<IGuestList>> {
  if (!slotId) return { success: false, message: "Slot id is required", statusCode: 404 };
  return safeRequest(() => httpClient.get<IGuestList>(`/check-in/slots/${enc(slotId)}/bookings`), "Failed to load the guest list");
}

export async function markAttendanceAction(bookingId: string, action: AttendanceAction): Promise<ApiResult<ICheckInResult>> {
  return safeRequest(
    () => httpClient.patch<ICheckInResult>(`/check-in/bookings/${enc(bookingId)}`, { action }),
    "Failed to update attendance",
  );
}
