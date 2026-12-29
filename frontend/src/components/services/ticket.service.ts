/**
 * A3 QR e-ticket & check-in API for React Query — throws client-side with the backend message.
 * Raw, non-throwing versions live in "./ticket.actions".
 */
import { unwrap } from "@/lib/api/unwrap";
import type { AttendanceAction } from "@/types/ticket.types";
import {
  getCheckInSlotsAction,
  getGuestListAction,
  getTicketAction,
  markAttendanceAction,
  scanTicketAction,
} from "./ticket.actions";

export const getTicket = (bookingId: string) => unwrap(getTicketAction(bookingId));
export const scanTicket = (token: string) => unwrap(scanTicketAction(token));
export const getCheckInSlots = (date?: string) => unwrap(getCheckInSlotsAction(date));
export const getGuestList = (slotId: string) => unwrap(getGuestListAction(slotId));
export const markAttendance = (bookingId: string, action: AttendanceAction) => unwrap(markAttendanceAction(bookingId, action));
