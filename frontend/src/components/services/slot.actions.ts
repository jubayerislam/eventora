"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import type { ApiResult } from "@/types/api.types";
import type {
  ICancelSlotResult,
  ICreateSlotInput,
  ICreateSlotsResult,
  IEventSlot,
  IRecurringSlotsInput,
  ISlotDetails,
  IUpdateSlotInput,
} from "@/types/slot.types";

const enc = encodeURIComponent;

/**
 * Slots of an event. Anonymous / customers get OPEN future slots only;
 * the event's owner and admins get every slot (past, cancelled) with booking counts.
 * `from` / `to`: YYYY-MM-DD (Asia/Dhaka days, `to` inclusive) or ISO date-times.
 */
export async function getEventSlotsAction(
  eventId: string,
  range: { from?: string; to?: string } = {},
): Promise<ApiResult<IEventSlot[]>> {
  if (!eventId) return { success: false, message: "Event id is required", statusCode: 404 };
  const query = new URLSearchParams();
  if (range.from) query.set("from", range.from);
  if (range.to) query.set("to", range.to);
  const qs = query.toString();
  return safeRequest(
    () => httpClient.get<IEventSlot[]>(`/event/${enc(eventId)}/slots${qs ? `?${qs}` : ""}`),
    "Failed to load dates",
  );
}

/** Public details of one slot (booking page). */
export async function getSlotByIdAction(slotId: string): Promise<ApiResult<ISlotDetails>> {
  if (!slotId) return { success: false, message: "Slot id is required", statusCode: 404 };
  return safeRequest(() => httpClient.get<ISlotDetails>(`/slots/${enc(slotId)}`), "Failed to load the selected time");
}

export async function createSlotsAction(
  eventId: string,
  slots: ICreateSlotInput | ICreateSlotInput[],
): Promise<ApiResult<ICreateSlotsResult>> {
  return safeRequest(
    () => httpClient.post<ICreateSlotsResult>(`/event/${enc(eventId)}/slots`, slots),
    "Failed to add the slot",
  );
}

export async function createRecurringSlotsAction(
  eventId: string,
  input: IRecurringSlotsInput,
): Promise<ApiResult<ICreateSlotsResult>> {
  return safeRequest(
    () => httpClient.post<ICreateSlotsResult>(`/event/${enc(eventId)}/slots/recurring`, input),
    "Failed to create recurring slots",
  );
}

export async function updateSlotAction(slotId: string, input: IUpdateSlotInput): Promise<ApiResult<IEventSlot>> {
  return safeRequest(() => httpClient.patch<IEventSlot>(`/slots/${enc(slotId)}`, input), "Failed to update the slot");
}

/** Deletes an unused slot, or cancels it together with its bookings (refunds paid ones). */
export async function cancelSlotAction(slotId: string): Promise<ApiResult<ICancelSlotResult>> {
  return safeRequest(() => httpClient.delete<ICancelSlotResult>(`/slots/${enc(slotId)}`), "Failed to cancel the slot");
}
