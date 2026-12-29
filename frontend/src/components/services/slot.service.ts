/**
 * Slot API for React Query (throws client-side with the backend message).
 * Raw, non-throwing versions live in "./slot.actions".
 */
import { unwrap } from "@/lib/api/unwrap";
import type { ICreateSlotInput, IRecurringSlotsInput, IUpdateSlotInput } from "@/types/slot.types";
import {
  cancelSlotAction,
  createRecurringSlotsAction,
  createSlotsAction,
  getEventSlotsAction,
  getSlotByIdAction,
  updateSlotAction,
} from "./slot.actions";

export const getEventSlots = (eventId: string, range?: { from?: string; to?: string }) =>
  unwrap(getEventSlotsAction(eventId, range));

export const getSlotById = (slotId: string) => unwrap(getSlotByIdAction(slotId));

export const createSlots = (eventId: string, slots: ICreateSlotInput | ICreateSlotInput[]) =>
  unwrap(createSlotsAction(eventId, slots));

export const createRecurringSlots = (eventId: string, input: IRecurringSlotsInput) =>
  unwrap(createRecurringSlotsAction(eventId, input));

export const updateSlot = (slotId: string, input: IUpdateSlotInput) => unwrap(updateSlotAction(slotId, input));

export const cancelSlot = (slotId: string) => unwrap(cancelSlotAction(slotId));
