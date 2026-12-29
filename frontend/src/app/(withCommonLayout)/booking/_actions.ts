"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import type { ApiResult } from "@/types/api.types";
import type { ICreateBookingResponse } from "@/types/booking.types";
import { createBookingZodSchema, ICreateBookingPayload } from "@/zod/booking.validation";

export async function createBookingAction(
  payload: ICreateBookingPayload,
): Promise<ApiResult<ICreateBookingResponse>> {
  const parsedPayload = createBookingZodSchema.safeParse(payload);

  if (!parsedPayload.success) {
    return {
      success: false,
      message: parsedPayload.error.issues[0]?.message || "Invalid input",
    };
  }

  return safeRequest(
    () => httpClient.post<ICreateBookingResponse>("/booking", parsedPayload.data),
    "Booking failed",
  );
}
