/**
 * Booking API for React Query. Each function calls a server action that
 * returns `{ success, message }` (never throws on the server) and then
 * `unwrap`s it on the caller side, so React Query's `isError` / `onError`
 * receive the real backend message.
 *
 * Need the raw result instead (e.g. in a Server Component)? Import the
 * `*Action` functions from "./booking.actions".
 */
import { unwrap } from "@/lib/api/unwrap";
import type { BookingStatus } from "@/types/booking.types";
import {
  getBookingAction,
  getBookingByIdAction,
  updateBookingStatusAction,
} from "./booking.actions";

export const getBooking = (queryString?: string) => unwrap(getBookingAction(queryString));

export const getBookingById = (id: string) => unwrap(getBookingByIdAction(id));

export const updateBookingStatus = (id: string, status: BookingStatus) =>
  unwrap(updateBookingStatusAction(id, status));
