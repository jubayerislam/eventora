"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import type { ApiResult } from "@/types/api.types";
import type {
  BookingStatus,
  IBookingDetailsData,
  IBookingsListData,
} from "@/types/booking.types";

export async function getBookingAction(queryString?: string): Promise<ApiResult<IBookingsListData>> {
  return safeRequest(
    () => httpClient.get<IBookingsListData>(queryString ? `/booking?${queryString}` : "/booking"),
    "Failed to load bookings",
  );
}

export async function getBookingByIdAction(id: string): Promise<ApiResult<IBookingDetailsData>> {
  if (!id) return { success: false, message: "Booking id is required", statusCode: 404 };
  return safeRequest(
    () => httpClient.get<IBookingDetailsData>(`/booking/${encodeURIComponent(id)}`),
    "Failed to load booking details",
  );
}

export async function updateBookingStatusAction(
  id: string,
  status: BookingStatus,
): Promise<ApiResult<IBookingDetailsData>> {
  return safeRequest(
    () => httpClient.patch<IBookingDetailsData>(`/booking/${encodeURIComponent(id)}/status`, { status }),
    "Failed to update booking status",
  );
}
